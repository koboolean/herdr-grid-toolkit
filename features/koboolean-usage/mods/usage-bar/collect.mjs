import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { open, readFile, writeFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { accountKey, claudeWindows, codexWindows, observeClaude, onWindowsPath, quota, statusLineKind, windowsShell } from "./protocol.mjs";

const claudeCache = join(dirname(process.argv[1]), ".claude-quota.json");
// Which Claude account this computer's cache belongs to, as `accountKey` (a hash, never the values):
// the Usage Bar on another computer reads both files and uses the cache only for its own account.
const claudeAccount = join(dirname(process.argv[1]), ".claude-account.json");
// <HERDR_HOME>/mods/usage-bar/collect.mjs -> <HERDR_HOME>/herdr-koboolean-toolkit/claude-statusline.json:
// the person's own statusLine the Toolkit wraps (written by the installer, never by this script).
const wrapFile = join(dirname(process.argv[1]), "..", "..", "herdr-koboolean-toolkit", "claude-statusline.json");
const claudeSettings = () => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "settings.json");
// The wire format main.js reads: { status, windows?, at?, account? }. Child output never goes on it.
const result = (status, extra = {}) => ({ status, ...extra });

function launch(command, args) {
  const options = { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] };
  if (process.platform !== "win32") return spawn(command, args, options);
  // Windows npm shims require cmd.exe. All command names and arguments here are fixed words, so the
  // line cmd.exe gets is them joined, as shell:true with an argument list did (without DEP0190).
  if (!onWindowsPath(command, process.env, existsSync)) {
    throw Object.assign(new Error(`${command} not found`), { code: "ENOENT" });
  }
  return spawn([command, ...args].join(" "), { ...options, shell: true });
}

function processResult(command, args, read) {
  return new Promise((resolve, reject) => {
    const child = launch(command, args);
    const timer = setTimeout(() => finish(Object.assign(new Error(), { code: "TIMEOUT" })), 9000);
    function finish(error, value) {
      clearTimeout(timer);
      child.stdin.destroy();
      child.stdout.destroy();
      if (child.exitCode === null) child.kill();
      if (error) reject(error);
      else resolve(value);
    }
    child.on("error", error => finish(error));
    child.stdin.on("error", error => finish(error));
    read(child, finish);
  });
}

function output(command, args) {
  return processResult(command, args, (child, finish) => {
    let data = "";
    child.stdin.end();
    child.stdout.setEncoding("utf8").on("data", chunk => {
      data += chunk;
      if (data.length > 65536) finish(new Error());
    });
    child.on("close", code => finish(null, { code, data }));
  });
}

async function claude() {
  const { data, code } = await output("claude", ["auth", "status"]);
  let auth;
  try { auth = JSON.parse(data); } catch {
    return result(code ? "unsupported" : "error");
  }
  if (auth.loggedIn === false) return result("auth");
  if (auth.loggedIn !== true) return result("error");
  if (auth.authMethod !== "claude.ai") return result("unsupported");
  const account = accountKey(auth);
  const since = account ? await saveAccount(account).catch(() => null) : null;
  // From here every answer names the account, so the Usage Bar knows which remote caches are its own.
  const result = (status, extra = {}) => ({ status, ...extra, ...(account && { account }) });
  let settings = {};
  try { settings = JSON.parse(await readFile(claudeSettings(), "utf8")); } catch (error) { if (error.code !== "ENOENT") return result("error"); }
  // Without the Toolkit statusLine nothing ever reports the limits: say so instead of "no data".
  if (statusLineKind(settings) !== "toolkit") return result("link");
  try {
    const cache = JSON.parse(await readFile(claudeCache, "utf8"));
    if (!Number.isSafeInteger(cache.at) || cache.at > Date.now() + 60_000 || !Array.isArray(cache.windows)) return result("waiting");
    // Received before this account signed in here: the earlier account's limits, not these (per
    // window: a window carries its own time since D20, older caches the cache's).
    const at = (x) => Number.isSafeInteger(x?.at) ? x.at : cache.at;
    const windows = cache.windows.filter(x => !Number.isSafeInteger(since) || at(x) >= since).map(x => quota(x.usedPercent, x.minutes, x.resetsAt))
      .filter(x => x && (!x.resetsAt || x.resetsAt * 1000 > Date.now()));
    // `at` is when Claude Code last handed the limits over, not when this read ran.
    return windows.length ? result("ok", { windows, at: cache.at }) : result("waiting");
  } catch { return result("waiting"); }
}

/** Records the account key next to the cache, written only when it changes, and returns `since`:
 *  when another account replaced the recorded one (a cache older than that is the earlier
 *  account's), else null. The first record has none: the cache already there is taken as its own. */
async function saveAccount(account) {
  let recorded = null;
  try { recorded = JSON.parse(await readFile(claudeAccount, "utf8")); } catch { /* first time */ }
  if (recorded?.account === account) return Number.isSafeInteger(recorded.since) ? recorded.since : null;
  const since = recorded?.account ? Date.now() : null;
  const temporary = claudeAccount + "." + randomUUID();
  try {
    await writeFile(temporary, JSON.stringify(since ? { account, since } : { account }), { mode: 0o600, flag: "wx" });
    await rename(temporary, claudeAccount);
  } finally { await rm(temporary, { force: true }); }
  return since;
}

