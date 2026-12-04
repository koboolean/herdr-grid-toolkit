import { createHash } from "node:crypto";

/** A one-way key for the Claude account `claude auth status` reports (orgId and email): another
 *  computer can tell the same account apart without either value leaving this one. Null when the
 *  status doesn't name both. */
export function accountKey(auth) {
  if (typeof auth?.orgId !== "string" || !auth.orgId || typeof auth?.email !== "string" || !auth.email) return null;
  return createHash("sha256").update(`${auth.orgId}\n${auth.email.toLowerCase()}`).digest("hex").slice(0, 32);
}

export function quota(usedPercent, minutes, resetsAt) {
  if (!Number.isFinite(usedPercent) || usedPercent < 0 || usedPercent > 100 ||
      !Number.isSafeInteger(minutes) || minutes <= 0) return null;
  const reset = Number.isSafeInteger(resetsAt) && resetsAt > 0 && resetsAt < 253402300800 ? resetsAt : null;
  return { usedPercent, minutes, resetsAt: reset };
}

export function codexWindows(result) {
  const limit = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  if (limit?.limitId && limit.limitId !== "codex") return [];
  return [limit?.primary, limit?.secondary]
    .map(window => quota(window?.usedPercent, window?.windowDurationMins, window?.resetsAt)).filter(Boolean);
}

// ---- D20: one cache, several Claude Code sessions -------------------------------------------------
// Every session's statusLine writes the one cache, and Claude Code runs it also when a session only
// redraws, with that session's last rate_limits, which can be hours old. The payload says nothing of
// when those values came: so a session handing over the same values again is no news. Per session
// (its official `session_id`) and per window, the cache keeps the values last seen and when they were
// first seen; a window takes a session's values only when they are a newer observation than its own.
// A session's first payload has no history, so when its values came is unknown (0), and no time is made
// up for them: they fill a window nothing else has, never replace one. They count from that session's
// next change of value (then seen to change, at that moment). A payload without a session id is new.
const SESSIONS_KEPT = 32;
const SESSION_DAYS = 7;
const SESSION_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/** `cache` ({ at, windows, sessions? }) with `windows` (from `claudeWindows`) as session `session`
 *  saw them at `now` (ms). Returns the new cache, or null when nothing a reader sees would change. */
export function observeClaude(cache, windows, session, now) {
  const id = typeof session === "string" && SESSION_ID.test(session) ? session : null;
  const sessions = cache?.sessions && typeof cache.sessions === "object" ? { ...cache.sessions } : {};
  const before = id ? sessions[id] : null;
  // Windows of a cache written before D20 carry no time of their own: the cache's `at`.
  const shown = new Map();
  for (const kept of Array.isArray(cache?.windows) ? cache.windows : []) {
    const window = quota(kept?.usedPercent, kept?.minutes, kept?.resetsAt);
    if (window && (!window.resetsAt || window.resetsAt * 1000 > now)) {
      shown.set(window.minutes, { ...window, at: Number.isSafeInteger(kept.at) ? kept.at : cache.at ?? 0 });
    }
  }
  const seen = {};
  let changed = false;
  for (const window of windows) {
    const last = before?.w?.[window.minutes];
    const same = last && last.u === window.usedPercent && last.r === window.resetsAt;
    const observed = !id ? now : !before ? 0 : same ? last.since : now;
    seen[window.minutes] = { u: window.usedPercent, r: window.resetsAt, since: observed };
    const current = shown.get(window.minutes);
    // An unknown time (0) never wins a tie: it only fills a window nothing else has.
    if (!current || observed > current.at || (observed === current.at && observed > 0 && !same)) {
      if (!current || current.usedPercent !== window.usedPercent || current.resetsAt !== window.resetsAt || current.at !== observed) changed = true;
      shown.set(window.minutes, { ...window, at: observed });
    }
  }
  if (id) {
    // Windows this payload left out stay as the session last had them, while they run.
    for (const [minutes, last] of Object.entries(before?.w ?? {})) {
      if (!seen[minutes] && last?.r && last.r * 1000 > now) seen[minutes] = last;
    }
    if (JSON.stringify(seen) !== JSON.stringify(before?.w ?? {}) || now - (before?.seen ?? 0) > 3_600_000) changed = true;
    sessions[id] = { seen: now, w: seen };
  }
  // Bounded: sessions not heard from for a week go, then the least recently heard beyond SESSIONS_KEPT.
  const kept = Object.entries(sessions).filter(([, s]) => Number.isSafeInteger(s?.seen) && now - s.seen < SESSION_DAYS * 86_400_000)
    .sort((a, b) => b[1].seen - a[1].seen).slice(0, SESSIONS_KEPT);
  if (kept.length !== Object.keys(sessions).length) changed = true;
  if (!changed) return null;
  const list = [...shown.values()].sort((a, b) => a.minutes - b.minutes);
  return { at: Math.max(0, ...list.map((w) => w.at)), windows: list, sessions: Object.fromEntries(kept) };
}

