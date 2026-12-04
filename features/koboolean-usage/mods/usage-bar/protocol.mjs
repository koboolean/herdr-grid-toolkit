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