function codex() {
  return processResult("codex", ["app-server"], (child, finish) => {
    const stream = createInterface({ input: child.stdout });
    const send = (method, id, params) => child.stdin.write(JSON.stringify({ method, id, params }) + "\n");
    stream.on("line", line => {
      let response;
      try { response = JSON.parse(line); } catch { return; }
      if (response.id === 1 && response.result) {
        send("initialized");
        send("account/read", 2, { refreshToken: false });
      } else if (response.id === 2 && response.result) {
        const { account } = response.result;
        if (!account) finish(null, result("auth"));
        else if (account.type === "apiKey" || account.type === "bedrock") finish(null, result("unsupported"));
        else send("account/rateLimits/read", 3);
      } else if (response.id === 3 && response.result) {
        const windows = codexWindows(response.result);
        finish(null, result(windows.length ? "ok" : "no-data", { windows, at: Date.now() }));
      } else if ([1, 2, 3].includes(response.id) && response.error) {
        const status = response.error.code === -32601 ? "unsupported" : "error";
        finish(null, result(status));
      }
    });
    child.on("close", () => finish(null, result("error")));
    send("initialize", 1, { clientInfo: { name: "herdr_koboolean_toolkit", version: "0.3.0" } });
  });
}

async function gemini() {
  const { code, data } = await output("gemini", ["--version"]);
  // Installed and answering: there is still no limit query to make.
  return result(code === 0 && /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(data.trim()) ? "unsupported" : "error");
}

async function readStdin() {
  let input = "";
  process.stdin.setEncoding("utf8");
  for await (const part of process.stdin) {
    input += part;
    if (input.length > 1024 * 1024) break;
  }
  return input;
}

/** Saves the limits from one statusLine payload (`observeClaude`: per session and window, the same
 *  values again are no news). A window left out of a payload is kept while it runs. Several sessions
 *  run this at once (a resize redraws them all), and the cache is read, changed and written: a short
 *  lock keeps one write from dropping another's sessions. Without the lock in time this payload is
 *  skipped: the next one comes soon, and the person's own line must never wait on it. */
async function saveClaudeLimits(input, receivedAt) {
  let payload, windows = [];
  try { payload = JSON.parse(input); windows = claudeWindows(payload); } catch { return; }
  if (!windows.length) return;
  await withCacheLock(async () => {
    let current = null;
    try { current = JSON.parse(await readFile(claudeCache, "utf8")); } catch { /* first payload */ }
    const next = observeClaude(current, windows, payload?.session_id, receivedAt);
    if (!next) return;
    const temporary = claudeCache + "." + randomUUID();
    try {
      await writeFile(temporary, JSON.stringify(next), { mode: 0o600, flag: "wx" });
      await rename(temporary, claudeCache);
    } finally { await rm(temporary, { force: true }); }
  });
}

const CACHE_LOCK = claudeCache + ".lock";
async function withCacheLock(work) {
  for (let waited = 0; waited < 1_000; waited += 20) {
    let handle = null;
    try { handle = await open(CACHE_LOCK, "wx", 0o600); } catch (error) {
      if (error.code !== "EEXIST") return;
      // Left by a process that died while holding it (a write takes milliseconds).
      try { if (Date.now() - (await stat(CACHE_LOCK)).mtimeMs > 5_000) await rm(CACHE_LOCK, { force: true }); } catch { /* gone */ }
      await new Promise((resolve) => setTimeout(resolve, 20));
      continue;
    }
    try { return await work(); } finally { await handle.close(); await rm(CACHE_LOCK, { force: true }); }
  }
}

/** The person's own statusLine, run exactly as before with the same input: its output is the line. */
async function runWrapped(input) {
  let original;
  try { original = JSON.parse(await readFile(wrapFile, "utf8"))?.original; } catch { return 0; }
  if (original?.type !== "command" || typeof original.command !== "string" || !original.command) return 0;
  return new Promise(resolve => {
    const options = { stdio: ["pipe", "inherit", "inherit"], windowsHide: true };
    // On Windows Claude Code runs it through Git Bash (else PowerShell), not the cmd.exe of shell:true.
    const child = process.platform === "win32" ? spawn(...windowsShell(original.command, process.env, existsSync), options)
      : spawn(original.command, { ...options, shell: true });
    child.on("error", () => resolve(1));
    child.on("close", code => resolve(code ?? 1));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

const collectors = { claude, codex, gemini };
const service = process.argv[2];
if (service === "claude-statusline") {
  const input = await readStdin().catch(() => "");
  const receivedAt = Date.now();
  try { await saveClaudeLimits(input, receivedAt); } catch { /* never break the person's status line */ }
  process.exitCode = await runWrapped(input);
} else if (Object.hasOwn(collectors, service)) {
  try {
    console.log(JSON.stringify(await collectors[service]()));
  } catch (error) {
    console.log(JSON.stringify(result(error.code === "ENOENT" ? "missing" : error.code === "TIMEOUT" ? "timeout" : "error")));
  }
} else process.exitCode = 2;