export function claudeWindows(payload) {
  return [["five_hour", 300], ["seven_day", 10080]].map(([name, minutes]) => {
    const window = payload?.rate_limits?.[name];
    return quota(window?.used_percentage, minutes, window?.resets_at);
  }).filter(Boolean);
}

/** Whether cmd.exe would find `command` (PATH x PATHEXT). On Windows collectors run through cmd.exe,
 *  which reports a missing command as an ordinary failed run, never as ENOENT, so collect.mjs asks
 *  first to tell "not installed" apart from "failed". `exists` is injected for tests. */
export function onWindowsPath(command, env, exists) {
  const extensions = (env.PATHEXT || ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean);
  return windowsPath(env).some(dir => extensions.some(ext => exists(`${dir}\\${command}${ext}`)));
}

/** PATH's folders on Windows, unquoted and without a trailing separator. */
const windowsPath = (env) => (env.Path ?? env.PATH ?? "").split(";").filter(Boolean)
  .map(dir => dir.replace(/^"|"$/g, "").replace(/[\\/]+$/, ""));

/** [file, args] that run a statusLine `command` on Windows the way Claude Code does: through Git Bash
 *  when it is installed, else through PowerShell (code.claude.com/docs/en/statusline), never cmd.exe.
 *  Git Bash is CLAUDE_CODE_GIT_BASH_PATH when that names an existing bash.exe or sh.exe, else the
 *  bin\bash.exe of the Git for Windows whose git.exe is on PATH. A bare `bash` on PATH may be WSL's
 *  (System32\bash.exe), so it is never used. `exists` is injected for tests. */
export function windowsShell(command, env, exists) {
  const given = env.CLAUDE_CODE_GIT_BASH_PATH;
  let bash = given && /^(bash|sh)(\.exe)?$/i.test(given.split(/[\\/]/).pop()) && exists(given) ? given : null;
  for (const dir of bash ? [] : windowsPath(env)) {
    if (!exists(`${dir}\\git.exe`)) continue;
    // Git\cmd\git.exe, Git\bin\git.exe and Git\mingw64\bin\git.exe all belong to Git\bin\bash.exe.
    const candidate = `${dir.replace(/[\\/](cmd|bin|mingw64[\\/]bin)$/i, "")}\\bin\\bash.exe`;
    if (exists(candidate)) { bash = candidate; break; }
  }
  return bash ? [bash, ["-c", command]] : ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command]];
}

// ---- Claude Code statusLine link (shared by the installer and collect.mjs) ----------------------
// The only official, documented source of Claude.ai plan limits is the JSON Claude Code passes to a
// statusLine command (`rate_limits.five_hour` / `seven_day`). The Toolkit's command is recognised by
// this marker, so it is never mistaken for a person's own status line.
export const STATUSLINE_MARKER = "claude-statusline";
export function statusLineKind(settings) {
  const line = settings?.statusLine;
  if (line === undefined || line === null) return "none";
  if (typeof line !== "object" || line.type !== "command" || typeof line.command !== "string") return "unsupported";
  return new RegExp(`usage-bar[\\\\/]collect\\.mjs["']?\\s+${STATUSLINE_MARKER}\\b`).test(line.command) ? "toolkit" : "user";
}
