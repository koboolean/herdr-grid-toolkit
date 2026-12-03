import { spawn } from "node:child_process";
import { readFile, writeFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { claudeWindows, codexWindows, quota, statusLineKind } from "./protocol.mjs";

const claudeCache = join(dirname(process.argv[1]), ".claude-quota.json");
// <HERDR_HOME>/mods/usage-bar/collect.mjs -> <HERDR_HOME>/herdr-koboolean-toolkit/claude-statusline.json:
// the person's own statusLine the Toolkit wraps (written by the installer, never by this script).
const wrapFile = join(dirname(process.argv[1]), "..", "..", "herdr-koboolean-toolkit", "claude-statusline.json");
const claudeSettings = () => join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "settings.json");
const sources = {
  claude: "Claude Code status line / auth status",
  codex: "Codex App Server · account/rateLimits/read",
  gemini: "Gemini CLI · --version",
};
const result = (status, extra = {}) => ({ status, ...extra });

function launch(command, args) {
  // Windows npm shims require cmd.exe. All command names and arguments here are fixed.
  return spawn(command, args, { shell: process.platform === "win32", windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"] });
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
    return result(code ? "unsupported" : "error", { installed: true });
  }
  if (auth.loggedIn === false) return result("auth", { installed: true, authenticated: false });
  if (auth.loggedIn !== true) return result("error", { installed: true });
  const extra = { installed: true, authenticated: true };
  if (auth.authMethod !== "claude.ai") return result("unsupported", extra);
  let settings = {};
  try { settings = JSON.parse(await readFile(claudeSettings(), "utf8")); } catch (error) { if (error.code !== "ENOENT") return result("error", extra); }
  // Without the Toolkit statusLine nothing ever reports the limits: say so instead of "no data".
  if (statusLineKind(settings) !== "toolkit") return result("link", extra);
  try {
    const cache = JSON.parse(await readFile(claudeCache, "utf8"));
    if (!Number.isSafeInteger(cache.at) || cache.at > Date.now() + 60_000 || !Array.isArray(cache.windows)) return result("waiting", extra);
    const windows = cache.windows.map(x => quota(x.usedPercent, x.minutes, x.resetsAt))
      .filter(x => x && (!x.resetsAt || x.resetsAt * 1000 > Date.now()));
    // `at` is when Claude Code last handed the limits over, not when this read ran.
    return windows.length ? result("ok", { ...extra, windows, at: cache.at, received: cache.at }) : result("waiting", extra);
  } catch { return result("waiting", extra); }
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
        if (!account) finish(null, result("auth", { installed: true, authenticated: false }));
        else if (account.type === "apiKey" || account.type === "bedrock") {
          finish(null, result("unsupported", { installed: true, authenticated: true }));
        } else send("account/rateLimits/read", 3);
      } else if (response.id === 3 && response.result) {
        const windows = codexWindows(response.result);
        finish(null, result(windows.length ? "ok" : "no-data",
          { installed: true, authenticated: true, windows, at: Date.now() }));
      } else if ([1, 2, 3].includes(response.id) && response.error) {
        const status = response.error.code === -32601 ? "unsupported" : "error";
        finish(null, result(status, { installed: true }));
      }
    });
    child.on("close", () => finish(null, result("error", { installed: true })));
    send("initialize", 1, { clientInfo: { name: "herdr_koboolean_toolkit", version: "0.3.0" } });
  });
}

async function gemini() {
  const { code, data } = await output("gemini", ["--version"]);
  const version = data.trim();
  return code === 0 && /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)
    ? result("unsupported", { installed: true, version }) : result("error", { installed: true });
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

/** Saves the limits from one statusLine payload. Several Claude Code sessions run this at once:
 *  a payload never replaces a cache written after it was received. */
async function saveClaudeLimits(input, receivedAt) {
  let windows = [];
  try { windows = claudeWindows(JSON.parse(input)); } catch { return; }
  if (!windows.length) return;
  let current = null;
  try { current = JSON.parse(await readFile(claudeCache, "utf8")); } catch { /* first payload */ }
  if (Number.isSafeInteger(current?.at) && current.at > receivedAt) return;
  // Claude Code may leave a window out of a payload ("each window may be independently absent"),
  // and several sessions report at once: one without five_hour must not erase a five_hour window
  // another session reported that is still running. A window past its reset time is not kept.
  const merged = [...windows];
  for (const kept of Array.isArray(current?.windows) ? current.windows : []) {
    const window = quota(kept?.usedPercent, kept?.minutes, kept?.resetsAt);
    if (!window || merged.some(w => w.minutes === window.minutes)) continue;
    if (window.resetsAt && window.resetsAt * 1000 > receivedAt) merged.push(window);
  }
  merged.sort((a, b) => a.minutes - b.minutes);
  const temporary = claudeCache + "." + randomUUID();
  try {
    await writeFile(temporary, JSON.stringify({ at: receivedAt, windows: merged }), { mode: 0o600, flag: "wx" });
    await rename(temporary, claudeCache);
  } finally { await rm(temporary, { force: true }); }
}

/** The person's own statusLine, run exactly as before with the same input: its output is the line. */
async function runWrapped(input) {
  let original;
  try { original = JSON.parse(await readFile(wrapFile, "utf8"))?.original; } catch { return 0; }
  if (original?.type !== "command" || typeof original.command !== "string" || !original.command) return 0;
  return new Promise(resolve => {
    const child = spawn(original.command, { shell: true, stdio: ["pipe", "inherit", "inherit"], windowsHide: true });
    child.on("error", () => resolve(1));
    child.on("close", code => resolve(code ?? 1));
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

const service = process.argv[2];
if (service === "claude-statusline") {
  const input = await readStdin().catch(() => "");
  const receivedAt = Date.now();
  try { await saveClaudeLimits(input, receivedAt); } catch { /* never break the person's status line */ }
  process.exitCode = await runWrapped(input);
} else if (Object.hasOwn(sources, service)) {
  try {
    const data = await { claude, codex, gemini }[service]();
    console.log(JSON.stringify({ ...data, source: sources[service] }));
  } catch (error) {
    const status = error.code === "ENOENT" ? "missing" : error.code === "TIMEOUT" ? "timeout" : "error";
    // Child output and identity fields are deliberately omitted from the wire format.
    console.log(JSON.stringify({ status, source: sources[service] }));
  }
} else process.exitCode = 2;
