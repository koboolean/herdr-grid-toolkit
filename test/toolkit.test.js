import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { installGrid, removeGrid, applyIntegratedGrid, setIntegratedMode, gridActive } from "../features/terminal-grid/mods/terminal-grid/integration.js";
import { assign, cellAt, closeCell, findNode, gridChildren, normalize, gridFont, reconcile, setPreset } from "../features/terminal-grid/mods/terminal-grid/core.js";
import { Toolkit, claudeCommand, installerCommand, stableNode, parseArgs, dockUsage, undockUsage, shapeKey } from "../install.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { windowsShell } from "../features/koboolean-usage/mods/usage-bar/protocol.mjs";
import * as gridCore from "../features/terminal-grid/mods/terminal-grid/core.js";
import * as gridIntegration from "../features/terminal-grid/mods/terminal-grid/integration.js";
import * as i18nModule from "../shared/i18n/index.js";
import * as loginModule from "../features/machine-login/mods/machine-login/login.js";

const original = {
  id: "root", type: "row", children: [
    { id: "sidebar", type: "block", content: { mod: "spaces" } },
    { id: "work", type: "column", children: [
      { id: "git-tabs", type: "row", children: [{ id: "tabs", type: "block", content: { mod: "tabs" } }] },
      { id: "work-body", type: "row", children: [
        { id: "main", type: "block", content: { tab: "active", pane: { gap: 8 } } },
        { id: "panel", hidden: true, type: "block", content: { mod: "git-tools" } },
      ] },
      { id: "status-row", type: "row", children: [] },
    ] },
  ],
};
const ref = (id) => ({ address: `t${id}`, pane: `p${id}`, space: `s${id}`, tab: `tab${id}` });
const gitFile = "layouts/git-tools.json";
const project = "herdr-koboolean-toolkit";

test("Grid assignment applies from a deferred Mod task after rendering", async () => {
  const initial = gridCore.baseLayout();
  let tree = initial;
  const shell = ref(1);
  const state = assign(normalize(), 0, shell);
  const writes = [];
  const timers = [];
  const tasks = [];
  const element = new Proxy({}, { get: () => () => element });
  const bindings = {
    ...gridCore,
    ...gridIntegration,
    View: class {},
    Button: { new: () => element },
    h_flex: () => element,
    svg: () => element,
    props: () => ({ integrated: true }),
    theme: () => ({}),
    checking: () => false,
    layout: () => tree,
    shared: key => key === "layout" ? gridCore.LAYOUT : key === gridCore.STATE_KEY ? state : null,
    spaces: () => [{ id: shell.space, tabs: [{ id: shell.tab }] }],
    panes: () => [{ terminal: shell.address, pane: shell.pane, tab: shell.tab }],
    settings: () => ({ font_size: 14 }),
    appWindow: () => ({ platform: "macos" }),
    focused: () => null,
    exec: async (_command, args) => {
      writes.push(args);
      tree = JSON.parse(args[2]).layout;
      return { code: 0, stdout: '{"ok":true}' };
    },
  };
  const main = fs.readFileSync(new URL("../features/terminal-grid/mods/terminal-grid/main.js", import.meta.url), "utf8");
  const Grid = vm.runInNewContext(main.replace(/^import\s+\{[^}]+\}\s+from\s+"[^"]+";\s*/gm, "")
    .replace("export default class TerminalGrid", "(class TerminalGrid") + ")", { ...i18nModule, ...bindings });
  const view = new Grid();
  view.role = "bar";
  view.gone = {};
  const cx = {
    timer: { after: (_ms, callback) => timers.push(callback) },
    spawn: callback => tasks.push(callback(cx)),
    notify() {},
  };
  view.render(cx);
  view.render(cx);
  assert.equal(timers.length, 1);
  assert.equal(writes.length, 0);
  assert.equal(tree, initial);
  timers.shift()(cx);
  await Promise.all(tasks);
  assert.equal(writes.length, 1);
  assert.equal(findNode(tree, "tg-term-0").content.terminal, shell.address);
});

// Herdr cancels a closed copy's pending calls and a cancelled task's promise never settles
// (gpui-kit `Task`; reproduced in Herdr 0.1.18 with a probe Mod). These helpers load a Mod's
// main.js with a fake clock, so a stranded call can be modelled exactly: a promise that
// never resolves, never rejects and never runs `finally`.
const stranded = () => new Promise(() => {});
function loadMod(file, bindings) {
  const source = fs.readFileSync(new URL(file, import.meta.url), "utf8");
  return vm.runInNewContext(source.replace(/^import\s+\{[^}]+\}\s+from\s+"[^"]+";\s*/gm, "")
    .replace(/export default class (\w+)/, "(class $1") + ")", { ...i18nModule, ...bindings });
}
function asyncCx(clock, extra = {}) {
  const cx = {
    sleeps: 0,
    notify() {},
    sleep: async ms => { cx.sleeps++; clock.now += ms; },
    timer: { after: () => {}, every: () => {} },
    spawn: callback => callback(cx),
    ...extra,
  };
  return cx;
}
function gridHarness(initial) {
  const shell = ref(1);
  const state = initial ?? assign(normalize(), 0, shell);
  const clock = { now: 1_000_000 };
  const harness = { tree: installGrid(original), writes: [], plan: [], notices: [], focused: [], clock };
  const element = new Proxy({}, { get: () => () => element });
  const bindings = {
    ...gridCore, ...gridIntegration,
    Date: { now: () => clock.now }, JSON, Number, Object, Math, String, Array, Promise, Error,
    View: class {}, Button: { new: () => element }, h_flex: () => element, svg: () => element,
    props: () => ({ role: "bar", integrated: true }), theme: () => ({}), checking: () => false,
    layout: () => harness.tree,
    shared: key => key === "layout" ? gridIntegration.GIT_LAYOUT : key === gridCore.STATE_KEY ? state : null,
    setShared: (key, value) => { if (key === "terminal-grid.focus" && value?.address) harness.focused.push(value.address); },
    notify: notice => harness.notices.push(notice), run: () => {},
    spaces: () => [{ id: shell.space, tabs: [{ id: shell.tab }] }],
    panes: () => [{ terminal: shell.address, pane: shell.pane, tab: shell.tab }],
    focused: () => harness.focus ?? null, settings: () => ({ font_size: 14 }), appWindow: () => ({ platform: "macos" }),
    exec: (_command, args) => {
      harness.writes.push(args);
      const next = harness.plan.shift();
      if (next === "hang") return stranded();
      if (next === "reject") return Promise.reject(new Error("exec timed out"));
      if (next === "fail") return Promise.resolve({ code: 1, stdout: '{"ok":false,"error":"denied"}', stderr: "" });
      if (next === "silent") return Promise.resolve({ code: 2, stdout: "", stderr: "socket refused" });
      harness.tree = JSON.parse(args[2]).layout;
      return Promise.resolve({ code: 0, stdout: '{"ok":true}' });
    },
  };
  const Grid = loadMod("../features/terminal-grid/mods/terminal-grid/main.js", bindings);
  harness.bar = () => Object.assign(new Grid(), { role: "bar", gone: {} });
  harness.active = () => gridActive(harness.tree);
  return harness;
}

test("a layout write stranded by a closed Grid copy is released by its close()", async () => {
  const grid = gridHarness();
  const first = grid.bar();
  grid.plan.push("hang");
  void first.command("enter", asyncCx(grid.clock));     // its exec never settles
  await Promise.resolve();
  assert.equal(grid.writes.length, 1);
  await first.close();                                  // the layout slot goes
  const second = grid.bar();
  const cx = asyncCx(grid.clock);
  await second.command("enter", cx);
  assert.equal(cx.sleeps, 0, "the next copy must not wait for a closed copy's write");
  assert.equal(grid.writes.length, 2);
  assert.equal(grid.active(), true);
  await second.command("leave", cx);
  assert.equal(grid.active(), false);
});

test("a stranded layout write expires, so commands and sync never block for good", async () => {
  const grid = gridHarness();
  const bar = grid.bar();
  grid.plan.push("hang");
  void bar.command("enter", asyncCx(grid.clock));       // no close() call at all
  await Promise.resolve();
  const queued = [];
  const renderCx = asyncCx(grid.clock, { timer: { after: (_ms, callback) => queued.push(callback) } });
  bar.queueSync(renderCx);
  assert.equal(queued.length, 0, "sync waits while the write may still be live");
  const cx = asyncCx(grid.clock);
  await bar.command("toggle", cx);                      // cmd-alt-g after the hang
  assert.ok(cx.sleeps > 0 && cx.sleeps * 20 <= 7000 + 20, `bounded wait, slept ${cx.sleeps}×20ms`);
  assert.equal(grid.writes.length, 2);
  assert.equal(grid.active(), true);
  // A key command arriving later is handled at once: the loop is not held.
  const later = asyncCx(grid.clock);
  await bar.command("leave", later);
  assert.equal(later.sleeps, 0);
  assert.equal(grid.active(), false);
});

test("a failed or timed-out layout write never keeps later writes waiting", async () => {
  const grid = gridHarness();
  const bar = grid.bar();
  const cx = asyncCx(grid.clock);
  grid.plan.push("reject", "fail");
  await bar.command("enter", cx);                       // exec timeout → rejected
  await bar.command("enter", cx);                       // app refused the layout
  assert.equal(grid.active(), false);
  assert.equal(grid.notices.length, 2);
  await bar.command("enter", cx);
  assert.equal(cx.sleeps, 0, "no latch is left behind by a failure");
  assert.equal(grid.writes.length, 3);
  assert.equal(grid.active(), true);
});

test("a failed layout command reports its own error, not a JSON parse error", async () => {
  const grid = gridHarness();
  grid.plan.push("silent");
  await grid.bar().command("enter", asyncCx(grid.clock));
  assert.equal(grid.notices.length, 1);
  assert.match(grid.notices[0].body, /socket refused/);
});

test("direction keys with nothing focused start from the first shown cell, even when slot 0 was removed", async () => {
  // 2×2 with slot 0 removed: the top row is slot 1 alone, below it slot 3 holds a shell.
  const state = { ...assign(setPreset(normalize(), "2x2"), 3, ref(3)), removed: [0] };
  const grid = gridHarness(state);
  const bar = grid.bar();
  await bar.command("enter", asyncCx(grid.clock));
  grid.focused.length = 0;
  await bar.command("direction-down", asyncCx(grid.clock));
  assert.deepEqual(grid.focused, ["t3"]);
});

test("applyIntegratedGrid returns null instead of throwing when the grid node is gone", () => {
  const installed = installGrid(original);
  const broken = structuredClone(installed);
  const stack = findNode(broken, "tg-git-terminal-mode");
  stack.children = stack.children.filter((child) => child.id !== "tg-grid");
  assert.equal(applyIntegratedGrid(broken, assign(normalize(), 0, ref(1))), null);
});

function usageHarness({ installer = "cd '/repo' && ./install.sh" } = {}) {
  const clock = { now: 2_000_000 };
  const harness = { calls: [], commands: [], missing: [], hang: 0, clock, plan: [], sharedState: new Map(), overlays: [],
    machines: [], files: {}, reads: [], reply: {} };
  const store = new Map();
  harness.texts = [];
  const element = new Proxy({}, { get: (_t, name) => (...args) => {
    if (name === "child" && typeof args[0] === "string") harness.texts.push(args[0]);
    return element;
  } });
  harness.tips = [];
  // What a render of this copy shows as plain text.
  harness.shown = (view) => { harness.texts = []; harness.tips = []; view.render(view.cx); return harness.texts; };
  harness.handlers = {};
  const button = id => {
    const el = new Proxy({}, { get: (_t, name) => name === "on_click" ? fn => { harness.handlers[id] = fn; return el; }
      : (...args) => {
        if (name === "child" && typeof args[0] === "string") harness.texts.push(args[0]);
        if (name === "tooltip") harness.tips.push(args[0]);
        return el;
      } });
    return el;
  };
  // A real click path: render the copy, then call the handler its button registered.
  harness.click = (view, id) => { harness.handlers = {}; view.render(view.cx); harness.handlers[id](null, Object.assign(view.cx, { stop_propagation() {} })); };
  harness.store = store;
  const bindings = {
    Date: Object.assign(function (ms) { return new Date(ms ?? clock.now); }, { now: () => clock.now }),
    JSON, Number, Math, Array, Promise, Error, Boolean, Map, Object,
    View: class {}, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
    Button: { new: button }, theme: () => ({}), props: () => harness.props ?? {},
    shared: key => harness.sharedState.get(key), setShared: (key, value) => harness.sharedState.set(key, value),
    openOverlay: spec => harness.overlays.push(spec), closeOverlay: () => null,
    checking: () => false, appHome: () => "/home", appWindow: () => ({ visible: true }), NODE: "/recorded/node", INSTALLER: installer,
    machines: () => harness.machines,
    // A connected machine's file, as Herdr's remote read gives it: text, null when absent, or a rejection.
    readTextFile: (file, { on }) => {
      harness.reads.push(`${on}:${file}`);
      const value = harness.files[on]?.[file];
      if (typeof value === "function") return value();
      return value instanceof Error ? Promise.reject(value) : Promise.resolve(value ?? null);
    },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) },
    exec: (command, args) => {
      harness.commands.push(command);
      if (harness.missing.includes(command)) return Promise.reject(new Error("No such file or directory"));
      harness.calls.push(args[1]);
      if (harness.hang > 0) { harness.hang--; return stranded(); }
      if (harness.reply[args[1]]) return Promise.resolve({ code: 0, stdout: JSON.stringify(harness.reply[args[1]]()) });
      const step = harness.plan.shift();
      if (typeof step === "function") return step(args[1]);
      return Promise.resolve({ code: 0, stdout: '{"status":"unsupported"}' });
    },
  };
  const Usage = loadMod("../features/koboolean-usage/mods/usage-bar/main.js", bindings);
  harness.copy = (props) => {
    harness.props = props;
    const view = new Usage();
    const tasks = [];
    const cx = asyncCx(clock, {
      spawn: callback => tasks.push(callback(cx)),
      timer: { after: (_ms, callback) => once.push(() => callback(cx)), every: (_ms, callback) => every.push(() => callback(cx)) },
    });
    const once = [], every = [];
    view.init({}, cx);
    // One timer turn: pending one-shot timers, else one round of the repeating ones.
    view.tick = async () => { for (const timer of once.length ? once.splice(0) : every) timer(); await Promise.resolve(); };
    view.tasks = tasks;
    view.cx = cx;
    return view;
  };
  return harness;
}

test("a usage collection stranded by a closed copy does not stop that service for good", async () => {
  const usage = usageHarness();
  usage.hang = 3;                                     // all three services hang in copy A
  const a = usage.copy();
  await a.tick();
  assert.equal(usage.calls.length, 3);
  await a.close();                                    // layout switch: copy A goes
  const b = usage.copy();
  await b.tick();
  await Promise.all(b.tasks);
  assert.equal(usage.calls.length, 6, "copy B collects again after A was closed");
  await b.tick();                                     // finished runs wait for their interval
  assert.equal(usage.calls.length, 6, "no duplicate collector while results are fresh");
});

test("usage collection runs the recorded Node.js, falls back to PATH, and names a missing Node.js", async () => {
  const usage = usageHarness();
  const a = usage.copy();
  await a.tick();
  await Promise.all(a.tasks);
  assert.deepEqual([...new Set(usage.commands)], ["/recorded/node"], "the installer's absolute path, not a bare node");

  const moved = usageHarness();                       // the recorded version was removed
  moved.missing = ["/recorded/node"];
  const b = moved.copy();
  await b.tick();
  await Promise.all(b.tasks);
  assert.equal(moved.calls.length, 3, "every service still collected through PATH");
  assert.ok(!moved.shown(b).includes("Node.js not found"));

  const none = usageHarness();                        // Herdr from the Dock, Node.js only in a shell profile
  none.missing = ["/recorded/node", "node"];
  const c = none.copy();
  await c.tick();
  await Promise.all(c.tasks);
  assert.equal(none.calls.length, 0);
  assert.ok(none.shown(c).includes("Node.js not found"), "the chip says what is wrong");
});

test("the details popup copies the whole command that gets a service out of its status", async () => {
  const usage = usageHarness();
  usage.plan = [() => Promise.resolve({ code: 0, stdout: '{"status":"link"}' })];
  const bar = usage.copy();
  await bar.tick();
  await Promise.all(bar.tasks);
  const popup = usage.copy({ role: "details" });
  const command = "cd '/repo' && ./install.sh install claude-statusline";
  assert.ok(usage.shown(popup).includes(command), "the command is shown whole, runnable from any folder");
  const copied = [];
  popup.cx.write_to_clipboard = text => copied.push(text);
  usage.click(popup, "kb-usage-copy-claude");
  assert.deepEqual(copied, [command]);
  assert.ok(usage.shown(popup).includes("Copied"));
  await popup.tick();                                 // the confirmation goes away by itself
  assert.ok(!usage.shown(popup).includes("Copied"));
  assert.ok(!usage.handlers["kb-usage-copy-gemini"], "no command where there is nothing to run");
});

test("the installer records this machine's Node.js in the installed Usage Bar and stays idempotent", (t) => {
  const { home, kit: toolkit, write } = fixture(t);
  write("fixture-source/features/koboolean-usage/mods/usage-bar/runtime.js", 'export const NODE = "node";\n');
  toolkit.install(["usage-bar"]);
  const runtime = path.join(home, "mods", "usage-bar", "runtime.js");
  const recorded = /export const NODE = (".*");/.exec(fs.readFileSync(runtime, "utf8"));
  assert.ok(recorded && path.isAbsolute(JSON.parse(recorded[1])), "an absolute path, not the repository default");
  assert.ok(fs.readFileSync(runtime, "utf8").includes(`export const INSTALLER = ${JSON.stringify(installerCommand(toolkit.source, "darwin"))};`));
  assert.equal(installerCommand("/Users/a b/it's", "darwin"), "cd '/Users/a b/it'\\''s' && ./install.sh");
  assert.equal(installerCommand("C:\\Users\\a b\\kit", "win32"), "& 'C:\\Users\\a b\\kit\\install.ps1'");
  const before = fs.statSync(runtime).mtimeMs;
  toolkit.install(["usage-bar"]);
  assert.equal(fs.statSync(runtime).mtimeMs, before, "a repeat install does not rewrite it");
});

test("a usage collection that never settles expires instead of blocking refresh", async () => {
  const usage = usageHarness();
  usage.hang = 3;
  const a = usage.copy();
  await a.tick();
  assert.equal(usage.calls.length, 3);
  await a.tick();
  assert.equal(usage.calls.length, 3, "a live run is not duplicated");
  usage.clock.now += 20_000;                          // past the 14 s exec timeout + margin
  await a.tick();
  assert.equal(usage.calls.length, 6);
});

const settled = () => new Promise(resolve => setImmediate(resolve));

test("the refresh button collects every shown service now and never duplicates a live run", async () => {
  const usage = usageHarness();
  const bar = usage.copy();
  await bar.tick(); await settled();                  // first automatic round
  assert.equal(usage.calls.length, 3);
  await bar.tick(); await settled();                  // fresh results: the timer adds nothing
  assert.equal(usage.calls.length, 3);
  usage.clock.now += 3_000;
  usage.hang = 3;
  usage.click(bar, "kb-usage-refresh"); await settled();
  assert.deepEqual(usage.calls.slice(3), ["claude", "codex", "gemini"], "manual refresh skips the interval");
  for (let i = 0; i < 5; i++) usage.click(bar, "kb-usage-refresh");
  await bar.tick(); await settled();
  assert.equal(usage.calls.length, 6, "rapid clicks and the timer never start a second collector");
  usage.clock.now += 20_000;                          // the stranded runs expire
  usage.click(bar, "kb-usage-refresh"); await settled();
  assert.equal(usage.calls.length, 9, "the button works again after a hang");
  usage.click(bar, "kb-usage-refresh"); await settled();
  assert.equal(usage.calls.length, 9, "a click within 3 s of the last attempt is ignored");
});

test("collapsing pauses automatic refresh and expanding resumes it; hidden services are skipped", async () => {
  const usage = usageHarness();
  const bar = usage.copy();
  await bar.tick(); await settled();
  usage.click(bar, "kb-usage-toggle");
  assert.equal(usage.sharedState.get("koboolean-usage.view").collapsed, true);
  usage.clock.now += 3_600_000;                       // everything is due
  await bar.tick(); await settled();
  assert.equal(usage.calls.length, 3, "no collection while folded");
  usage.click(bar, "kb-usage-toggle"); await settled();
  assert.equal(usage.sharedState.get("koboolean-usage.view").collapsed, false);
  assert.equal(usage.calls.length, 6, "expanding refreshes what is due");
  const details = usage.copy({ role: "details" });     // the popup is another copy
  usage.click(details, "kb-usage-show-gemini");
  assert.equal(JSON.stringify(usage.sharedState.get("koboolean-usage.view").hidden), "[\"gemini\"]");
  usage.clock.now += 3_600_000;
  await bar.tick(); await settled();
  assert.deepEqual(usage.calls.slice(6), ["claude", "codex"]);
});

test("a late result from an expired run never overwrites a newer one", async () => {
  const usage = usageHarness();
  let releaseOld;
  const ok = used => ({ code: 0, stdout: JSON.stringify({ status: "ok", at: usage.clock.now, windows: [{ usedPercent: used, minutes: 300, resetsAt: null }] }) });
  usage.sharedState.set("koboolean-usage.view", { hidden: ["codex", "gemini"] });
  usage.plan.push(() => new Promise(resolve => { releaseOld = () => resolve(ok(10)); }));
  const bar = usage.copy();
  await bar.tick(); await settled();                  // claude: slow run A
  usage.clock.now += 20_000;                          // A expires
  usage.plan.push(() => Promise.resolve(ok(55)));
  usage.click(bar, "kb-usage-refresh"); await settled();   // run B answers 55 %
  releaseOld(); await settled();                      // A answers 10 % afterwards
  const cached = JSON.parse(usage.store.get("koboolean-usage:v1:claude"));
  assert.equal(cached.windows[0].usedPercent, 55);
  assert.equal(usage.calls.length, 2);
});

// ---- Claude Code statusLine link ------------------------------------------------------------
function claudeFixture(t, settings) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "herdr kit claude "));   // spaces on purpose
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, "herdr home"), claudeDir = path.join(root, ".claude"), bin = path.join(root, "bin");
  fs.mkdirSync(path.join(home, "layouts"), { recursive: true });
  fs.cpSync(new URL("../features/koboolean-usage/mods/usage-bar/", import.meta.url), path.join(home, "mods", "usage-bar"), { recursive: true });
  fs.mkdirSync(bin);
  // The fake `claude auth status`: a .cmd on Windows (found through PATH x PATHEXT, run by cmd.exe).
  if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), '@echo {"loggedIn":true,"authMethod":"claude.ai"}\r\n');
  else fs.writeFileSync(path.join(bin, "claude"), '#!/bin/sh\necho \'{"loggedIn":true,"authMethod":"claude.ai"}\'\n', { mode: 0o755 });
  if (settings !== undefined) {
    fs.mkdirSync(claudeDir);
    fs.writeFileSync(path.join(claudeDir, "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings, null, 2), { mode: 0o640 });
  }
  // One PATH key: Windows spells it Path, and a second spelling would leave which one counts open.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== "PATH"));
  Object.assign(env, { CLAUDE_CONFIG_DIR: claudeDir, PATH: `${bin}${path.delimiter}${process.env.PATH}` });
  const kit = new Toolkit({ home, app: false, log: () => {} });
  const file = path.join(claudeDir, "settings.json");
  const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
  const collect = path.join(home, "mods", "usage-bar", "collect.mjs");
  const run = (args, input) => spawnSync(process.execPath, [collect, ...args], { input, env, encoding: "utf8" });
  const backups = () => { const dir = path.join(home, "herdr-koboolean-toolkit", "backups", "claude"); return fs.existsSync(dir) ? fs.readdirSync(dir) : []; };
  return { kit, env, file, read, run, backups, home, claudeDir };
}
/** Runs a statusLine command as Claude Code does: through sh, or on Windows through Git Bash, else PowerShell. */
const asClaudeCode = (command, input, env) => process.platform === "win32"
  ? spawnSync(...windowsShell(command, env, fs.existsSync), { input, env, encoding: "utf8" })
  : spawnSync(command, { shell: true, input, env, encoding: "utf8" });
const payload = (five, week) => JSON.stringify({ rate_limits: { five_hour: { used_percentage: five, resets_at: Math.floor(Date.now() / 1000) + 3600 },
  seven_day: { used_percentage: week, resets_at: Math.floor(Date.now() / 1000) + 86400 } } });

test("claude link: no Claude Code folder is skipped, not an error", t => {
  const { kit, env } = claudeFixture(t);
  assert.equal(kit.linkClaude({ env }), "skipped");
});

test("claude link adds only statusLine, keeps every other setting, backs up uniquely, is idempotent", t => {
  const original = { model: "opus", hooks: { Stop: [{ hooks: [{ type: "command", command: "x" }] }] }, permissions: { allow: ["Bash(ls)"] }, mcpServers: { a: { command: "b" } } };
  const c = claudeFixture(t, original);
  assert.equal(c.run(["claude"]).stdout.includes('"status":"link"'), true, "not linked: says so instead of no-data");
  // Windows keeps no POSIX permission bits (0o640 reads back as 0o666): there "kept" means unchanged.
  const mode = fs.statSync(c.file).mode & 0o777;
  if (process.platform !== "win32") assert.equal(mode, 0o640);
  assert.equal(c.kit.linkClaude({ env: c.env }), "linked");
  const linked = c.read();
  assert.deepEqual({ ...linked, statusLine: undefined }, { ...original, statusLine: undefined });
  assert.match(linked.statusLine.command, /claude-statusline$/);
  assert.equal(fs.statSync(c.file).mode & 0o777, mode, "file mode kept");
  assert.equal(c.backups().length, 1);
  assert.equal(c.kit.linkClaude({ env: c.env }), "unchanged");
  assert.equal(c.backups().length, 1, "a repeat install writes no second backup");
  assert.equal(c.run(["claude"]).stdout.includes('"status":"waiting"'), true, "linked, nothing received yet");
  // Claude Code runs the command through a shell: exactly the string in settings.
  const shell = asClaudeCode(linked.statusLine.command, payload(42, 7), c.env);
  assert.equal(shell.status, 0);
  assert.equal(shell.stdout, "", "no own output: an unlinked person's line stays as before (empty)");
  const ok = JSON.parse(c.run(["claude"]).stdout);
  assert.equal(ok.status, "ok");
  assert.deepEqual(ok.windows.map(w => [w.minutes, w.usedPercent]), [[300, 42], [10080, 7]]);
  assert.equal(c.kit.unlinkClaude({ env: c.env }), "unlinked");
  assert.deepEqual(c.read(), original);
  assert.equal(c.backups().length, 2, "unlink keeps its own backup, the first one is never overwritten");
});

test("claude link wraps an existing statusLine: its output and padding stay, unlink restores it", t => {
  // A command for the shell Claude Code will use here: sh / Git Bash, or PowerShell on a Windows without Git Bash.
  const powershell = process.platform === "win32" && windowsShell("", process.env, fs.existsSync)[0] === "powershell.exe";
  const mine = { type: "command", padding: 2, command: powershell
    ? "$i = [Console]::In.ReadToEnd(); [Console]::Out.Write('MY LINE ' + $i.Substring(0, 1))"
    : "printf 'MY LINE %s' \"$(cat | head -c 1)\"" };
  const c = claudeFixture(t, { statusLine: mine, theme: "dark" });
  assert.equal(c.kit.linkClaude({ env: c.env }), "linked");
  const linked = c.read();
  assert.equal(linked.statusLine.padding, 2);
  assert.equal(linked.theme, "dark");
  const shell = asClaudeCode(linked.statusLine.command, payload(10, 20), c.env);
  assert.equal(shell.stdout, "MY LINE {", "the person's command ran with the same input and drew the line");
  assert.equal(JSON.parse(c.run(["claude"]).stdout).windows[0].usedPercent, 10);
  // Changed by the person afterwards: theirs, untouched by uninstall.
  c.kit.unlinkClaude({ env: c.env });
  assert.deepEqual(c.read().statusLine, mine);
  c.kit.linkClaude({ env: c.env });
  const changed = { ...c.read(), statusLine: { type: "command", command: "echo changed" } };
  fs.writeFileSync(c.file, JSON.stringify(changed));
  assert.equal(c.kit.unlinkClaude({ env: c.env }), "untouched");
  assert.deepEqual(c.read(), changed);
});

test("claude link refuses settings it cannot safely edit", t => {
  const odd = claudeFixture(t, { statusLine: "not-a-command" });
  assert.throws(() => odd.kit.linkClaude({ env: odd.env }), /isn't a command/);
  assert.deepEqual(odd.read(), { statusLine: "not-a-command" });
  const broken = claudeFixture(t, "{ not json");
  assert.throws(() => broken.kit.linkClaude({ env: broken.env }), /JSON/);
  assert.equal(fs.readFileSync(broken.file, "utf8"), "{ not json");
});

test("an older statusLine payload never replaces a newer one from another session", t => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  const cache = path.join(c.home, "mods", "usage-bar", ".claude-quota.json");
  fs.writeFileSync(cache, JSON.stringify({ at: Date.now() + 30_000, windows: [{ usedPercent: 80, minutes: 300, resetsAt: null }] }));
  c.run(["claude-statusline"], payload(5, 5));
  assert.equal(JSON.parse(fs.readFileSync(cache, "utf8")).windows[0].usedPercent, 80);
});

test("a payload without five_hour keeps the running 5-hour window another session reported", t => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  const now = Math.floor(Date.now() / 1000);
  const weekOnly = (used) => JSON.stringify({ rate_limits: { seven_day: { used_percentage: used, resets_at: now + 86400 } } });
  c.run(["claude-statusline"], payload(30, 60));                  // both windows
  c.run(["claude-statusline"], weekOnly(61));                      // another session: 7-day only
  let ok = JSON.parse(c.run(["claude"]).stdout);
  assert.deepEqual(ok.windows.map(w => [w.minutes, w.usedPercent]), [[300, 30], [10080, 61]], "5h kept, 7d updated");
  // A kept window whose reset has passed is dropped, not shown.
  const cache = path.join(c.home, "mods", "usage-bar", ".claude-quota.json");
  fs.writeFileSync(cache, JSON.stringify({ at: Date.now() - 1000, windows: [
    { usedPercent: 90, minutes: 300, resetsAt: now - 60 }, { usedPercent: 61, minutes: 10080, resetsAt: now + 86400 }] }));
  c.run(["claude-statusline"], weekOnly(62));
  ok = JSON.parse(c.run(["claude"]).stdout);
  assert.deepEqual(ok.windows.map(w => [w.minutes, w.usedPercent]), [[10080, 62]]);
});

test("the statusLine uses node as found on PATH, not a versioned install path", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "node-bin-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // A link on PATH, as Homebrew's /opt/homebrew/bin/node is: its own path is kept, not what it points to.
  // Windows makes symlinks only with Developer Mode or admin rights, so there the link case can't be
  // set up; a plain file on PATH still checks that the PATH entry, not process.execPath, is returned.
  try { fs.symlinkSync(process.execPath, path.join(dir, "node")); }
  catch (error) {
    if (error.code !== "EPERM" || process.platform !== "win32") throw error;
    t.diagnostic("symlinks not permitted for this Windows account: link resolution NOT VERIFIED here, PATH entry checked with a file");
    fs.writeFileSync(path.join(dir, "node"), "", { mode: 0o755 });
  }
  assert.equal(stableNode({ PATH: `${dir}${path.delimiter}/nonexistent` }, "darwin", "/fallback"), path.join(dir, "node"));
  assert.equal(stableNode({ PATH: "/nonexistent" }, "darwin", "/fallback"), "/fallback");
  // Windows looks for node.exe (or an npm-style node.cmd) on PATH.
  fs.writeFileSync(path.join(dir, "node.exe"), "", { mode: 0o755 });   // executable on POSIX too (X_OK)
  assert.equal(stableNode({ Path: dir }, "win32", "C:\\fallback"), path.join(dir, "node.exe"));
});

test("the statusLine command quotes paths with spaces and uses forward slashes", () => {
  assert.equal(claudeCommand("C:\\Program Files\\nodejs\\node.exe", "C:\\Users\\a b\\herdr-app\\mods\\usage-bar\\collect.mjs"),
    '"C:/Program Files/nodejs/node.exe" "C:/Users/a b/herdr-app/mods/usage-bar/collect.mjs" claude-statusline');
  assert.equal(claudeCommand("C:\\n\\node.exe", "C:\\a b\\collect.mjs", true), '& "C:/n/node.exe" "C:/a b/collect.mjs" claude-statusline',
    "PowerShell needs its call operator before a quoted path");
});

test("windowsShell: Git Bash as Claude Code finds it, never WSL's bash, else PowerShell", () => {
  const files = (...list) => (file) => list.map(f => f.toLowerCase()).includes(file.toLowerCase());
  const git = "C:\\Program Files\\Git";
  const bash = `${git}\\bin\\bash.exe`;
  assert.deepEqual(windowsShell("x", { Path: `C:\\Windows\\System32;"${git}\\cmd\\"` }, files(`${git}\\cmd\\git.exe`, bash, "C:\\Windows\\System32\\bash.exe")),
    [bash, ["-c", "x"]], "Git\\cmd on PATH, quoted with a trailing separator; System32's (WSL) bash.exe ignored");
  assert.deepEqual(windowsShell("x", { PATH: `${git}\\mingw64\\bin` }, files(`${git}\\mingw64\\bin\\git.exe`, bash))[0], bash);
  assert.deepEqual(windowsShell("x", { PATH: `${git}\\bin` }, files(`${git}\\bin\\git.exe`, bash))[0], bash, "Git\\bin itself on PATH");
  assert.deepEqual(windowsShell("x", { Path: `${git}\\cmd`, CLAUDE_CODE_GIT_BASH_PATH: "D:\\g\\bin\\bash.exe" },
    files(`${git}\\cmd\\git.exe`, bash, "D:\\g\\bin\\bash.exe"))[0], "D:\\g\\bin\\bash.exe", "the variable wins");
  for (const given of ["D:\\g\\bin\\git.exe", "D:\\missing\\bash.exe"]) {
    assert.equal(windowsShell("x", { Path: `${git}\\cmd`, CLAUDE_CODE_GIT_BASH_PATH: given }, files(`${git}\\cmd\\git.exe`, bash, "D:\\g\\bin\\git.exe"))[0],
      bash, `ignored like Claude Code does: ${given}`);
  }
  assert.deepEqual(windowsShell("x", { Path: "C:\\Windows\\System32" }, files("C:\\Windows\\System32\\bash.exe")),
    ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "x"]]);
});

test("claude link on Windows writes the form of the shell Claude Code will run it with", t => {
  const c = claudeFixture(t, {});
  const kit = new Toolkit({ home: c.home, app: false, platform: "win32", log: () => {} });
  const bin = path.join(c.claudeDir, "..", "bin");
  kit.linkClaude({ env: { Path: bin, CLAUDE_CONFIG_DIR: c.claudeDir }, node: "C:\\n\\node.exe" });
  assert.match(c.read().statusLine.command, /^& "C:\/n\/node\.exe" ".*collect\.mjs" claude-statusline$/, "no Git Bash: PowerShell");
  const gitBash = path.join(bin, "bash.exe");
  fs.writeFileSync(gitBash, "");
  assert.equal(kit.linkClaude({ env: { Path: bin, CLAUDE_CONFIG_DIR: c.claudeDir, CLAUDE_CODE_GIT_BASH_PATH: gitBash }, node: "C:\\n\\node.exe" }), "linked");
  assert.match(c.read().statusLine.command, /^"C:\/n\/node\.exe" ".*collect\.mjs" claude-statusline$/, "Git Bash: no call operator");
  assert.equal(kit.claudeLink({ CLAUDE_CONFIG_DIR: c.claudeDir }).kind, "toolkit", "both forms are recognised as the Toolkit's");
});

test("Windows without Git Bash: the link and a wrapped PowerShell statusLine run through PowerShell",
  { skip: process.platform !== "win32" && "PowerShell is Claude Code's statusLine shell only on Windows" }, t => {
  const mine = { type: "command", command: "$i = [Console]::In.ReadToEnd(); [Console]::Out.Write('PS ' + $i.Substring(0, 1))" };
  const c = claudeFixture(t, { statusLine: mine });
  // PATH without Git: only the fake claude, System32 and Windows PowerShell.
  const system = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
  const env = { ...c.env, PATH: [path.join(c.claudeDir, "..", "bin"), system, path.join(system, "WindowsPowerShell", "v1.0")].join(";"), CLAUDE_CODE_GIT_BASH_PATH: "" };
  assert.equal(windowsShell("", env, fs.existsSync)[0], "powershell.exe");
  assert.equal(c.kit.linkClaude({ env }), "linked");
  const command = c.read().statusLine.command;
  assert.match(command, /^& /);
  const shell = asClaudeCode(command, payload(15, 25), env);
  assert.equal(shell.status, 0, shell.stderr);
  assert.equal(shell.stdout, "PS {", "the person's PowerShell line ran with the same input");
  assert.equal(JSON.parse(c.run(["claude"]).stdout).windows[0].usedPercent, 15);
});

// ---- Grid drag & drop over the whole cell ---------------------------------------------------
test("cellAt: a header's cell runs over its terminal down to the next row; empty cells are whole", () => {
  const boxes = new Map([
    [0, { x: 0, y: 0, width: 100, height: 26, kind: "head" }],
    [1, { x: 101, y: 0, width: 100, height: 26, kind: "head" }],
    [3, { x: 0, y: 200, width: 150, height: 26, kind: "head" }],      // irregular second row: 2 cells
    [4, { x: 151, y: 200, width: 50, height: 180, kind: "empty" }],
  ]);
  assert.equal(cellAt(boxes, { x: 50, y: 10 }), 0, "header");
  assert.equal(cellAt(boxes, { x: 50, y: 150 }), 0, "terminal under the header");
  assert.equal(cellAt(boxes, { x: 150, y: 199 }), 1);
  assert.equal(cellAt(boxes, { x: 100.5, y: 50 }), null, "the divider between cells");
  assert.equal(cellAt(boxes, { x: 20, y: 300 }, 380), 3, "last row ends at the grid bottom");
  assert.equal(cellAt(boxes, { x: 20, y: 390 }, 380), null, "below the grid: outside");
  assert.equal(cellAt(boxes, { x: 160, y: 379 }), 4, "an empty cell is its own whole box");
  assert.equal(cellAt(boxes, { x: 160, y: 381 }), null);
  assert.equal(cellAt(boxes, { x: 500, y: 10 }), null, "right of the grid");
  assert.equal(cellAt(boxes, { x: 50, y: -5 }), null, "above the grid");
});

function dragHarness() {
  const a = ref(1), b = ref(2);
  let state = assign(assign(setPreset(normalize(), "2x2"), 0, a), 2, b);
  const counters = { setShared: 0, exec: 0, run: 0 };
  let tree = setIntegratedMode(installGrid(original), state, true);
  const handlers = [];        // per copy: { on_window_mouse_move, on_window_mouse_up, on_mouse_down }
  let current = null;
  const element = new Proxy({}, { get: (_t, name) => (...args) => {
    if (current && typeof name === "string" && name.startsWith("on_")) {
      current[name] = args.at(-1);
      if (name === "on_mouse_down" && /drag = \{/.test(String(args.at(-1)))) current.startDrag = args.at(-1);
    }
    if (name === "when") return args[0] ? args[1](element) : element;
    return element;
  } });
  const bindings = {
    ...gridCore, ...gridIntegration,
    JSON, Number, Object, Math, String, Array, Promise, Error, Date, Map, Set, Boolean,
    View: class {}, Button: { new: () => element }, h_flex: () => element, v_flex: () => element, div: () => element, svg: () => element, image: () => element,
    props: () => current?.props ?? {}, theme: () => ({ accent: "#3366ff" }), checking: () => false,
    layout: () => tree,
    shared: key => key === "layout" ? gridIntegration.GIT_LAYOUT : key === gridCore.STATE_KEY ? state : null,
    setShared: (key, value) => { counters.setShared++; if (key === gridCore.STATE_KEY) state = value; },
    notify: () => {}, run: () => { counters.run++; }, openOverlay: () => {},
    spaces: () => [{ id: a.space, name: "A", tabs: [{ id: a.tab, name: "1" }] }, { id: b.space, name: "B", tabs: [{ id: b.tab, name: "1" }] }],
    panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab }, { terminal: b.address, pane: b.pane, tab: b.tab }],
    machines: () => [], focused: () => null, settings: () => ({ font_size: 14 }), appWindow: () => ({ platform: "macos", active: true }),
    exec: () => { counters.exec++; return Promise.resolve({ code: 0, stdout: '{"ok":true}' }); },
  };
  const Grid = loadMod("../features/terminal-grid/mods/terminal-grid/main.js", bindings);
  const copy = (props) => {
    const view = Object.assign(new Grid(), { role: props.role, gone: {}, dragFocus: { focus() {} } });
    const record = { props };
    current = record; view.render({}); current = null;
    view.record = record;
    view.refresh = () => { current = record; view.render({}); current = null; };
    handlers.push(record);
    return view;
  };
  const later = [];
  const cx = { notify() {}, stop_propagation() {}, timer: { after: (_ms, fn) => later.push(fn) } };
  cx.flush = () => { for (const fn of later.splice(0)) fn(cx); };
  return { copy, handlers, cx, counters, state: () => state, a, b };
}

test("a header dragged onto another cell's terminal area swaps them; hovering writes nothing", () => {
  const h = dragHarness();
  const head0 = h.copy({ role: "header", cell: 0 }), empty1 = h.copy({ role: "empty", cell: 1 });
  const head2 = h.copy({ role: "header", cell: 2 }), empty3 = h.copy({ role: "empty", cell: 3 });
  const box = { 0: [0, 0, 100, 26], 1: [101, 0, 100, 200], 2: [0, 201, 100, 26], 3: [101, 201, 100, 200] };
  const move = (x, y, pressed = "left") => {
    for (const [i, rec] of h.handlers.entries()) {
      const [bx, by, bw, bh] = box[[0, 1, 2, 3][i]];
      rec.on_window_mouse_move({ position: { x, y }, local_position: { x: x - bx, y: y - by }, bounds: { x: bx, y: by, width: bw, height: bh }, pressed_button: pressed }, h.cx);
    }
  };
  const up = (x, y) => { for (const rec of h.handlers) rec.on_window_mouse_up({ position: { x, y }, button: "left" }, h.cx); h.cx.flush(); };
  // The title strip's mouse_down is the one that starts a drag.
  head0.record.startDrag({ position: { x: 20, y: 10 }, button: "left" });
  const before = { ...h.counters };
  move(25, 40); move(40, 300); move(150, 100); move(50, 350);   // over terminals and an empty cell
  assert.deepEqual(h.counters, before, "hover: no shared state, IPC or command");
  up(50, 350);                                                  // released over cell 2's terminal
  assert.equal(h.state().cells[0].address, h.b.address);
  assert.equal(h.state().cells[2].address, h.a.address);
  // Next: onto an empty cell's body moves; released outside the grid cancels.
  head2.refresh();
  h.handlers[2].startDrag({ position: { x: 20, y: 210 }, button: "left" });
  move(30, 260); move(150, 300); up(150, 300);
  assert.equal(h.state().cells[3].address, h.a.address);
  assert.equal(h.state().cells[2], null);
  const snapshot = JSON.stringify(h.state());
  head0.refresh();
  h.handlers[0].startDrag({ position: { x: 20, y: 10 }, button: "left" });
  move(30, 60); move(900, 900); up(900, 900);
  assert.equal(JSON.stringify(h.state()), snapshot, "outside the grid: nothing changes");
  void empty1; void empty3;
});

// ---- i18n ------------------------------------------------------------------------------------
const { CATALOGS, translate, resolveLanguage, createI18n, format: i18nFormat, LANGUAGE_KEY } = i18nModule;
const placeholders = (value) => new Set([...(typeof value === "string" ? [value] : Object.values(value))
  .flatMap((text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))]);
const sourceOf = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const MOD_SOURCES = ["../features/terminal-grid/mods/terminal-grid/main.js", "../features/koboolean-usage/mods/usage-bar/main.js",
  "../features/machine-login/mods/machine-login/main.js", "../features/machine-login/mods/machine-login/login.js", "../install.mjs"];

test("i18n: Korean has exactly the English keys with the same placeholders", () => {
  const en = Object.keys(CATALOGS.en).sort(), ko = Object.keys(CATALOGS.ko).sort();
  assert.deepEqual(ko, en, "same keys");
  for (const key of en) {
    assert.deepEqual([...placeholders(CATALOGS.ko[key])].sort(), [...placeholders(CATALOGS.en[key])].sort(), key);
    for (const value of [CATALOGS.en[key], CATALOGS.ko[key]]) {
      for (const text of typeof value === "string" ? [value] : Object.values(value)) assert.ok(text.trim(), `${key} is empty`);
    }
  }
  assert.ok(en.length > 150, `catalog size ${en.length}`);
});

test("i18n: every key the code uses exists, and feature code has no hard-coded Korean", () => {
  const used = new Set();
  for (const rel of MOD_SOURCES) {
    const source = sourceOf(rel);
    for (const m of source.matchAll(/\b(?:tx|t|fail|translate\([^,]+,)\(?\s*"((?:common|settings|time|grid|usage|installer|machineLogin)\.[\w.]+)"/g)) used.add(m[1]);
    for (const m of source.matchAll(/"((?:grid|usage|installer|common|settings|machineLogin)\.[\w.]+)"/g)) used.add(m[1]);
    const code = source.split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.equal(/[가-힣]/.test(code.replace(/"[^"\n]*한국어[^"\n]*"/g, "")), false, `${rel} has Korean text outside the catalog`);
  }
  // Keys built at run time.
  for (const status of ["toolkit", "none", "user", "unsupported", "missing", "invalid"]) used.add(`installer.claude.${status}`);
  for (const id of ["claude", "codex", "gemini"]) used.add(`usage.detail.${id}`);
  for (const r of ["claude.link", "claude.waiting", "claude.unsupported", "gemini.unsupported"]) used.add(`usage.reason.${r}`);
  for (const code of ["gitToolsArea", "gitToolsId", "gitToolsChanged"]) used.add(`installer.error.${code}`);
  for (const state of ["required", "running", "unknown"]) used.add(`machineLogin.status.${state}`);
  const missing = [...used].filter((key) => !Object.hasOwn(CATALOGS.en, key) && !/\.(json|js|mjs)$/.test(key));
  assert.deepEqual(missing, []);
});

test("i18n: English fallback, unknown values and placeholders", () => {
  assert.equal(resolveLanguage("ko"), "ko");
  for (const bad of ["fr", "", null, undefined, 3, "KO"]) assert.equal(resolveLanguage(bad), "en");
  assert.equal(translate("fr", "grid.title"), "Terminal Grid");
  assert.equal(translate("ko", "grid.title"), "터미널 그리드");
  assert.equal(translate("ko", "no.such.key"), "", "a missing key never shows its name");
  assert.equal(translate("en", "grid.cell.select", { cell: 3 }), "Select terminal for cell 3");
  assert.equal(translate("ko", "grid.cell.select", { cell: 3 }), "셀 3에 표시할 터미널");
  assert.equal(translate("en", "grid.size.cells", { count: 1 }), "1 cell");
  assert.equal(translate("en", "grid.size.cells", { count: 5 }), "5 cells");
  assert.equal(translate("ko", "grid.size.cells", { count: 5 }), "5셀");
});

test("i18n: one stored language, legacy key honoured only when set, no needless writes", () => {
  const store = new Map();
  const writes = [];
  const i18n = createI18n({ read: () => store.get(LANGUAGE_KEY), write: (v) => { writes.push(v); store.set(LANGUAGE_KEY, v); },
    legacy: () => store.get("terminal-grid.lang") });
  assert.equal(i18n.language(), "en", "nothing stored: English");
  store.set("terminal-grid.lang", "ko");
  assert.equal(i18n.language(), "ko", "an explicit earlier Grid choice is kept");
  store.set(LANGUAGE_KEY, "bogus");
  assert.equal(i18n.language(), "ko");
  i18n.setLanguage("en");
  assert.equal(i18n.language(), "en");
  i18n.setLanguage("en");
  assert.deepEqual(writes, ["en"], "choosing the current language writes nothing");
  i18n.setLanguage("xx");
  assert.equal(i18n.language(), "en");
});

test("i18n: dates, times, durations, relative times and percentages", () => {
  const at = new Date(2026, 11, 3, 21, 21, 5).getTime();
  assert.equal(i18nFormat.time("en", at), "9:21 PM");
  assert.equal(i18nFormat.time("ko", at), "21:21");
  assert.equal(i18nFormat.time("en", at, { seconds: true }), "9:21:05 PM");
  assert.equal(i18nFormat.time("en", new Date(2026, 0, 1, 0, 5).getTime()), "12:05 AM");
  assert.equal(i18nFormat.dateTime("en", at), "Dec 3, 9:21 PM");
  assert.equal(i18nFormat.dateTime("ko", at), "12월 3일 21:21");
  assert.equal(i18nFormat.duration("en", 135), "2h 15m");
  assert.equal(i18nFormat.duration("ko", 135), "2시간 15분");
  assert.equal(i18nFormat.duration("en", 3 * 1440 + 125), "3d 2h");
  assert.equal(i18nFormat.duration("ko", 9), "9분");
  assert.equal(i18nFormat.window("en", 300), "5h");
  assert.equal(i18nFormat.window("ko", 10080), "7일");
  assert.equal(i18nFormat.window("en", 15), "15m");
  assert.equal(i18nFormat.relative("en", at - 3 * 60_000, at), "3 minutes ago");
  assert.equal(i18nFormat.relative("en", at - 60_000, at), "1 minute ago");
  assert.equal(i18nFormat.relative("ko", at - 3 * 60_000, at), "3분 전");
  assert.equal(i18nFormat.relative("en", at, at), "just now");
  assert.equal(i18nFormat.relative("ko", at - 26 * 3_600_000, at), "1일 전");
  assert.equal(i18nFormat.percent("en", 93.4), "93%");
});

/** Renders a Mod copy and returns every string it put on screen (children, tooltips, labels). */
function renderTexts(file, role, sharedState, extra = {}) {
  const texts = [];
  const clicks = {};
  let lastId = null;
  const element = new Proxy({}, { get: (_t, name) => (...args) => {
    if (["child", "tooltip", "accessibility_label"].includes(name) && typeof args[0] === "string") texts.push(args[0]);
    if (name === "when") return args[0] ? args[1](element) : element;
    if (name === "on_click") clicks[lastId] = args.at(-1);
    return element;
  } });
  const make = (id) => { lastId = id; return element; };
  const a = ref(1);
  const state = assign(setPreset(normalize(), "2x2"), 0, a);
  const writes = [];
  const bindings = {
    ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
    View: class {}, Button: { new: make }, div: () => element, svg: () => element, image: () => element, h_flex: () => element, v_flex: () => element,
    Input: { new: () => element }, InputState: { new: () => ({ on() {}, focus() {}, value: () => "" }) },
    props: () => ({ role, cell: 0, integrated: true, ...extra }), theme: () => ({}), checking: () => true,
    shared: (key) => key === gridCore.STATE_KEY ? state : key === "layout" ? gridIntegration.GIT_LAYOUT : sharedState.get(key),
    setShared: (key, value) => { writes.push(key); sharedState.set(key, value); },
    layout: () => setIntegratedMode(installGrid(original), state, true), spaces: () => [{ id: a.space, name: "S", tabs: [{ id: a.tab, name: "1" }] }],
    panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab }], machines: () => [], focused: () => null,
    settings: () => ({ font_size: 14 }), appWindow: () => ({ platform: "macos", active: true, visible: true }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, appHome: () => "/h",
    exec: () => Promise.resolve({ code: 0, stdout: "{}" }), run() {}, notify() {}, openOverlay() {}, closeOverlay() {},
  };
  const View = loadMod(file, bindings);
  const view = new View();
  view.role = role; view.gone = {}; view.search = { value: () => "" };
  const cx = { notify() {}, stop_propagation() {}, timer: { after() {}, every() {} }, spawn() {}, focus_handle: () => ({}) };
  view.init?.({}, cx);
  view.role = role;
  view.render(cx);
  return { texts, clicks, writes, cx };
}

test("i18n: both Mods follow the one Toolkit language and never show a key or undefined", () => {
  const GRID = "../features/terminal-grid/mods/terminal-grid/main.js", USAGE = "../features/koboolean-usage/mods/usage-bar/main.js";
  for (const [language, gridWord, usageWord] of [[undefined, "Terminal", "Usage"], ["en", "Terminal", "Usage"], ["ko", "일반 터미널", "사용량"]]) {
    const store = new Map(language ? [[LANGUAGE_KEY, language]] : []);
    const grid = [...renderTexts(GRID, "bar", store).texts, ...renderTexts(GRID, "picker", store).texts, ...renderTexts(GRID, "empty", store).texts, ...renderTexts(GRID, "presets", store).texts];
    store.set("koboolean-usage.view", { collapsed: true });
    const usage = [...renderTexts(USAGE, "bar", store).texts, ...renderTexts(USAGE, "details", store).texts];
    assert.ok(grid.includes(gridWord), `${language}: grid shows ${gridWord}`);
    assert.ok(usage.includes(usageWord), `${language}: usage shows ${usageWord}`);
    for (const text of [...grid, ...usage]) {
      assert.equal(/undefined|^(grid|usage|installer|common|settings|time)\.[\w.]+$/.test(text), false, `${language}: "${text}"`);
    }
    assert.ok(grid.includes("English") && grid.includes("한국어"), "language names in their own language");
  }
});

test("i18n: choosing a language writes only the language key, in either Mod", () => {
  for (const [file, role, button] of [["../features/terminal-grid/mods/terminal-grid/main.js", "presets", "tg-lang-ko"], ["../features/koboolean-usage/mods/usage-bar/main.js", "details", "kb-usage-lang-ko"]]) {
    const store = new Map([["terminal-grid.state", "kept"], ["koboolean-usage.view", { collapsed: true, hidden: ["gemini"] }]]);
    const { clicks, writes, cx } = renderTexts(file, role, store);
    writes.length = 0;
    clicks[button](null, cx);
    assert.deepEqual(writes, [LANGUAGE_KEY]);
    assert.equal(store.get(LANGUAGE_KEY), "ko");
    assert.deepEqual(store.get("koboolean-usage.view"), { collapsed: true, hidden: ["gemini"] });
  }
});

test("installer: --lang picks the message language; the default is English", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-lang-"));
  fs.mkdirSync(path.join(home, "layouts"));
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../install.mjs", import.meta.url)), ...args, "--home", home, "--no-app"], { encoding: "utf8" });
  try {
    assert.match(run("status").stdout, /^home: /m);
    assert.match(run("status", "--lang", "ko").stdout, /^설정 폴더: /m);
    assert.match(run("status", "--lang", "en").stdout, /^home: /m);
    const bad = run("status", "--lang", "fr");
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /Unknown language fr\. Languages: en, ko/);
    assert.match(run("frobnicate", "--lang", "ko").stderr, /알 수 없는 명령 frobnicate/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

test("installer: the single i18n source is installed into every Toolkit Mod and removed with it", (t) => {
  const { kit, exists, home } = fixture(t, { usage: false });
  fs.cpSync(new URL("../shared/", import.meta.url), path.join(kit.source, "shared"), { recursive: true });
  kit.install(["git-tools"]);
  for (const file of ["i18n/index.js", "i18n/locales/en.js", "i18n/locales/ko.js"]) {
    assert.ok(exists(`mods/terminal-grid/${file}`), file);
    assert.equal(fs.readFileSync(path.join(home, "mods/terminal-grid", file), "utf8"), sourceOf(`../shared/${file}`));
  }
  const keys = JSON.parse(fs.readFileSync(path.join(home, "keys.json"), "utf8"));
  kit.install(["git-tools"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, "keys.json"), "utf8")), keys, "repeat install is idempotent");
  kit.uninstall(["git-tools", "terminal-grid"]);
  assert.equal(exists("mods/terminal-grid/i18n/index.js"), false);
});

function fixture(t, { usage = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-kit-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const write = (name, value) => {
    const file = path.join(home, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));
  };
  const read = (name) => JSON.parse(fs.readFileSync(path.join(home, name), "utf8"));
  const exists = (name) => fs.existsSync(path.join(home, name));
  const source = path.join(home, "fixture-source");
  fs.cpSync(new URL("../features/terminal-grid/", import.meta.url), path.join(source, "features", "terminal-grid"), { recursive: true });
  if (usage) {
    const prefix = "fixture-source/features/koboolean-usage/mods/usage-bar";
    write(`${prefix}/main.js`, "// synthetic installer fixture\n");
    write(`${prefix}/collect.py`, "# synthetic installer fixture\n");
    write(`${prefix}/mod.json`, {});
    write(`${prefix}/tokens.svg`, "<svg/>");
  }
  const kit = new Toolkit({ home, source, app: false, platform: "darwin", log: () => {} });
  write(gitFile, original);
  return { home, write, read, exists, kit };
}

test("all presets keep a unique terminal view and saved layouts retain excluded shells", () => {
  let state = normalize();
  for (let i = 0; i < 9; i++) state = assign(state, i, ref(i));
  for (const [rows, columns] of [[1, 1], [1, 3], [2, 4], [3, 5], [4, 4], [5, 2], [10, 10]]) {
    const preset = `${rows}x${columns}`;
    state = setPreset(state, preset);
    const grid = gridChildren(state);
    assert.equal(grid.length, rows);
    assert.ok(grid.every((row) => row.children.length === columns));
    assert.equal(state.cells.filter(Boolean).length, 9);
  }
  state = assign(state, 0, ref(1));
  assert.equal(state.cells[1].address, "t0");
  assert.equal(state.cells.filter((cell) => cell?.address === "t1").length, 1);
  state = closeCell(state, 1);
  assert.equal(state.cells[1], null);
  assert.equal(reconcile(state, [{ ...ref(1), pane: "replacement" }]).cells[0], null);
});

test("dynamic dimensions retain hidden slots and manual font preferences", () => {
  let state = setPreset(normalize(), "4x5");
  state = assign(state, 18, ref(18));
  state.fonts["4x5"] = 11;
  const small = setPreset(state, "1x1");
  assert.equal(findNode({ children: gridChildren(small) }, "tg-term-18"), null);
  assert.equal(setPreset(small, "4x5").cells[18].address, "t18");
  assert.equal(gridFont(state, 14, { width: 950, height: 800 }), 11);
  assert.equal(gridFont(small, 14, { width: 950, height: 800 }), 14);
  assert.equal(gridFont(setPreset(small, "10x10"), 14, { width: 950, height: 800 }), 7);
});

test("the terminal stack round trips without altering unrelated layout nodes", () => {
  const installed = installGrid(original);
  assert.deepEqual(removeGrid(installed), original);
  const next = applyIntegratedGrid(installed, assign(normalize(), 0, ref(1)));
  assert.deepEqual(findNode(next, "main"), findNode(original, "main"));
  assert.deepEqual(findNode(next, "panel"), findNode(original, "panel"));
  assert.equal(findNode(next, "tg-term-0").content.terminal, "t1");
  assert.ok(findNode(next, "tg-grid-toolbar"));
  const state = assign(normalize(), 0, ref(1));
  const gridMode = setIntegratedMode(next, state, true);
  assert.equal(gridActive(gridMode), true);
  assert.equal(findNode(gridMode, "tg-term-0").content.terminal, "t1");
  const normalMode = setIntegratedMode(gridMode, state, false);
  assert.equal(gridActive(normalMode), false);
  assert.equal(findNode(normalMode, "tg-term-0"), null);
  assert.equal(findNode(setIntegratedMode(normalMode, state, true), "tg-term-0").content.terminal, "t1");
});

/** Every node with window_drag that has a window_drag node inside it: each would take a double-click. */
function nestedWindowDrag(tree) {
  const hits = [];
  const walk = (node, dragging) => {
    if (!node || typeof node !== "object") return;
    if (node.window_drag && dragging) hits.push(`${dragging} > ${node.id}`);
    for (const child of node.children ?? []) walk(child, node.window_drag ? node.id : dragging);
  };
  walk(tree, null);
  return hits;
}

test("the tab stack never nests window_drag, so a title-bar double-click maximizes once", (t) => {
  const withDrag = structuredClone(original);
  findNode(withDrag, "tabs").window_drag = true;
  const installed = installGrid(withDrag);
  assert.deepEqual(nestedWindowDrag(installed), []);
  assert.equal(findNode(installed, "tabs").window_drag, true, "the tab bar itself still drags the window");
  assert.equal(findNode(installed, "tg-grid-toolbar").window_drag, true, "and so does the Grid toolbar");
  const state = assign(normalize(), 0, ref(1));
  for (const active of [true, false]) assert.deepEqual(nestedWindowDrag(setIntegratedMode(installed, state, active)), []);
  // A layout written by the earlier version is fixed by the next install, once.
  const old = structuredClone(installed);
  findNode(old, "tg-tab-mode").window_drag = true;
  assert.deepEqual(nestedWindowDrag(old), ["tg-tab-mode > tabs", "tg-tab-mode > tg-grid-toolbar"]);
  const { kit, write, read } = fixture(t);
  write(gitFile, old);
  write(`${project}/manifest.json`, { version: "0.3.0", features: { "git-tools": { keys: [] } }, backups: [] });
  kit.install(["git-tools"]);
  assert.deepEqual(nestedWindowDrag(read(gitFile)), []);
  const fixed = read(gitFile);
  kit.install(["git-tools"]);
  assert.deepEqual(read(gitFile), fixed, "idempotent");
  assert.deepEqual(removeGrid(fixed), withDrag, "removing the Grid gives the original layout back");
});

test("full installation and repeat installation preserve user keys, status, and later edits on uninstall", (t) => {
  const { kit, write, read, exists } = fixture(t);
  write("keys.json", { global: { "cmd-alt-g": "app.help", "cmd-w": "tab.close" } });
  kit.install(["usage-bar", "git-tools"]);
  assert.equal(read("keys.json").global["cmd-alt-g"], "app.help");
  assert.equal(read("keys.json")["layout:git-tools"]["cmd-w"], "terminal-grid.safe-tab-close");
  assert.equal(findNode(read(gitFile), "tg-toolkit-usage").content.mod, "usage-bar");
  assert.equal(exists("layouts/terminal-grid.json"), false);
  const layout = read(gitFile);
  const keys = read("keys.json");
  const backups = kit.manifest().backups;
  kit.install(["usage-bar", "git-tools"]);
  assert.deepEqual(read(gitFile), layout);
  assert.deepEqual(read("keys.json"), keys);
  assert.deepEqual(kit.manifest().backups, backups);
  findNode(layout, "panel").hidden = false;
  write(gitFile, layout);
  kit.uninstall(["terminal-grid", "git-tools", "usage-bar"]);
  assert.equal(findNode(read(gitFile), "panel").hidden, false);
  assert.equal(findNode(read(gitFile), "tg-toolkit-usage"), null);
  assert.equal(exists("mods/usage-bar/main.js"), false);
  assert.deepEqual(read("keys.json"), { global: { "cmd-alt-g": "app.help", "cmd-w": "tab.close" } });
});

test("installer: claude-statusline with other features keeps every option value", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-args "));
  fs.mkdirSync(path.join(home, "layouts"));
  try {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL("../install.mjs", import.meta.url)), "install", "terminal-grid", "claude-statusline", "--home", home, "--no-app", "--lang", "ko"],
      { encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(home, "no-claude") } });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.existsSync(path.join(home, "mods/terminal-grid/main.js")), "installed into --home, not into a folder named --lang");
    assert.match(r.stdout, /설치 완료/);
    assert.match(r.stdout, /Claude Code 미설치로 연동을 건너뜁니다/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});

/** Every file under `home` (the fixture's source excepted) with its content. */
const snapshot = (home) => {
  const files = {};
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (full === path.join(home, "fixture-source")) continue;
      if (entry.isDirectory()) { files[`${path.relative(home, full)}/`] = ""; walk(full); }
      else files[path.relative(home, full)] = fs.readFileSync(full, "utf8");
    }
  };
  walk(home);
  return files;
};

test("installer: git-tools without its layout fails before writing anything; other features still install", (t) => {
  const { kit, home, exists } = fixture(t);
  fs.cpSync(new URL("../shared/", import.meta.url), path.join(kit.source, "shared"), { recursive: true });
  fs.rmSync(path.join(home, gitFile));
  fs.mkdirSync(path.join(home, "mods", "terminal-grid", "i18n"), { recursive: true });
  fs.writeFileSync(path.join(home, "mods", "terminal-grid", "i18n", "mine.txt"), "the person's own file");
  fs.writeFileSync(path.join(home, "keys.json"), '{"global":{"ctrl-w":"tab.close"}}');
  const before = snapshot(home);
  // What `install all` asks for first (the Usage Bar follows in a second run).
  assert.throws(() => kit.install(["terminal-grid", "git-tools", "machine-login"]), /Install the git-tools layout first/);
  assert.deepEqual(snapshot(home), before, "no i18n copy, Mod file, manifest or backup left behind");
  kit.install(["usage-bar"]);
  assert.ok(exists("mods/usage-bar/i18n/locales/en.js"), "a feature that doesn't need git-tools isn't blocked");
});

test("installer: a failure part way restores overwritten files and removes only what this run created", (t) => {
  const { kit, home, write, exists } = fixture(t);
  fs.cpSync(new URL("../shared/", import.meta.url), path.join(kit.source, "shared"), { recursive: true });
  // A git-tools layout the integration can't use: it fails after the Mod files were copied.
  write(gitFile, { id: "root", type: "row", children: [] });
  write("mods/terminal-grid/i18n/locales/en.js", "// an i18n file that was here before\n");
  write("mods/terminal-grid/notes.md", "the person's own file");
  const before = snapshot(home);
  assert.throws(() => kit.install(["terminal-grid", "git-tools", "machine-login"]), /active-tab block/);
  const after = snapshot(home);
  // A backup is the only addition: it holds the state before the run.
  for (const name of Object.keys(after)) if (!name.startsWith("herdr-koboolean-toolkit")) assert.equal(after[name], before[name], name);
  for (const name of Object.keys(before)) assert.ok(name in after, `kept: ${name}`);
  assert.equal(exists("mods/machine-login"), false, "a folder this run made is gone");
  assert.equal(exists("herdr-koboolean-toolkit/manifest.json"), false, "no manifest for an install that didn't happen");
});

test("installer: status tells a missing git-tools layout, a layout without the Grid and the integration apart", (t) => {
  const { kit, home } = fixture(t);
  const lines = [];
  kit.log = (line) => lines.push(line);
  const gitLine = () => { lines.length = 0; kit.status(); return lines.find(line => line.startsWith("git-tools ")); };
  assert.match(gitLine(), /not installed \(git-tools layout present, Grid not integrated\)/);
  kit.install(["terminal-grid", "git-tools"]);
  assert.match(gitLine(), /installed 0\.\d+\.\d+/);
  fs.rmSync(path.join(home, gitFile));
  assert.match(gitLine(), /not installed \(no layouts\/git-tools\.json/, "a terminal-grid Mod folder alone is not git-tools");
});

test("installer and Usage Bar name the installer command of this platform, never a hard-coded ./install.sh", async () => {
  const windows = installerCommand("C:\\Users\\a b\\kit", "win32");
  // The hint the installer itself prints after `install usage-bar`, with this platform's command.
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-hint "));
  fs.mkdirSync(path.join(home, "layouts"));
  fs.mkdirSync(path.join(home, "claude"));
  try {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL("../install.mjs", import.meta.url)), "install", "usage-bar", "--home", home, "--no-app"],
      { encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(home, "claude") } });
    assert.equal(r.status, 0, r.stderr);
    const repo = path.dirname(fileURLToPath(new URL("../install.mjs", import.meta.url)));
    assert.ok(r.stdout.includes(`: ${installerCommand(repo, process.platform)} install claude-statusline (`), r.stdout);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
  for (const language of ["en", "ko"]) {
    const hint = i18nModule.translate(language, "installer.install.claudeHint", { command: `${windows} install claude-statusline` });
    assert.ok(hint.includes("& 'C:\\Users\\a b\\kit\\install.ps1' install claude-statusline"), hint);
    for (const key of ["usage.reason.claude.link", "usage.reason.runtime", "usage.reason.error", "installer.install.claudeHint"]) {
      assert.doesNotMatch(i18nModule.CATALOGS[language][key], /install\.(sh|ps1)/, `${language} ${key}: the command comes from installerCommand`);
    }
  }
  const usage = usageHarness({ installer: windows });
  usage.plan = [() => Promise.resolve({ code: 0, stdout: '{"status":"link"}' })];
  const bar = usage.copy();
  await bar.tick();
  await Promise.all(bar.tasks);
  const shown = usage.shown(usage.copy({ role: "details" })).join("\n");
  assert.ok(shown.includes(`Run ${windows} install claude-statusline in a terminal`), "the reason names the PowerShell command");
  assert.doesNotMatch(shown, /\.\/install\.sh/);
});

test("installer: the Grid's direction keys follow every pane.go binding, whatever the platform's keymap (D14)", (t) => {
  const { kit, write, read } = fixture(t);
  // Herdr 0.1.20 on Windows: pane.go on alt-arrows and alt-h/j/k/l, alt-up/down pick agents. Grid cells aren't
  // panes, so without these the Grid had no direction keys there (only ctrl-alt-arrows were looked at).
  const global = { "alt-left": "pane.go:left", "alt-right": "pane.go:right", "alt-h": "pane.go:left", "alt-j": "pane.go:down",
    "alt-k": "pane.go:up", "alt-l": "pane.go:right", "alt-up": "agent.prev", "alt-down": "agent.next" };
  write("keys.json", { global, terminal: { "alt-l": "send:x" } });
  kit.install(["terminal-grid", "git-tools"]);
  const keys = read("keys.json");
  assert.deepEqual(keys.global, global, "global keys stay");
  assert.deepEqual(keys["layout:git-tools"], {
    "cmd-alt-g": "terminal-grid.toggle",
    "alt-left": "terminal-grid.direction-left-pane", "alt-right": "terminal-grid.direction-right-pane",
    "alt-h": "terminal-grid.direction-left-pane", "alt-j": "terminal-grid.direction-down-pane", "alt-k": "terminal-grid.direction-up-pane",
  }, "every pane.go key, not agent keys, and not one the terminal section takes (alt-l)");
  kit.uninstall(["git-tools"]);
  assert.equal(read("keys.json")["layout:git-tools"], undefined, "and they go again with the integration");
});

test("installer: a shortcut left alone is reported, and restore without a name goes back to the oldest backup", (t) => {
  const { kit, write, read } = fixture(t);
  const logs = [];
  kit.log = (line) => logs.push(line);
  write("keys.json", { global: { "cmd-alt-left": "pane.go:left" }, "layout:git-tools": { "cmd-alt-left": "app.help" } });
  write("settings.json", { zoom: 1 });
  kit.install(["git-tools"]);
  assert.ok(logs.some((line) => /cmd-alt-left .*app\.help/.test(line)), logs.join("\n"));
  write("settings.json", { zoom: 2 });
  kit.backup = Toolkit.prototype.backup;
  kit.backedUp = null;
  kit.transaction(() => kit.backup());
  write("settings.json", { zoom: 3 });
  kit.restore();
  assert.deepEqual(read("settings.json"), { zoom: 1 }, "the state before the toolkit first changed anything");
});

test("legacy shortcut ownership migrates and is restored when only integration is deleted", (t) => {
  const { kit, write, read, exists } = fixture(t);
  const toggle = { section: "global", key: "cmd-alt-g", action: "layout.switch:terminal-grid" };
  write("layouts/terminal-grid.json", { id: "tg-root" });
  write("herdr-toolkit/manifest.json", { features: { "terminal-grid": { keys: [toggle] } }, backups: [] });
  write("keys.json", { global: { [toggle.key]: toggle.action } });
  kit.install(["git-tools"]);
  assert.equal(read("keys.json").global[toggle.key], undefined);
  assert.equal(read("keys.json")["layout:git-tools"][toggle.key], "terminal-grid.toggle");
  assert.ok(exists(`${project}/manifest.json`));
  assert.ok(exists("herdr-toolkit/manifest.json"));
  kit.uninstall(["git-tools"]);
  assert.equal(read("keys.json").global[toggle.key], toggle.action);
});

test("a failed integration rolls back copied mods while retaining the backup", (t) => {
  const { kit, write, read, exists } = fixture(t);
  const incompatible = { id: "root", type: "column", children: [] };
  write(gitFile, incompatible);
  assert.throws(() => kit.install(["usage-bar", "git-tools"]), /active-tab block/);
  assert.deepEqual(read(gitFile), incompatible);
  assert.equal(exists("mods/usage-bar/main.js"), false);
  assert.equal(exists("mods/terminal-grid/main.js"), false);
  assert.equal(exists(`${project}/manifest.json`), false);
  assert.equal(kit.manifest().backups.length, 1);
});

test("explicit restore rolls back existing user settings from a selected snapshot", (t) => {
  const { kit, write, read } = fixture(t);
  write("settings.json", { zoom: 1 });
  write("keys.json", { global: { "cmd-r": "app.help" } });
  kit.install(["git-tools"]);
  const backup = kit.manifest().backups[0];
  write("settings.json", { zoom: 1.5 });
  kit.restore(backup);
  assert.deepEqual(read("settings.json"), { zoom: 1 });
  assert.deepEqual(read(gitFile), original);
});

test("a pre-existing installed Usage Bar is restored on feature removal", (t) => {
  const { kit, home, write, read, exists } = fixture(t);
  const layout = structuredClone(original);
  findNode(layout, "status-row").children.push({ id: "user-usage", type: "block", content: { mod: "usage-bar" } });
  write(gitFile, layout);
  write("mods/usage-bar/main.js", "// original\n");
  write("mods/usage-bar/collect.py", "# original\n");
  write("mods/usage-bar/mod.json", {});
  write("mods/usage-bar/tokens.svg", "<svg/>");
  kit.install(["usage-bar"]);
  kit.uninstall(["usage-bar"]);
  assert.equal(fs.readFileSync(path.join(home, "mods/usage-bar/main.js"), "utf8"), "// original\n");
  assert.deepEqual(read(gitFile), layout);
});

test("an explicit request for an omitted Usage Bar leaves the existing installation alone", (t) => {
  const { kit, write, read, exists, home } = fixture(t, { usage: false });
  const mod = "mods/usage-bar/main.js";
  write(mod, "// local-only installer fixture\n");
  assert.throws(() => kit.install(["usage-bar"]), /isn't part of this distribution/);
  assert.equal(fs.readFileSync(path.join(home, mod), "utf8"), "// local-only installer fixture\n");
  assert.equal(exists(`${project}/manifest.json`), false);
  assert.deepEqual(read(gitFile), original);
});

test("status distinguishes a blocked socket from a missing socket", (t) => {
  const { kit } = fixture(t);
  kit.herdr = ([command]) => command === "--version"
    ? { code: 0, out: "herdr-app 0.1.18" }
    : { code: 1, err: "Operation not permitted (os error 1)" };
  assert.deepEqual(kit.appState(), { version: "0.1.18", running: null, layout: null });
  kit.herdr = ([command]) => command === "--version"
    ? { code: 0, out: "herdr-app 0.1.18" }
    : { code: 1, err: "No such file or directory (os error 2)" };
  assert.equal(kit.appState().running, false);
});

test("a backup preserves the installed Mod files and legacy manifest separately", (t) => {
  const { kit, write, read, exists, home } = fixture(t);
  write("herdr-toolkit/manifest.json", { features: {}, backups: [] });
  write("mods/usage-bar/main.js", "// previous mod");
  const snapshot = path.relative(home, kit.transaction(() => kit.backup()));
  assert.ok(exists(`${snapshot}/installed-mods/usage-bar/main.js`));
  assert.deepEqual(read(`${snapshot}/herdr-toolkit/manifest.json`), { features: {}, backups: [] });
  assert.deepEqual(read(`${snapshot}/layouts/git-tools.json`), original);
});

test("remove and restore holes without renumbering cells or dropping unrelated ratios", async () => {
  const { removeEmpty, restoreCell, visibleRows, swap } = await import("../features/terminal-grid/mods/terminal-grid/core.js");
  let state = setPreset(normalize(), "2x3");
  state = assign(assign(state, 0, ref(0)), 4, ref(4));
  state.ratios["2x3"] = { "row-0": { weight: 2 }, "row-1": { weight: 1 }, "cell-4": { weight: 3 } };
  state.fonts["2x3"] = 13;
  assert.equal(removeEmpty(state, 0), state);
  state = removeEmpty(state, 5);
  assert.deepEqual(visibleRows(state), [[0, 1, 2], [3, 4]]);
  assert.deepEqual(gridChildren(state).map(row => row.children.length), [3, 2]);
  assert.deepEqual(swap(state, 4, 5), state);
  state = swap(state, 0, 4);
  assert.equal(state.cells[0].address, "t4");
  assert.equal(state.cells[4].address, "t0");
  assert.equal(state.fonts["2x3"], 13);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(state))), state);
  assert.deepEqual(visibleRows(restoreCell(state)), [[0, 1, 2], [3, 4, 5]]);
  for (const cell of [0, 1, 2, 3]) state = removeEmpty(closeCell(state, cell), cell);
  assert.deepEqual(visibleRows(state), [[4]]);
  state = closeCell(state, 4);
  assert.equal(removeEmpty(state, 4), state);
  assert.deepEqual(state.ratios["2x3"]["cell-4"], { weight: 3 });
});

test("usage windows retain their actual duration and reject malformed metrics", async () => {
  const { codexWindows, claudeWindows } = await import("../features/koboolean-usage/mods/usage-bar/protocol.mjs");
  assert.deepEqual(codexWindows({ rateLimits: { limitId: "codex", primary: {
    usedPercent: 14, windowDurationMins: 15, resetsAt: 1700000000,
  }, secondary: { usedPercent: null, windowDurationMins: 10080 } } }),
  [{ usedPercent: 14, minutes: 15, resetsAt: 1700000000 }]);
  assert.deepEqual(codexWindows({ rateLimits: { limitId: "other" } }), []);
  assert.deepEqual(claudeWindows({ rate_limits: { five_hour: { used_percentage: 0 },
    seven_day: { used_percentage: "21" } } }), [{ usedPercent: 0, minutes: 300, resetsAt: null }]);
});

test("new Usage Bar keeps legacy helper files local and preserves the Windows integration shortcut", t => {
  const { kit, write, read, exists, home } = fixture(t, { usage: false });
  kit.platform = "win32";
  fs.cpSync(new URL("../features/koboolean-usage/", import.meta.url),
    path.join(kit.source, "features", "koboolean-usage"), { recursive: true });
  const layout = read(gitFile);
  findNode(layout, "status-row").children.push({ id: "user-usage", type: "block", content: { mod: "usage-bar" } });
  write(gitFile, layout);
  write("mods/usage-bar/main.js", "// old entry");
  write("mods/usage-bar/mod.json", { title: "old mod" });
  write("mods/usage-bar/collect.py", "# old helper");
  kit.install(["usage-bar", "git-tools"]);
  assert.equal(read("keys.json")["layout:git-tools"]["ctrl-shift-g"], "terminal-grid.toggle");
  assert.equal(exists("mods/usage-bar/collect.mjs"), true);
  assert.equal(exists("mods/usage-bar/gpui-kit.d.ts"), false);
  assert.equal(fs.readFileSync(path.join(home, "mods/usage-bar/collect.py"), "utf8"), "# old helper");
  kit.uninstall(["usage-bar"]);
  assert.equal(exists("mods/usage-bar/collect.mjs"), false);
  assert.equal(read("mods/usage-bar/mod.json").title, "old mod");
  assert.equal(findNode(read(gitFile), "user-usage").content.mod, "usage-bar");
});

test("restore: repeated runs, deleted backups and named backups", (t) => {
  const { kit, write, read, home } = fixture(t);
  write("settings.json", { zoom: 1 });
  kit.install(["git-tools"]);                                   // backup 1: before the first change
  kit.install(["git-tools"]);                                   // nothing to change: no new backup
  assert.equal(kit.manifest().backups.length, 1);
  write("settings.json", { zoom: 2 });
  kit.backedUp = null;
  kit.transaction(() => kit.backup());                          // backup 2 (zoom 2)
  const [first, second] = kit.manifest().backups;
  write("settings.json", { zoom: 3 });
  for (let i = 0; i < 2; i++) {
    kit.backedUp = null;
    kit.restore();                                              // each restore backs up first, the oldest stays the oldest
    assert.deepEqual(read("settings.json"), { zoom: 1 });
    assert.deepEqual(read(gitFile), original);
  }
  kit.backedUp = null;
  kit.restore(path.basename(second));
  assert.deepEqual(read("settings.json"), { zoom: 2 });
  assert.throws(() => kit.restore("no-such-backup"), /no-such-backup/);
  // A deleted folder is skipped instead of failing half way; the oldest one left is used.
  fs.rmSync(path.join(home, first), { recursive: true });
  kit.backedUp = null;
  assert.throws(() => kit.restore(path.basename(first)), new RegExp(path.basename(second)), "a deleted backup is not offered");
  kit.backedUp = null;
  kit.restore();
  assert.deepEqual(read("settings.json"), { zoom: 2 });
});

test("--dock adds a Usage Bar row once, is recorded, and uninstall takes it out again", (t) => {
  const { kit, write, read } = fixture(t);
  const column = { id: "mine", type: "column", children: [{ id: "a", type: "block", content: { tab: "active" } }] };
  const row = { id: "other", type: "row", gap: 4, children: [{ id: "b", type: "block", content: { tab: "active" } }] };
  write("layouts/mine.json", column);
  write("layouts/other.json", row);
  kit.install(["usage-bar"], { dock: "mine" });
  kit.install(["usage-bar"], { dock: "other" });
  kit.install(["usage-bar"], { dock: "mine" });                 // already there: no second row, no second record
  assert.equal(read("layouts/mine.json").children.filter((c) => c.content?.mod === "usage-bar").length, 1);
  assert.deepEqual(read("layouts/other.json").children.map((c) => c.id), ["other-body", "usage-bar"]);
  assert.deepEqual(kit.manifest().features["usage-bar"].docked, ["mine", "other"]);
  assert.throws(() => kit.install(["usage-bar"], { dock: "main" }), /main/);
  assert.throws(() => kit.install(["usage-bar"], { dock: "absent" }), /absent/);
  assert.throws(() => kit.install(["usage-bar"], { dock: "../x" }));
  kit.uninstall(["usage-bar"]);
  assert.deepEqual(read("layouts/mine.json"), column);
  assert.deepEqual(read("layouts/other.json"), row);
  assert.deepEqual(read(gitFile), original);
  assert.equal(undockUsage(row), null);
  assert.deepEqual(undockUsage(dockUsage({ type: "block", content: { tab: "active" } })), { type: "block", content: { tab: "active" } });
  assert.equal(parseArgs(["install", "usage-bar", "--dock", "mine"]).dock, "mine");
  assert.throws(() => parseArgs(["install", "--usage-original", "/x"]), /--usage-original/);
});

test("collector output: only status, windows and at; a CLI that isn't installed is \"missing\"", async (t) => {
  const { onWindowsPath } = await import("../features/koboolean-usage/mods/usage-bar/protocol.mjs");
  // Windows file names are case-insensitive: the stub compares them that way too.
  const files = new Set(["c:\\program files\\nodejs\\codex.cmd", "c:\\tools\\claude.exe"]);
  const found = { has: (file) => files.has(file.toLowerCase()) };
  const env = { Path: '"C:\\Program Files\\nodejs\\";C:\\tools', PATHEXT: ".EXE;.CMD" };
  assert.equal(onWindowsPath("codex", env, (file) => found.has(file)), true);
  assert.equal(onWindowsPath("claude", env, (file) => found.has(file)), true);
  assert.equal(onWindowsPath("gemini", env, (file) => found.has(file)), false);
  assert.equal(onWindowsPath("claude", { PATH: "C:\\tools" }, (file) => found.has(file)), true, "default PATHEXT, PATH spelled PATH");
  assert.equal(onWindowsPath("claude", {}, () => true), false);

  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-nopath-"));
  t.after(() => fs.rmSync(empty, { recursive: true, force: true }));
  const collect = fileURLToPath(new URL("../features/koboolean-usage/mods/usage-bar/collect.mjs", import.meta.url));
  const run = (service, extra = {}) => spawnSync(process.execPath, [collect, service],
    { encoding: "utf8", env: { ...process.env, PATH: empty, CLAUDE_CONFIG_DIR: path.join(empty, "c"), ...extra } });
  for (const service of ["claude", "codex", "gemini"]) {
    const r = run(service);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), { status: "missing" }, service);
  }
  assert.equal(run("unknown").status, 2);
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  c.run(["claude-statusline"], payload(12, 34));
  const read = c.run(["claude"]);
  const ok = JSON.parse(read.stdout);
  assert.deepEqual(Object.keys(ok).sort(), ["at", "status", "windows"]);
  assert.deepEqual(Object.keys(ok.windows[0]).sort(), ["minutes", "resetsAt", "usedPercent"]);
  // `claude auth status` really ran (through cmd.exe on Windows) without Node's DEP0190 warning
  // for shell:true with an argument list.
  assert.doesNotMatch(read.stderr, /DEP0190/);
});

// ---- Machine Login ---------------------------------------------------------------------------------

const ML = loginModule;
const sidebarTree = () => ({ id: "root", type: "row", children: [
  { id: "sidebar", type: "column", children: [
    { id: "brand", type: "block", content: { mod: "workspace-chrome" } },
    { id: "sidebar-lists", type: "column", children: [
      { id: "spaces", type: "block", size: { weight: 1 }, content: { mod: "spaces" } },
      { id: "agents", type: "block", size: { weight: 1 }, content: { mod: "agents" } }] }] },
  { id: "work", type: "column", children: [] }] });

test("machine login: names are checked, argv keeps the name out of the script", () => {
  const argv = ML.loginArgv("m3-max", "failed", "macos");
  assert.deepEqual(argv, ["/bin/sh", "-c", ML.SCRIPT, ML.MARKER, "m3-max", "failed"]);
  assert.equal(ML.SCRIPT.includes("m3-max"), false);
  assert.deepEqual(ML.loginArgv("m3.max_1", "x", "linux").slice(3, 5), [ML.MARKER, "m3.max_1"]);
  assert.deepEqual(ML.loginArgv("box", "x", "windows"), ["hc", "machine", "login", "box"]);
  for (const bad of ["", "M3", "-x", "a b", "a;rm -rf ~", "$(id)", "`id`", "a\nb", "../x", "a/b", "x".repeat(33), null, 3]) {
    assert.equal(ML.loginArgv(bad, "x", "macos"), null, String(bad));
  }
  assert.equal(ML.loginMachine({ argv: argv, state: "live" }), "m3-max");
  assert.equal(ML.loginMachine({ argv: argv, state: "finished" }), null);
  assert.equal(ML.loginMachine({ argv: ["hc", "machine", "login", "box"] }), "box");
  assert.equal(ML.loginMachine({ argv: ["zsh"] }), null);
  // As Herdr really starts it (tab.new runs it in the person's shell, seen on Herdr 0.1.20):
  const shell = ["/bin/zsh", "-lic", '"$@"; exec "$0" -li', "/bin/zsh"];
  assert.equal(ML.loginMachine({ argv: [...shell, ...argv], state: "live", foreground: { argv } }), "m3-max", "the wrapper in front");
  assert.equal(ML.loginMachine({ argv: [...shell, ...argv], state: "live", foreground: { argv: ["hc", "machine", "login", "m3-max"] } }), "m3-max", "hc asking for the password");
  assert.equal(ML.loginMachine({ argv: [...shell, ...argv], state: "live", foreground: { argv: ["/bin/zsh", "-li"] } }), null, "done: only the shell is left");
  assert.equal(ML.loginMachine({ argv: [...shell, "hc", "machine", "login", "box"], foreground: { argv: ["hc", "machine", "login", "box"] } }), "box");
  assert.equal(ML.loginMachine({ argv: ["/bin/sh", "-c", "other", ML.MARKER, "x"] }), null, "only the Toolkit's own script");
});

test("machine login: Windows logins are found in Herdr's PowerShell form of the argv, only while hc runs", () => {
  // As Herdr 0.1.20 on Windows reports a tab.new terminal (`hc get`): the argv is one -Command string,
  // the foreground is the program itself while it runs, then the PowerShell that stays (-NoExit).
  const ps = ["powershell.exe", "-NoExit", "-Command", "& 'hc' 'machine' 'login' 'koboolean-m1'"];
  const hc = ["C:\\Users\\a\\AppData\\Local\\Programs\\herdr-core\\hc.exe", "machine", "login", "koboolean-m1"];
  assert.deepEqual(ML.loginArgv("koboolean-m1", "x", "windows"), ["hc", "machine", "login", "koboolean-m1"], "the argv itself is unchanged");
  assert.equal(ML.loginMachine({ argv: ps, state: "live", foreground: { argv: hc } }), "koboolean-m1", "hc in front: logging in");
  assert.equal(ML.loginMachine({ argv: ps, state: "live", foreground: { argv: ps } }), null, "hc ended: only PowerShell is left");
  assert.equal(ML.loginMachine({ argv: ps, state: "finished" }), null);
  assert.equal(ML.loginMachine({ argv: ["powershell.exe", "-NoExit", "-Command", "& 'ping' '-n' '15' '127.0.0.1'"], state: "live" }), null);
  assert.equal(ML.loginMachine({ argv: ["powershell.exe", "-NoExit", "-Command", "& 'hc' 'machine' 'login' 'Bad Name'"], state: "live" }), null,
    "a name hc would not give is not a login");
  assert.deepEqual(ML.loginRows([], [{ address: "t9", argv: ps, state: "live", foreground: { argv: hc } }]),
    [{ name: "koboolean-m1", state: "running", terminal: "t9" }], "so the row says Logging in and Login opens that terminal");
});

test("machine login: rows for needs_login and running logins only; a failed check is unknown, never judged", () => {
  assert.deepEqual(ML.parseMachines('{"machines":[{"name":"b","state":"connected"},{"name":"t","state":"needs_login","temporary":true},{"name":"a","state":"needs_login"}]}'),
    [{ name: "b", state: "connected" }, { name: "a", state: "needs_login" }]);
  assert.equal(ML.parseMachines("not json"), null);
  assert.equal(ML.parseMachines('{"other":1}'), null);
  const machines = [{ name: "zeta", state: "needs_login" }, { name: "ok", state: "connected" },
    { name: "away", state: "unreachable" }, { name: "alpha", state: "needs_login" }];
  const live = { address: "t4", argv: ML.loginArgv("zeta", "x", "macos"), state: "live" };
  assert.deepEqual(ML.loginRows(machines, [live]), [
    { name: "alpha", state: "required" }, { name: "zeta", state: "running", terminal: "t4" }]);
  assert.deepEqual(ML.loginRows(machines, [], true).map((row) => row.state), ["unknown", "unknown"]);
  assert.deepEqual(ML.loginRows(null, []), []);
  assert.deepEqual(ML.loginRows([{ name: "renamed", state: "needs_login" }], []).map((row) => row.name), ["renamed"], "names come from the latest list");
  assert.equal(ML.blockHeight(0), 0);
  assert.equal(ML.blockHeight(2), 2 * ML.ROW_HEIGHT + 8);
});

test("machine login: the block goes under Spaces once and comes out again", () => {
  const tree = sidebarTree();
  const added = ML.addBlock(tree);
  assert.deepEqual(findNode(added, "sidebar-lists").children.map((n) => n.id), ["spaces", ML.BLOCK_ID, "agents"]);
  assert.deepEqual(findNode(added, ML.BLOCK_ID).size, { px: 0 });
  assert.equal(ML.addBlock(added), null, "never twice");
  assert.deepEqual(ML.removeBlock(added), tree);
  assert.equal(ML.removeBlock(tree), null);
  assert.equal(ML.addBlock(original), null, "Spaces in a row: nothing to put it under");
});

test("machine login: the wrapper keeps hc's exit code, waits on failure and survives Ctrl+C", { skip: process.platform === "win32" }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-ml-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const log = path.join(dir, "args");
  // A fake hc: each call appends its arguments as one line; `kill` ends at once.
  fs.writeFileSync(path.join(dir, "hc"), `#!/bin/sh\necho "$*" >> "${log}"\n[ "$1" = kill ] && exit 0\n[ -n "$HC_SLEEP" ] && sleep "$HC_SLEEP"\nexit "\${HC_CODE:-0}"\n`, { mode: 0o755 });
  const calls = () => { const text = fs.existsSync(log) ? fs.readFileSync(log, "utf8") : ""; fs.rmSync(log, { force: true }); return text.trim().split("\n").filter(Boolean); };
  const env = (extra) => ({ ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH}`, HC_TERMINAL_ID: "t9", ...extra });
  const argv = (name) => ML.loginArgv(name, "Login failed", "macos");
  const run = (name, extra, input = "") => spawnSync(argv(name)[0], argv(name).slice(1), { env: env(extra), input, encoding: "utf8" });
  let r = run("m3-max", { HC_CODE: "0" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "", "success: nothing to read");
  assert.deepEqual(calls(), ["machine login m3-max", "kill t9"], "then it ends its own terminal (Herdr's shell would stay)");
  r = run("m3-max", { HC_CODE: "3" }, "\n");
  assert.equal(r.status, 3, "hc's own code");
  assert.match(r.stdout, /Login failed \(3\)/);
  assert.deepEqual(calls(), ["machine login m3-max", "kill t9"], "closed only after Enter");
  r = run("m3-max", { HC_CODE: "0", HC_TERMINAL_ID: "" });
  assert.equal(r.status, 0);
  assert.deepEqual(calls(), ["machine login m3-max"], "outside Herdr: nothing to end");
  // The script itself never evaluates its arguments, whatever they hold.
  const odd = spawnSync("/bin/sh", ["-c", ML.SCRIPT, ML.MARKER, "x; touch pwned $(id)", "m"], { env: env({ HC_CODE: "0" }), cwd: dir, encoding: "utf8" });
  assert.equal(odd.status, 0);
  assert.equal(fs.existsSync(path.join(dir, "pwned")), false);
  assert.deepEqual(calls(), ["machine login x; touch pwned $(id)", "kill t9"]);
  // Ctrl+C reaches the whole foreground group: hc ends, the message stays until Enter.
  const { spawn } = await import("node:child_process");
  const child = spawn(argv("m3-max")[0], argv("m3-max").slice(1), { env: env({ HC_SLEEP: "5" }), detached: true, stdio: ["pipe", "pipe", "inherit"] });
  let out = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  await new Promise((resolve) => setTimeout(resolve, 300));
  process.kill(-child.pid, "SIGINT");
  for (let i = 0; i < 50 && !out.includes("Login failed"); i++) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.match(out, /Login failed \(130\)/);
  assert.equal(child.exitCode, null, "still waiting for Enter");
  child.stdin.end("\n");
  const code = await new Promise((resolve) => child.on("exit", (c) => resolve(c)));
  assert.equal(code, 130);
});

function loginHarness({ machines = [{ name: "m3-max", state: "needs_login" }], tree = ML.addBlock(sidebarTree()) } = {}) {
  const clock = { now: 5_000_000 };
  const h = { machines, tree, clock, runs: [], hc: 0, plan: [], tasks: [], texts: [], platform: "macos",
    spaces: [{ id: "m3-max/sp1", machine: "m3-max" }, { id: "sp0", machine: null }], terms: [] };
  // A started login shows up as a local terminal.
  h.onRun = (name, args) => {
    if (name === "tab.new" || name === "space.new") h.terms.push({ address: h.address ?? `t${h.terms.length + 1}`, argv: args.argv, state: "live" });
  };
  const element = new Proxy({}, { get: (_t, name) => (...args) => {
    if (name === "child" && typeof args[0] === "string") h.texts.push(args[0]);
    return element;
  } });
  const bindings = { ...ML, Date: { now: () => clock.now }, JSON, Map, Set, Object, Array, String, Number, Boolean, Promise, Error, Math,
    View: class {}, Button: { new: () => element }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
    checking: () => false, theme: () => ({}), shared: () => null, setShared() {},
    hc: () => {
      h.hc++;
      const next = h.plan.shift();
      if (next === "hang") return new Promise(() => {});
      if (next?.defer) return new Promise((resolve) => { next.answer = (machines) => resolve(machines === null
        ? { code: 1, stdout: "", stderr: "no core" } : { code: 0, stdout: JSON.stringify({ machines }) }); });
      if (next === "fail") return Promise.resolve({ code: 1, stdout: "", stderr: "no core" });
      return Promise.resolve({ code: 0, stdout: JSON.stringify({ machines: h.machines }) });
    },
    // Plain copies: the Mod's objects come from another realm.
    layout: () => h.tree, run: (name, args) => { h.runs.push([name, args && JSON.parse(JSON.stringify(args))]); h.onRun(name, args); },
    spaces: () => h.spaces, terminals: () => h.terms, appWindow: () => ({ platform: h.platform, visible: true }) };
  const View = loadMod("../features/machine-login/mods/machine-login/main.js", bindings);
  const cx = { notify() {}, stop_propagation() {},
    sleep: async (ms) => { clock.now += ms; await h.onSleep?.(); },
    timer: { after: (_ms, fn) => fn(cx), every: (_ms, fn) => { h.tick = () => fn(cx); } },
    spawn: (fn) => { const task = fn(cx); h.tasks.push(task); return task; } };
  h.cx = cx;
  h.view = () => { const view = new View(); view.init({}, cx); return view; };
  h.settle = async () => { while (h.tasks.length) await h.tasks.shift(); };
  h.render = (view) => { h.texts = []; view.render(cx); return h.texts; };
  h.row = (view, name = "m3-max") => ML.loginRows(view.machines, h.terms, view.failed).find((row) => row.name === name);
  h.named = (name) => h.runs.filter(([n]) => n === name);
  return h;
}

test("machine login Mod: shows only machines that need a login, sizes its block, hides with none", async () => {
  const h = loginHarness({ machines: [{ name: "m3-max", state: "needs_login" }, { name: "ok", state: "connected" }, { name: "away", state: "unreachable" }] });
  const view = h.view();
  await h.settle();
  const texts = h.render(view);
  assert.ok(texts.includes("m3-max") && texts.includes("Login required") && texts.includes("Login"));
  assert.equal(texts.includes("ok") || texts.includes("away"), false);
  assert.deepEqual(h.named("layout.resize").at(-1)[1], { id: ML.BLOCK_ID, px: ML.blockHeight(1) });
  h.render(view);
  assert.equal(h.named("layout.resize").length, 1, "resized once, not on every render");
  h.machines = [{ name: "m3-max", state: "connected" }];
  view.check(h.cx); await h.settle();
  assert.deepEqual(h.render(view), []);
  assert.deepEqual(h.named("layout.resize").at(-1)[1], { id: ML.BLOCK_ID, px: 0 });
  // Not in this layout (another layout shows it): no resize command.
  const other = loginHarness({ tree: sidebarTree() });
  const elsewhere = other.view(); await other.settle(); other.render(elsewhere);
  assert.equal(other.named("layout.resize").length, 0);
});

test("machine login Mod: Korean texts follow the Toolkit language", async () => {
  const h = loginHarness();
  const view = h.view(); await h.settle();
  const shared = new Map([[LANGUAGE_KEY, "ko"]]);
  const ko = loginHarness();
  ko.view = undefined;
  // Reload with the language set.
  const element = new Proxy({}, { get: (_t, name) => (...args) => { if (name === "child" && typeof args[0] === "string") ko.texts.push(args[0]); return element; } });
  const View = loadMod("../features/machine-login/mods/machine-login/main.js", { ...ML, Date, JSON, Map, Set, Object, Array, String, Number, Boolean, Promise, Error, Math,
    View: class {}, Button: { new: () => element }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
    checking: () => true, theme: () => ({}), shared: (key) => shared.get(key), setShared() {}, hc: () => Promise.resolve({ code: 1 }),
    layout: () => null, run() {}, spaces: () => [], terminals: () => [], appWindow: () => ({ platform: "macos" }) });
  const korean = new View(); korean.init({}, ko.cx);
  korean.machines = [{ name: "m3-max", state: "needs_login" }];
  ko.texts = []; korean.render(ko.cx);
  assert.ok(ko.texts.includes("로그인 필요") && ko.texts.includes("로그인") && ko.texts.includes("m3-max"), ko.texts.join("|"));
  assert.ok(h.render(view).includes("Login required"));
});

test("machine login Mod: Login runs hc on this computer even from a remote space, then focuses it", async () => {
  const h = loginHarness();
  const view = h.view(); await h.settle();
  view.login(h.row(view), h.cx); await h.settle();
  const [[, args]] = h.named("tab.new");
  assert.equal(args.space, "sp0", "the local space, not the remote one");
  assert.deepEqual(args.argv, ML.loginArgv("m3-max", "Login didn't finish. Press Enter to close this terminal.", "macos"));
  assert.equal(args.name, "Login · m3-max");
  assert.deepEqual(h.named("pane.focus").at(-1)[1], { terminal: "t1" });
  assert.ok(h.render(view).includes("Logging in…"));
  assert.ok(h.render(view).includes("Open"));
  // Open again: the same terminal, no second one.
  view.login(h.row(view), h.cx); await h.settle();
  assert.equal(h.named("tab.new").length, 1);
  assert.equal(h.named("pane.focus").length, 2);
  // Windows: hc directly.
  const w = loginHarness(); w.platform = "windows";
  const wv = w.view(); await w.settle();
  wv.login(w.row(wv), w.cx); await w.settle();
  assert.deepEqual(w.named("tab.new")[0][1].argv, ["hc", "machine", "login", "m3-max"]);
});

test("machine login Mod: no local space starts one; a remote result or no terminal stops safely", async () => {
  const h = loginHarness();
  h.spaces = [{ id: "m3-max/sp1", machine: "m3-max" }];
  const view = h.view(); await h.settle();
  view.login(h.row(view), h.cx); await h.settle();
  assert.equal(h.named("tab.new").length, 0);
  assert.deepEqual(h.named("space.new")[0][1].machine, "");
  // The terminal turned out to be another machine's: killed, never left running there.
  const remote = loginHarness(); remote.address = "m3-max/t9";
  const rv = remote.view(); await remote.settle();
  rv.login(remote.row(rv), remote.cx); await remote.settle();
  assert.deepEqual(remote.named("terminal.kill")[0][1], { terminal: "m3-max/t9" });
  assert.equal(remote.named("pane.focus").length, 0);
  assert.ok(remote.render(rv).includes("Didn't start"));
  // Nothing showed up: an error, the claim is gone, and a new click may try again.
  const none = loginHarness(); none.onRun = () => {};
  const nv = none.view(); await none.settle();
  nv.login(none.row(nv), none.cx); await none.settle();
  assert.ok(none.render(nv).includes("Didn't start"));
  nv.login(none.row(nv), none.cx); await none.settle();
  assert.equal(none.named("tab.new").length, 2);
});

test("machine login Mod: repeated and concurrent clicks start one login; close() releases a claim", async () => {
  const h = loginHarness();
  let release;
  h.onRun = (name, args) => {               // the terminal appears only later
    if (name === "tab.new") release = () => h.terms.push({ address: "t1", argv: args.argv, state: "live" });
  };
  h.onSleep = async () => { if (h.clock.now > 5_000_000 + 500) release?.(); };
  const a = h.view(), b = h.view(); await h.settle();
  const row = h.row(a);
  a.login(row, h.cx); a.login(row, h.cx); b.login(row, h.cx);
  await h.settle();
  assert.equal(h.named("tab.new").length, 1, "one terminal for one machine");
  // Another machine logs in on its own.
  h.machines = [{ name: "m3-max", state: "needs_login" }, { name: "box", state: "needs_login" }];
  a.check(h.cx); await h.settle();
  h.onRun = (name, args) => { if (name === "tab.new") h.terms.push({ address: "t2", argv: args.argv, state: "live" }); };
  b.login(h.row(a, "box"), h.cx); await h.settle();
  assert.equal(h.named("tab.new").length, 2);
  // A copy that closes mid-start (its task never settles) doesn't block the machine for good.
  const c = loginHarness(); c.onRun = () => {}; c.onSleep = () => new Promise(() => {});
  const stuck = c.view(); await c.settle();
  stuck.login(c.row(stuck), c.cx);
  const fresh = c.view();                   // another copy, same machine row
  fresh.login(c.row(stuck), c.cx);
  assert.equal(c.named("tab.new").length, 1, "claimed while the first is starting");
  await stuck.close();
  fresh.login(c.row(stuck), c.cx);
  assert.equal(c.named("tab.new").length, 2, "released by close()");
});

test("machine login Mod: in Grid mode it leaves the Grid first and waits for it", async () => {
  const tree = ML.addBlock(sidebarTree());
  tree.children[1].children.push({ id: "tg-git-terminal-mode", type: "stack", active: "tg-grid", children: [] });
  const h = loginHarness({ tree });
  h.onRun = (name, args) => {
    if (name === "terminal-grid.leave") h.leaveAt = h.clock.now + 300;
    if (name === "tab.new") {
      assert.equal(findNode(h.tree, "tg-git-terminal-mode").active, "main", "the tab opens after the Grid is gone");
      h.terms.push({ address: "t1", argv: args.argv, state: "live" });
    }
  };
  h.onSleep = () => { if (h.leaveAt && h.clock.now >= h.leaveAt) findNode(h.tree, "tg-git-terminal-mode").active = "main"; };
  const view = h.view(); await h.settle();
  view.login(h.row(view), h.cx); await h.settle();
  assert.deepEqual(h.runs.map(([n]) => n).filter((n) => n !== "layout.resize"), ["terminal-grid.leave", "tab.new", "pane.focus"]);
  // The Grid never leaves: no tab, an error instead.
  const stuck = loginHarness({ tree: structuredClone(tree) });
  findNode(stuck.tree, "tg-git-terminal-mode").active = "tg-grid";
  const sv = stuck.view(); await stuck.settle();
  sv.login(stuck.row(sv), stuck.cx); await stuck.settle();
  assert.equal(stuck.named("tab.new").length, 0);
  assert.ok(stuck.render(sv).includes("Grid didn't close"));
});

test("machine login Mod: checks every 15 s, every 3 s while logging in, one hc at a time; failures are unknown", async () => {
  const h = loginHarness();
  const view = h.view(); await h.settle();
  assert.equal(h.hc, 1);
  h.clock.now += 3_000; h.tick(); await h.settle();
  assert.equal(h.hc, 1, "idle: not before 15 s");
  h.clock.now += 12_000; h.tick(); await h.settle();
  assert.equal(h.hc, 2, "expiry while idle is caught by the 15 s check");
  view.login(h.row(view), h.cx); await h.settle();
  h.render(view);
  h.clock.now += 3_000; h.tick(); await h.settle();
  assert.equal(h.hc, 3, "fast while a login runs");
  // A check that never answers doesn't stack more, and stops blocking after 30 s.
  h.plan.push("hang");
  h.clock.now += 3_000; h.tick();
  h.clock.now += 3_000; h.tick();
  assert.equal(h.hc, 4);
  h.tasks.length = 0;                       // the hung check never settles: don't wait for it
  h.clock.now += 30_000; h.tick(); await h.settle();
  assert.equal(h.hc, 5);
  // The login terminal closes: checked at once. hc can't answer: unknown, not "connected".
  h.terms = [];
  h.plan.push("fail");
  h.render(view); await h.settle();
  assert.equal(h.hc, 6);
  assert.ok(h.render(view).includes("Status unknown"));
  // The fast window ends after two minutes without a login.
  h.plan.length = 0;
  h.clock.now += 200_000; h.tick(); await h.settle();
  const before = h.hc;
  h.clock.now += 3_000; h.tick(); await h.settle();
  assert.equal(h.hc, before, "back to 15 s");
});

test("machine-login installs with all, adds its block once, survives update, and uninstalls cleanly", (t) => {
  const { kit, write, read, exists } = fixture(t);
  fs.cpSync(new URL("../features/machine-login/", import.meta.url), path.join(kit.source, "features", "machine-login"), { recursive: true });
  const layout = read(gitFile);
  layout.children[0] = { id: "sidebar", type: "column", children: [{ id: "sidebar-lists", type: "column", children: [
    { id: "spaces", type: "block", content: { mod: "spaces" } }, { id: "agents", type: "block", content: { mod: "agents" } }] }] };
  write(gitFile, layout);
  write("keys.json", { global: { "cmd-k": "app.help" } });
  // An existing install of the other features first (the update path), then machine-login with update all.
  kit.install(["usage-bar", "terminal-grid", "git-tools"]);
  const before = { keys: read("keys.json"), backups: kit.manifest().backups.length };
  kit.install(["usage-bar", "terminal-grid", "git-tools", "machine-login"]);
  const blocks = () => JSON.stringify(read(gitFile)).split(`"${ML.BLOCK_ID}"`).length - 1;
  assert.equal(blocks(), 1);
  assert.ok(exists("mods/machine-login/main.js") && exists("mods/machine-login/login.js") && exists("mods/machine-login/mod.json"));
  assert.deepEqual(read("keys.json"), before.keys);
  assert.ok(kit.manifest().features["usage-bar"] && kit.manifest().features["terminal-grid"] && kit.manifest().features["git-tools"]);
  const backups = kit.manifest().backups.length;
  kit.backedUp = null;
  kit.install(["usage-bar", "terminal-grid", "git-tools", "machine-login"]);
  assert.equal(blocks(), 1, "a repeat update adds nothing");
  assert.equal(kit.manifest().backups.length, backups, "and makes no backup");
  assert.ok(backups > before.backups);
  kit.backedUp = null;
  kit.uninstall(["machine-login"]);
  assert.equal(blocks(), 0);
  assert.equal(exists("mods/machine-login/main.js"), false);
  assert.ok(findNode(read(gitFile), "tg-git-terminal-mode"), "the Grid integration stays");
  assert.ok(exists("mods/terminal-grid/main.js") && exists("mods/usage-bar/main.js"));
  // herdr-git's git-tools without the Toolkit's integration is not touched (S4).
  const plain = fixture(t);
  fs.cpSync(new URL("../features/machine-login/", import.meta.url), path.join(plain.kit.source, "features", "machine-login"), { recursive: true });
  plain.kit.install(["machine-login"]);
  assert.deepEqual(plain.read(gitFile), original);
});

test("machine login Mod: a late answer never overrides a newer check; unanswered checks are capped", async () => {
  const h = loginHarness();
  const view = h.view(); await h.settle();
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const tick = (ms) => { h.clock.now += ms; h.tick(); };
  const names = () => h.render(view).filter((text) => ["m3-max", "box"].includes(text));
  // A hangs past 30 s: B starts; B answers first, then A's older answer arrives.
  const a = { defer: true }, b = { defer: true };
  h.plan.push(a, b);
  tick(15_000);
  assert.equal(h.hc, 2);
  tick(15_000);
  assert.equal(h.hc, 2, "A still due: no second hc");
  tick(15_000);
  assert.equal(h.hc, 3, "A unanswered for 30 s: B starts");
  assert.ok(h.render(view).includes("Status unknown"), "A never answered: unknown, not judged");
  b.answer([{ name: "box", state: "needs_login" }]); await flush();
  assert.deepEqual(names(), ["box"]);
  a.answer([{ name: "m3-max", state: "needs_login" }]); await flush();
  assert.deepEqual(names(), ["box"], "A's older answer is ignored");
  // B in flight when A answers: A neither applies nor ends B's wait.
  const c = { defer: true }, d = { defer: true };
  h.plan.push(c, d);
  tick(15_000);                                  // C
  tick(30_000);                                  // C stale: D
  assert.equal(h.hc, 5);
  c.answer(null); await flush();
  assert.equal(view.waiting, true, "D still being waited for");
  tick(3_000);
  assert.equal(h.hc, 5, "no third check while D is due");
  // An older failure is ignored too: D's success stands.
  d.answer([{ name: "m3-max", state: "needs_login" }]); await flush();
  assert.deepEqual(names(), ["m3-max"]);
  assert.equal(h.render(view).includes("Status unknown"), false);
  // Checks that never answer: at most two at once, then none until one answers.
  const e = { defer: true }, f = { defer: true };
  h.plan.push(e, f);
  tick(15_000); tick(30_000);
  assert.equal(h.hc, 7);
  tick(30_000); tick(30_000); tick(30_000);
  assert.equal(h.hc, 7, "capped at two unanswered checks");
  assert.ok(h.render(view).includes("Status unknown"));
  e.answer(null); await flush();
  tick(3_000); await flush();
  assert.equal(h.hc, 8, "a slot freed: checking again");
  assert.deepEqual(names(), ["m3-max"], "recovered with a normal answer");
  // A closed copy's late answer reaches only that copy: a new copy starts fresh.
  const g = { defer: true };
  h.plan.push(g);
  tick(15_000);
  await view.close();
  const fresh = h.view();
  g.answer([{ name: "box", state: "needs_login" }]); await flush();
  await flush();
  assert.deepEqual(h.render(fresh).filter((text) => ["m3-max", "box"].includes(text)), ["m3-max"]);
});

// ---- Claude Code usage from other computers (D8) -------------------------------------------------

const DIR = ".config/herdr-app/mods/usage-bar";
async function claudeAcross({ account = "acct-a" } = {}) {
  const usage = usageHarness();
  const minute = 60_000;
  usage.local = { at: usage.clock.now - minute, five: 40, week: 60 };
  usage.reply.claude = () => usage.local === null ? { status: "waiting", ...(account && { account }) }
    : { status: "ok", at: usage.local.at, ...(account && { account }),
      windows: [{ usedPercent: usage.local.five, minutes: 300, resetsAt: null }, { usedPercent: usage.local.week, minutes: 10080, resetsAt: null }] };
  usage.reply.codex = usage.reply.gemini = () => ({ status: "unsupported" });
  usage.machines = [{ name: null, layout: "ready" }, { name: "m3-max", layout: "ready" }];
  usage.remote = (machine, { at, five, week = 70, who = account, dir = DIR }) => {
    usage.files[machine] = {
      [`${dir}/.claude-account.json`]: JSON.stringify({ account: who }),
      [`${dir}/.claude-quota.json`]: JSON.stringify({ at, windows: [{ usedPercent: five, minutes: 300, resetsAt: null }, { usedPercent: week, minutes: 10080, resetsAt: null }] }),
    };
  };
  usage.bar = usage.copy();
  // One automatic round a minute later: the collector and the remote reads, all settled.
  usage.round = async () => { usage.clock.now += minute; await usage.bar.tick(); await settled(); await settled(); };
  usage.claude = () => usage.shown(usage.bar).filter((text) => /^\d+%\*?$/.test(text)).slice(0, 2);
  usage.tip = () => { usage.shown(usage.bar); return usage.tips.find((tip) => tip?.startsWith("Claude Code")) ?? ""; };
  // The account comes with the first local answer; remote reads start from the next round.
  await usage.round();
  return usage;
}

test("Claude usage: the newest cache of the same account wins, from this computer or a connected one", async () => {
  const u = await claudeAcross();
  await u.round();
  assert.deepEqual(u.claude(), ["40%", "60%"], "this computer only");
  assert.doesNotMatch(u.tip(), / from /);
  u.remote("m3-max", { at: u.clock.now - 1_000, five: 55 });          // Claude Code runs over there
  await u.round();
  assert.deepEqual(u.claude(), ["55%", "70%"], "the newer remote cache, whole");
  assert.match(u.tip(), /Received .* from m3-max/);
  u.remote("m3-max", { at: u.clock.now, five: 75 });
  await u.round();
  assert.deepEqual(u.claude(), ["75%", "70%"], "follows it without a reload");
  u.remote("m3-max", { at: u.clock.now, five: 3, week: 1 });           // the window reset: lower is newer
  await u.round();
  assert.deepEqual(u.claude(), ["3%", "1%"], "newest, never the highest");
  u.local = { at: u.clock.now + 30_000 - 60_000, five: 12, week: 2 };   // this computer is newer again
  await u.round();
  assert.deepEqual(u.claude(), ["12%", "2%"]);
  assert.doesNotMatch(u.tip(), / from /);
});

test("Claude usage: other accounts, bad files, unreachable or disconnected machines are never used", async () => {
  const u = await claudeAcross();
  u.machines.push({ name: "other", layout: "ready" }, { name: "away", layout: "unavailable" }, { name: "broken", layout: "ready" },
    { name: "future", layout: "ready" }, { name: "gone", layout: "ready" }, { name: "win", layout: "ready" });
  u.remote("other", { at: u.clock.now + 50_000, five: 99, who: "acct-b" });
  u.remote("away", { at: u.clock.now + 50_000, five: 98 });
  u.files.broken = { [`${DIR}/.claude-account.json`]: JSON.stringify({ account: "acct-a" }), [`${DIR}/.claude-quota.json`]: "{ not json" };
  u.remote("future", { at: u.clock.now + 3_600_000, five: 97 });       // a clock far ahead
  u.files.gone = { [`${DIR}/.claude-account.json`]: new Error("machine unreachable") };
  await u.round();
  assert.deepEqual(u.claude(), ["40%", "60%"], "only this computer's own");
  assert.equal(u.reads.some((r) => r.startsWith("away:")), false, "a machine that isn't connected is not read");
  // A Windows machine keeps the Toolkit under AppData\Roaming: found there.
  u.remote("win", { at: u.clock.now + 30_000, five: 44, dir: "AppData/Roaming/herdr-app/mods/usage-bar" });
  await u.round();
  assert.deepEqual(u.claude(), ["44%", "70%"]);
  assert.match(u.tip(), /from win/);
  // Without an account from this computer's own `claude auth status`, nothing remote is read at all.
  const blind = await claudeAcross({ account: null });
  blind.remote("m3-max", { at: blind.clock.now + 30_000, five: 90 });
  await blind.round(); await blind.round();
  assert.equal(blind.reads.length, 0);
  assert.deepEqual(blind.claude(), ["40%", "60%"]);
});

test("Claude usage: one read per machine, late answers never win, a hung machine never blocks the bar", async () => {
  const u = await claudeAcross();
  let first;
  u.files["m3-max"] = { [`${DIR}/.claude-account.json`]: () => new Promise((resolve) => { first = resolve; }) };
  const reads = () => u.reads.filter((r) => r.startsWith("m3-max:")).length;
  await u.round();                                                      // read 1 hangs
  u.local = { at: u.clock.now, five: 41, week: 60 };
  await u.round();
  assert.equal(reads(), 1, "still waiting (60 s): no second read");
  assert.deepEqual(u.claude(), ["41%", "60%"], "this computer keeps updating meanwhile");
  u.remote("m3-max", { at: u.clock.now + 60_000, five: 80 });
  await u.round();                                                      // read 1 is 120 s old: read 2
  assert.equal(reads(), 3, "a second read (its two files)");
  assert.deepEqual(u.claude(), ["80%", "70%"], "the newer read decides");
  u.files["m3-max"][`${DIR}/.claude-quota.json`] = JSON.stringify({ at: u.clock.now - 600_000,
    windows: [{ usedPercent: 20, minutes: 300, resetsAt: null }] });
  first(JSON.stringify({ account: "acct-a" }));                         // read 1 answers late
  await settled(); await settled();
  assert.deepEqual(u.claude(), ["80%", "70%"], "and its late answer is dropped");
  // Never more than two unanswered reads to one machine.
  u.files["m3-max"] = { [`${DIR}/.claude-account.json`]: () => new Promise(() => {}) };
  const before = reads();
  for (let i = 0; i < 8; i++) await u.round();
  assert.equal(reads() - before, 2, "two hung reads, then none until one answers");
});

test("Claude usage: old values say so plainly, in the bar and the tooltip, with their source", async () => {
  const u = await claudeAcross();
  u.remote("m3-max", { at: u.clock.now, five: 66 });
  await u.round();
  assert.deepEqual(u.claude(), ["66%", "70%"]);
  u.clock.now += 20 * 60_000;                                           // nothing new for 20 minutes
  u.local = { at: u.clock.now - 3_600_000, five: 40, week: 60 };
  await u.round();
  assert.deepEqual(u.claude(), ["66%*", "70%*"]);
  assert.match(u.tip(), /Received .* from m3-max\nStale data \(received 2\d minutes ago\)/);
});

test("collector: the account is kept only as a one-way key, next to the cache, rewritten only when it changes", async (t) => {
  const { accountKey } = await import("../features/koboolean-usage/mods/usage-bar/protocol.mjs");
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  const auth = { loggedIn: true, authMethod: "claude.ai", orgId: "org-123", email: "Person@Example.com" };
  const bin = c.env.PATH.split(path.delimiter)[0];
  if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@echo ${JSON.stringify(auth)}\r\n`);
  else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\necho '${JSON.stringify(auth)}'\n`, { mode: 0o755 });
  c.run(["claude-statusline"], payload(40, 60));
  const out = JSON.parse(c.run(["claude"]).stdout);
  const key = accountKey(auth);
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.equal(key, accountKey({ ...auth, email: "person@example.com" }), "the same account however the email is cased");
  assert.notEqual(key, accountKey({ ...auth, orgId: "org-456" }));
  assert.equal(accountKey({ loggedIn: true }), null);
  assert.deepEqual(Object.keys(out).sort(), ["account", "at", "status", "windows"]);
  assert.equal(out.account, key);
  const file = path.join(c.home, "mods", "usage-bar", ".claude-account.json");
  const text = fs.readFileSync(file, "utf8");
  assert.deepEqual(JSON.parse(text), { account: key });
  assert.equal(/example|org-123/i.test(text), false, "neither the email nor the org id is written");
  const mtime = fs.statSync(file).mtimeMs;
  c.run(["claude"]);
  assert.equal(fs.statSync(file).mtimeMs, mtime, "unchanged: not rewritten");
});

test("Claude usage: refresh reads this computer and the other machines at once, within the same guards", async () => {
  const u = await claudeAcross();
  u.remote("m3-max", { at: u.clock.now, five: 50 });
  await u.round();
  assert.deepEqual(u.claude(), ["50%", "70%"]);
  const reads = () => u.reads.filter((r) => r.startsWith("m3-max:")).length;
  u.clock.now += 5_000;                                                 // long before the next minute
  u.remote("m3-max", { at: u.clock.now, five: 62 });
  const before = { reads: reads(), calls: u.calls.length };
  u.click(u.bar, "kb-usage-refresh");
  await settled(); await settled();
  assert.deepEqual(u.claude(), ["62%", "70%"], "the newer remote cache shows at once");
  assert.match(u.tip(), /from m3-max/);
  assert.deepEqual(u.calls.slice(before.calls).sort(), ["claude", "codex", "gemini"], "Codex and Gemini refresh as before");
  for (let i = 0; i < 5; i++) u.click(u.bar, "kb-usage-refresh");     // a burst of clicks
  await settled(); await settled();
  assert.equal(reads() - before.reads, 2, "one read (two files), not one per click");
  // A read still waiting: another click doesn't start a second one to that machine.
  let answer;
  u.files["m3-max"] = { [`${DIR}/.claude-account.json`]: () => new Promise((resolve) => { answer = resolve; }) };
  u.clock.now += 5_000; u.click(u.bar, "kb-usage-refresh"); await settled();
  u.clock.now += 5_000; u.click(u.bar, "kb-usage-refresh"); await settled();
  assert.equal(reads() - before.reads, 3);
  // This computer newer: a refresh shows it, and the tooltip says so.
  u.local = { at: u.clock.now, five: 64, week: 71 };
  u.clock.now += 5_000; u.click(u.bar, "kb-usage-refresh"); await settled(); await settled();
  assert.deepEqual(u.claude(), ["64%", "71%"]);
  assert.doesNotMatch(u.tip(), / from /);
  answer(JSON.stringify({ account: "acct-a" }));
  // The remote cache is old: a refresh can't make it newer, and says it is stale.
  u.remote("m3-max", { at: u.clock.now - 3_600_000, five: 90 });
  u.local = { at: u.clock.now - 3_600_000, five: 64, week: 71 };
  u.clock.now += 5_000; u.click(u.bar, "kb-usage-refresh"); await settled(); await settled();
  assert.deepEqual(u.claude(), ["64%*", "71%*"]);
});

test("Claude usage: signing out, another account or no account stops remote values at once", async () => {
  const u = await claudeAcross();
  u.remote("m3-max", { at: u.clock.now + 30_000, five: 80 });
  await u.round();
  assert.deepEqual(u.claude(), ["80%", "70%"]);
  const old = u.reply.claude;
  // Another account signs in here: the cache read for the earlier one is not shown.
  u.reply.claude = () => ({ ...old(), account: "acct-b" });
  await u.round();
  assert.deepEqual(u.claude(), ["40%", "60%"], "only this computer's own");
  // A read started for acct-a that answers after the change is not shown either.
  u.reply.claude = old;
  await u.round();
  let answer;
  u.files["m3-max"] = { [`${DIR}/.claude-account.json`]: () => new Promise((resolve) => { answer = resolve; }),
    [`${DIR}/.claude-quota.json`]: JSON.stringify({ at: u.clock.now + 50_000, windows: [{ usedPercent: 95, minutes: 300, resetsAt: null }] }) };
  u.clock.now += 120_000; await u.round();
  u.reply.claude = () => ({ ...old(), account: "acct-b" });
  await u.round();
  answer(JSON.stringify({ account: "acct-a" })); await settled(); await settled();
  assert.deepEqual(u.claude(), ["40%", "60%"]);
  // Signed out, or the collector failed: no account, nothing remote, nothing read.
  for (const reply of [() => ({ status: "auth" }), () => ({ status: "error" })]) {
    const s = await claudeAcross();
    s.remote("m3-max", { at: s.clock.now + 30_000, five: 80 });
    await s.round();
    s.reply.claude = reply;
    await s.round();                                                    // this reply clears the account
    assert.equal(s.claude().includes("80%"), false, "nothing remote shown without an account");
    const before = s.reads.length;
    await s.round(); await s.round();
    assert.equal(s.reads.length, before, "and nothing read any more");
  }
  // A remote cache older than its machine's account change belongs to the earlier account.
  const w = await claudeAcross();
  w.remote("m3-max", { at: w.clock.now + 30_000, five: 77 });
  w.files["m3-max"][`${DIR}/.claude-account.json`] = JSON.stringify({ account: "acct-a", since: w.clock.now + 40_000 });
  await w.round();
  assert.deepEqual(w.claude(), ["40%", "60%"]);
});

test("collector: after another account signs in, the earlier account's cache is not reported as this one's", async (t) => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  const bin = c.env.PATH.split(path.delimiter)[0];
  const signIn = (email) => {
    const auth = { loggedIn: true, authMethod: "claude.ai", orgId: "org-1", email };
    if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@echo ${JSON.stringify(auth)}\r\n`);
    else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\necho '${JSON.stringify(auth)}'\n`, { mode: 0o755 });
  };
  signIn("a@example.com");
  c.run(["claude-statusline"], payload(40, 60));
  assert.equal(JSON.parse(c.run(["claude"]).stdout).status, "ok", "the first record keeps the cache it finds");
  const file = path.join(c.home, "mods", "usage-bar", ".claude-account.json");
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).since, undefined);
  signIn("b@example.com");
  const switched = JSON.parse(c.run(["claude"]).stdout);
  assert.equal(switched.status, "waiting", "the 40% was the other account's");
  assert.ok(Number.isSafeInteger(JSON.parse(fs.readFileSync(file, "utf8")).since));
  await new Promise((resolve) => setTimeout(resolve, 5));
  c.run(["claude-statusline"], payload(7, 8));                          // the new account's first reply
  const fresh = JSON.parse(c.run(["claude"]).stdout);
  assert.equal(fresh.status, "ok");
  assert.equal(fresh.windows[0].usedPercent, 7);
});

// ---- Standalone install and sheet layouts (D7) ---------------------------------------------------
// Real Herdr 0.1.20 layouts from Windows, used as they are. Herdr 0.1.20's main.json has the same
// content on macOS (content SHA-256 checked against a macOS install), so main.json stands for both.

const WINDOWS = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/windows/${name}`, import.meta.url), "utf8"));
const contentHash = (value) => require256(JSON.stringify(value));
function require256(text) { return crypto.createHash("sha256").update(text).digest("hex"); }
const idsIn = (node, out = new Set()) => { if (node?.id) out.add(node.id); for (const c of node?.children ?? []) idsIn(c, out); return out; };

test("windows fixtures are the originals (content SHA-256)", () => {
  assert.equal(contentHash(WINDOWS("main.json")), "c0588fbf1c2e4f88a37bf5b0c208b9b5eb6d7417fc3142f2a49e2c7d3d0c6570");
  assert.equal(contentHash(WINDOWS("git-tools.json")), "dc77cfa33aa630ff7000c369caf79ca776d70425fbe04774f1e7ae1c6313f1d0");
  assert.equal(contentHash(WINDOWS("git-tools.pre-dock.json")), "bc9da81c02768a46f6f10e2026673e6dd09ba661ad7f2b84b9a82b6835e62f57");
  // The Usage Bar dock on Windows is exactly what --dock makes of herdr-git's git-tools.
  assert.deepEqual(dockUsage(WINDOWS("git-tools.pre-dock.json")), WINDOWS("git-tools.json"));
});

test("sheet layout: the Grid wraps main where it is and leaves the tab bar, window buttons and options alone", () => {
  for (const name of ["main.json", "git-tools.pre-dock.json", "git-tools.json"]) {
    const before = WINDOWS(name);
    const tree = installGrid(before, "x");
    // Everything Herdr's options and buttons point at is still there, unchanged.
    for (const id of Object.values(before.options.pane_gaps.set).flatMap(Object.keys)) assert.ok(findNode(tree, id), `${name}: ${id}`);
    for (const id of ["main", "panel", "panel-body", "sheet", "tabs", "sidebar-top", "spaces", "work-bottom"]) {
      assert.deepEqual(findNode(tree, id).id === "main" || id === "sheet" ? findNode(tree, id).content ?? null : findNode(tree, id), id === "main" || id === "sheet" ? findNode(before, id).content ?? null : findNode(before, id), `${name}: ${id}`);
    }
    assert.deepEqual(findNode(tree, "main"), findNode(before, "main"), "main itself is untouched");
    for (const id of ["git-work", "git-log", "git-log-panel", "git-console"]) assert.deepEqual(findNode(tree, id) && findNode(tree, id).id, findNode(before, id) && id);
    if (findNode(before, "git-log")) assert.deepEqual(findNode(tree, "git-log"), findNode(before, "git-log"), "herdr-git's Git panel");
    const { children: _a, ...rootAfter } = tree, { children: _b, ...rootBefore } = before;
    assert.deepEqual(rootAfter, rootBefore, "root fields: options, preview, titlebar, traffic_lights, padding…");
    assert.equal(findNode(tree, "git-tabs"), null, "no row is added around Herdr's tab bar");
    // The mode button sits in the Toolkit's bottom row, above Herdr's work-bottom margin.
    const work = findNode(tree, "work");
    const at = work.children.findIndex((c) => c.id === "toolkit-status");
    assert.equal(work.children[at + 1].id, "work-bottom");
    assert.deepEqual(work.children[at].children.map((c) => c.id), ["tg-bar"]);
    // D9-2 (replaces D-U3): normal tabs and the Grid toolbar never show together. Herdr's tab bar block
    // itself is kept as it is, in stack tg-tab-mode with the toolbar, which drags the window like it.
    const stackOf = (t) => findNode(t, "tg-tab-mode");
    assert.equal(stackOf(tree).active, "tabs", "normal mode: Herdr's tab bar");
    assert.deepEqual(findNode(tree, "tabs"), findNode(before, "tabs"));
    assert.equal(stackOf(tree).window_drag, undefined, "only the blocks inside drag (no double maximize)");
    assert.deepEqual(stackOf(tree).size, findNode(before, "tabs").size);
    const grid = setIntegratedMode(tree, normalize(), true, 13);
    assert.equal(stackOf(grid).active, "tg-grid-toolbar", "Grid mode: the toolbar in the tab bar's place");
    const toolbar = findNode(grid, "tg-grid-toolbar");
    assert.deepEqual([toolbar.content.props.role, toolbar.window_drag], ["controls", true]);
    assert.equal(findNode(grid, "tg-grid").type, "row", "no toolbar row inside the Grid");
    assert.equal(gridActive(grid), true);
    const normal = setIntegratedMode(grid, normalize(), false);
    assert.equal(stackOf(normal).active, "tabs", "leaving brings the tabs back");
    // And out again: the layout as it was.
    assert.deepEqual(removeGrid(normal, "x"), before);
  }
});

test("sheet layout: a Grid installed with the toolbar inside it moves it to the top row, font kept (D9-2)", () => {
  // The shape 0.3.0 wrote for sheet layouts: the toolbar heading the Grid, the tab bar untouched.
  const old = installGrid(WINDOWS("main.json"), "x");
  const top = findNode(old, "tg-tab-mode");
  findNode(old, "work").children[findNode(old, "work").children.indexOf(top)] = top.children[0];
  const gridNode = findNode(old, "tg-grid");
  gridNode.type = "column";
  gridNode.children = [
    { id: "tg-grid-toolbar", type: "block", size: { px: 40 }, content: { mod: "terminal-grid", props: { role: "controls", inline: true, normalFont: 12 } } },
    { id: "tg-grid-body", type: "row", resizable: false, children: gridNode.children },
  ];
  findNode(old, "tg-git-terminal-mode").active = "tg-grid";
  old.font_size = 15;
  const now = applyIntegratedGrid(old, normalize(), 15);   // the bar's next sync, still in Grid mode
  assert.equal(findNode(now, "tg-tab-mode").active, "tg-grid-toolbar");
  assert.deepEqual(findNode(now, "tg-grid-toolbar").content.props, { normalFont: 12, role: "controls" }, "the font to go back to is kept");
  assert.equal(findNode(now, "tg-grid").type, "row");
  assert.equal(findNode(now, "tg-grid-body"), null);
  const left = setIntegratedMode(now, normalize(), false);
  assert.equal(left.font_size, 12, "leaving puts the earlier font back");
  assert.equal(findNode(left, "tg-tab-mode").active, "tabs");
  assert.deepEqual(removeGrid(left, "x"), { ...WINDOWS("main.json"), font_size: 12 });
});

test("sheet layout: Usage Bar and Grid share the bottom row, and each leaves without the other", async () => {
  const { usageSlot, removeUsageSlot } = await import("../install.mjs");
  const before = WINDOWS("git-tools.pre-dock.json");
  const both = usageSlot(installGrid(before, "x"));
  assert.deepEqual(findNode(both, "toolkit-status").children.map((c) => c.id), ["tg-toolkit-usage", "tg-bar"]);
  const usageOnly = removeGrid(both, "x");
  assert.deepEqual(findNode(usageOnly, "toolkit-status").children.map((c) => c.id), ["tg-toolkit-usage"]);
  assert.deepEqual(removeUsageSlot(usageOnly), before, "the row goes with its last block");
  const gridOnly = removeUsageSlot(both);
  assert.deepEqual(findNode(gridOnly, "toolkit-status").children.map((c) => c.id), ["tg-bar"]);
  assert.deepEqual(removeGrid(gridOnly, "x"), before);
  // A layout that already shows a Usage Bar (the root dock) gets no second one.
  assert.equal(usageSlot(WINDOWS("git-tools.json")), null);
  // Machine Login goes under sheet-side's Spaces list.
  const ml = ML.addBlock(before);
  assert.deepEqual(findNode(ml, "sidebar-lists").children.map((c) => c.id), ["spaces", ML.BLOCK_ID, "agents"]);
  assert.deepEqual(ML.removeBlock(ml), before);
});

test("ambiguous or unknown layouts are refused before anything changes", () => {
  const twice = WINDOWS("main.json");
  findNode(twice, "sheet").children.push({ id: "main-2", type: "block", content: { tab: "active" } });
  assert.throws(() => installGrid(twice, "x"), (error) => error.code === "gitToolsArea");
  const noBar = WINDOWS("main.json");
  findNode(noBar, "work").children = findNode(noBar, "work").children.filter((c) => c.id !== "tabs");
  assert.throws(() => installGrid(noBar, "x"), (error) => error.code === "gitToolsArea");
  const twoLists = WINDOWS("main.json");
  findNode(twoLists, "sidebar-lists").children.push({ id: "spaces-2", type: "block", content: { mod: "sheet-side", props: { part: "spaces" } } });
  assert.equal(ML.addBlock(twoLists), null, "two Spaces lists: no guess");
});

// The installer's direction keys use cmd on macOS, ctrl elsewhere (it runs as a child here, on this platform).
const ARROW = `${process.platform === "darwin" ? "cmd" : "ctrl"}-alt-left`;
function standalone(t, { main = WINDOWS("main.json"), git = null } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-solo-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  fs.mkdirSync(path.join(home, "layouts"));
  fs.writeFileSync(path.join(home, "layouts", "main.json"), JSON.stringify(main, null, 2));
  if (git) fs.writeFileSync(path.join(home, "layouts", "git-tools.json"), JSON.stringify(git, null, 2));
  fs.writeFileSync(path.join(home, "keys.json"), JSON.stringify({ global: { [ARROW]: "pane.go:left", "cmd-w": "tab.close" } }));
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../install.mjs", import.meta.url)), ...args, "--home", home, "--no-app"],
    { encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(home, "no-claude") } });
  const read = (name) => JSON.parse(fs.readFileSync(path.join(home, name), "utf8"));
  const has = (name) => fs.existsSync(path.join(home, name));
  const snapshot = () => Object.fromEntries(fs.readdirSync(path.join(home, "layouts")).filter((f) => f.endsWith(".json"))
    .map((f) => [f, fs.readFileSync(path.join(home, "layouts", f), "utf8")]));
  const manifest = () => read("herdr-koboolean-toolkit/manifest.json");
  return { home, run, read, has, snapshot, manifest };
}

test("S1: with only Herdr, install all builds the Toolkit layout in its own design, with every feature, and repeats cleanly", (t) => {
  const s = standalone(t);
  const main = fs.readFileSync(path.join(s.home, "layouts", "main.json"), "utf8");
  let r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(path.join(s.home, "layouts", "main.json"), "utf8"), main, "Herdr's main is never written");
  assert.equal(s.has("layouts/git-tools.json"), false, "no herdr-git layout needed or made");
  const tree = s.read("layouts/koboolean-toolkit.json");
  assert.equal(tree.title, "Koboolean Toolkit");
  assert.equal(tree.cloned_from, undefined, "not a copy of Herdr's main (D18)");
  assert.ok(gridIntegration.isIntegrated(tree));
  assert.deepEqual(findNode(tree, "toolkit-top").children.map((c) => c.id), sided(["tg-bar"]), "mode buttons beside the tab bar, on this OS's side");
  assert.ok(findNode(tree, "tg-top-meter"), "the row meter (D19)");
  assert.deepEqual(findNode(tree, "status-row").children.map((c) => c.id), ["tg-toolkit-usage", "status"], "Usage Bar left, Herdr's status right");
  assert.equal(findNode(tree, "toolkit-status"), null);
  assert.equal(s.manifest().features["toolkit-layout"].design, 18);
  assert.ok(findNode(tree, ML.BLOCK_ID));
  const keys = s.read("keys.json");
  assert.equal(keys["layout:koboolean-toolkit"][ARROW], "terminal-grid.direction-left-pane");
  assert.equal(keys["layout:koboolean-toolkit"]["cmd-w"], "terminal-grid.safe-tab-close");
  assert.equal(keys.global["cmd-w"], "tab.close", "global keys stay");
  assert.deepEqual(Object.keys(s.manifest().features).sort(), ["machine-login", "terminal-grid", "toolkit-layout", "usage-bar"]);
  assert.match(r.stdout, /not switched to/);
  const backupDirs = () => fs.readdirSync(path.join(s.home, "herdr-koboolean-toolkit", "backups")).length;
  const before = s.snapshot(), backups = backupDirs();
  r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(s.snapshot(), before, "a repeat changes nothing");
  assert.equal(backupDirs(), backups, "and makes no backup");
  assert.match(s.run("status").stdout, /toolkit-layout\s+installed/);
});

test("S2: an existing git-tools setup updates without a new layout, and gains one only when asked", (t) => {
  const s = standalone(t, { git: original });
  assert.equal(s.run("install", "usage-bar", "terminal-grid", "git-tools", "machine-login").status, 0);
  const keysBefore = s.read("keys.json");
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(s.has("layouts/koboolean-toolkit.json"), false, "update all adds no layout");
  assert.deepEqual(s.read("keys.json"), keysBefore);
  assert.ok(findNode(s.read("layouts/git-tools.json"), "work-body").children.some((c) => c.id === "tg-git-terminal-mode"), "legacy integration kept");
  r = s.run("install", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  const tree = s.read("layouts/koboolean-toolkit.json");
  assert.ok(findNode(tree, "tg-toolkit-usage") && findNode(tree, ML.BLOCK_ID), "installed features join the new layout");
  assert.ok(gridIntegration.isIntegrated(s.read("layouts/git-tools.json")), "and git-tools keeps its own");
  assert.deepEqual(s.manifest().features["usage-bar"].slots.sort(), ["git-tools", "koboolean-toolkit"]);
});

test("S3/S4: a docked Windows git-tools and a bare herdr-git layout are left as they are", (t) => {
  const s = standalone(t, { git: WINDOWS("git-tools.pre-dock.json") });
  assert.equal(s.run("install", "usage-bar", "--dock", "git-tools").status, 0);
  assert.deepEqual(s.read("layouts/git-tools.json"), WINDOWS("git-tools.json"), "the Windows dock, as on the real machine");
  const r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(s.read("layouts/git-tools.json"), WINDOWS("git-tools.json"), "not moved, no second bar, no Grid");
  assert.equal(modReferencesCount(s.read("layouts/koboolean-toolkit.json"), "usage-bar"), 1, "the new layout has its own one");
  assert.equal(s.run("update", "all").status, 0);
  assert.deepEqual(s.read("layouts/git-tools.json"), WINDOWS("git-tools.json"));
});
const modReferencesCount = (tree, mod) => JSON.stringify(tree).split(`"mod":"${mod}"`).length - 1;

test("toolkit-layout: rebuild, hand edits, the shown layout and failures", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
  // Clicks and Grid writes are not hand edits: sizes and the Grid's own state change, removal still works.
  const used = s.read("layouts/koboolean-toolkit.json");
  findNode(used, "sidebar").size = { px: 300 };
  findNode(used, "tg-git-terminal-mode").active = "tg-grid";
  fs.writeFileSync(file, JSON.stringify(used));
  // A hand edit: kept unless --force.
  const edited = s.read("layouts/koboolean-toolkit.json");
  findNode(edited, "sidebar-lists").children.push({ id: "my-notes", type: "block", content: { mod: "files" } });
  fs.writeFileSync(file, JSON.stringify(edited));
  let r = s.run("uninstall", "toolkit-layout");
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /changed by hand/);
  assert.ok(fs.existsSync(file));
  // Rebuild: the Toolkit's design again, the hand edit goes to the backup, features come back.
  r = s.run("install", "toolkit-layout", "--rebuild");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /rebuilt/);
  const rebuilt = s.read("layouts/koboolean-toolkit.json");
  assert.equal(findNode(rebuilt, "my-notes"), null);
  assert.ok(findNode(rebuilt, "tg-toolkit-usage") && findNode(rebuilt, ML.BLOCK_ID) && gridIntegration.isIntegrated(rebuilt));
  // Clicks only: removal works and takes only the Toolkit's keys.
  findNode(rebuilt, "sidebar").size = { px: 320 };
  fs.writeFileSync(file, JSON.stringify(rebuilt));
  r = s.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(file), false);
  assert.equal(s.read("keys.json")["layout:koboolean-toolkit"], undefined);
  assert.equal(s.read("keys.json").global["cmd-w"], "tab.close");
  assert.deepEqual(s.manifest().features["usage-bar"].slots, []);
  // D18: the layout no longer comes from main, so a main.json the Toolkit couldn't use changes nothing.
  const bad = WINDOWS("main.json");
  findNode(bad, "sheet").children.push({ id: "again", type: "block", content: { tab: "active" } });
  const b = standalone(t, { main: bad });
  r = b.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(b.read("layouts/main.json"), bad, "never written");
  assert.ok(gridIntegration.isIntegrated(b.read("layouts/koboolean-toolkit.json")));
  // A layout of that name the Toolkit didn't write: nothing at all is written.
  const c = standalone(t);
  fs.writeFileSync(path.join(c.home, "layouts", "koboolean-toolkit.json"), JSON.stringify({ id: "root", type: "row", children: [] }));
  const before = c.snapshot();
  r = c.run("install", "all");
  assert.notEqual(r.status, 0);
  assert.deepEqual(c.snapshot(), before);
  assert.equal(c.has("mods/terminal-grid/main.js"), false, "copied Mods rolled back");
  assert.equal(JSON.stringify(c.read("keys.json")), JSON.stringify({ global: { [ARROW]: "pane.go:left", "cmd-w": "tab.close" } }));
});

test("toolkit-layout: a layout Herdr wrote back after Grid use is removed; a hand edit is still kept", async (t) => {
  // Seen on Windows Herdr 0.1.20: after the Grid bar's layout.set, Herdr writes the file back with its own key
  // order and f32 numbers (the sheet's pane veil 0.15 became 0.15000000596046448).
  const herdrWriteBack = (s) => {
    const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
    const tree = JSON.parse(fs.readFileSync(file, "utf8"));
    const main = findNode(tree, "main");
    const { header, ...pane } = main.content.pane;
    main.content = { tab: "active", pane: { header, ...pane, ...(pane.veil !== undefined && { veil: Math.fround(pane.veil) }) } };
    fs.writeFileSync(file, JSON.stringify(tree));
  };
  const a = standalone(t);
  assert.equal(a.run("install", "all").status, 0);
  herdrWriteBack(a);
  let r = a.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(a.has("layouts/koboolean-toolkit.json"), false);

  // A manifest recorded before contents were compared in Herdr's form (0.3.0 as first released), on a
  // layout of that time (a copy of the sheet main).
  const b = standalone(t);
  assert.equal(b.run("install", "all").status, 0);
  await preD18(b, { raw: true });
  herdrWriteBack(b);
  r = b.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);

  const c = standalone(t);
  assert.equal(c.run("install", "all").status, 0);
  herdrWriteBack(c);
  const file = path.join(c.home, "layouts", "koboolean-toolkit.json");
  const edited = JSON.parse(fs.readFileSync(file, "utf8"));
  findNode(edited, "main").content.pane.lone = false;   // a real change of the block's content
  fs.writeFileSync(file, JSON.stringify(edited));
  r = c.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /changed by hand/);
  assert.ok(c.has("layouts/koboolean-toolkit.json"));
});

// ---- D18: one Toolkit design on every OS -------------------------------------------------------------

/** Turns an installed `standalone` home into one from before D18: the Toolkit layout as the installer
 *  then built it (Herdr's sheet main copied, Grid, Usage Bar and Machine Login in its bottom row and
 *  sidebar), with its manifest entry of that time. `raw`: the shape as 0.3.0 first recorded it. */
async function preD18(s, { raw = false, git = null } = {}) {
  const { usageSlot } = await import("../install.mjs");
  const main = s.read("layouts/main.json");
  const base = { ...main, title: "Koboolean Toolkit", cloned_from: { name: "main", version: "0.1.20" } };
  let tree = ML.addBlock(usageSlot(installGrid(base, "koboolean-toolkit")));
  const manifest = s.manifest();
  const own = manifest.features["toolkit-layout"];
  delete own.design; delete own.git;
  Object.assign(own, { base: "main", herdr: "0.1.20", shape: raw ? shapeKey(main, { raw: true }) : shapeKey(base) });
  if (git) {
    const added = gridIntegration.addGitPanels(tree, git);
    tree = added.tree;
    own.git = added.original;
  }
  fs.writeFileSync(path.join(s.home, "layouts", "koboolean-toolkit.json"), JSON.stringify(tree, null, 2));
  fs.writeFileSync(path.join(s.home, "herdr-koboolean-toolkit", "manifest.json"), JSON.stringify(manifest, null, 2));
  return tree;
}

/** The Toolkit's buttons `ids` and the tab stack in the order this OS gets them (D18: right of the tab bar
 *  on macOS, left elsewhere), for tests that run the installer on the machine they run on. */
const sided = (ids) => gridIntegration.buttonSide(process.platform) === "right" ? ["tg-tab-mode", ...ids] : [...ids, "tg-tab-mode"];
/** The ids of a top row (or any row), in order. */
const ids = (tree, id) => findNode(tree, id)?.children?.map((c) => c.id) ?? null;
/** Every Mod a layout uses. */
const modsOf = (tree) => [...new Set(JSON.stringify(tree).match(/"mod":"[^"]+"/g).map((m) => m.slice(7, -1)))].sort();

test("D18: the Toolkit's own design: Herdr's shipped Mods placed as macOS git-tools shows them, the same buttons in the same place in both modes", async () => {
  const { usageSlot } = await import("../install.mjs");
  const base = gridIntegration.toolkitBase();
  assert.deepEqual(modsOf(base), ["agents", "changes", "files", "pane", "spaces", "tabs", "workspace-chrome", "workspace-status"],
    "only Herdr's shipped Mods, none of herdr-git's");
  assert.equal(JSON.stringify(base).includes("sheet-"), false);
  assert.deepEqual(ids(base, "sidebar"), ["brand", "sidebar-lists", "sidebar-footer"], "brand (search, fold) on top, Settings and Add machine below");
  assert.deepEqual(ids(base, "sidebar-lists"), ["spaces", "agents"]);
  assert.equal(findNode(base, "sidebar-footer").content.props.footer, true);
  assert.deepEqual([base.titlebar, base.traffic_lights], ["none", [12, 16]], "macOS draws its traffic lights in the brand row");
  assert.deepEqual(gridIntegration.toolkitBase(), base, "the same every time, on every OS");
  // Everything in: Grid, Usage Bar, Machine Login.
  const tree = ML.addBlock(usageSlot(installGrid(base, "koboolean-toolkit")));
  assert.deepEqual(ids(tree, "toolkit-top"), ["tg-bar", "tg-tab-mode"]);
  assert.equal(findNode(tree, "tg-bar").window_drag, true, "the top row drags the window around its buttons");
  assert.deepEqual(ids(tree, "tg-tab-mode"), ["tabs", "tg-grid-toolbar"]);
  assert.deepEqual(ids(tree, "status-row"), ["tg-toolkit-usage", "status"]);
  assert.deepEqual(ids(tree, "sidebar-lists"), ["spaces", ML.BLOCK_ID, "agents"]);
  assert.equal(findNode(tree, "toolkit-status"), null, "no second bottom row");
  // Grid mode: the toolbar takes the tab bar's place (D9-2); the Toolkit's buttons don't move.
  const grid = setIntegratedMode(tree, normalize(), true, 13);
  assert.equal(findNode(grid, "tg-tab-mode").active, "tg-grid-toolbar");
  assert.deepEqual(ids(grid, "toolkit-top"), ids(tree, "toolkit-top"));
  assert.equal(findNode(setIntegratedMode(grid, normalize(), false), "tg-tab-mode").active, "tabs", "tabs back on leaving");
  // herdr-git: its buttons join the same row, left of the mode buttons; nothing else differs.
  const source = gitSourceOf(WINDOWS("git-tools.pre-dock.json"));
  const added = gridIntegration.addGitPanels(tree, source);
  assert.deepEqual(ids(added.tree, "toolkit-top"), ["git-vcs-widget", "tg-git-buttons", "tg-bar", "tg-tab-mode"], "D21: the branch widget before the Git buttons");
  assert.equal(findNode(added.tree, "tg-git-buttons").window_drag, true);
  assert.deepEqual(ids(added.tree, "status-row"), ids(tree, "status-row"), "the bottom row is the same with or without herdr-git");
  assert.deepEqual(ids(added.tree, "sidebar"), ids(tree, "sidebar"));
  assert.deepEqual(gridIntegration.removeGitPanels(added.tree, added.original), tree, "and come out exactly");
  // Removal of the Grid in this shape too.
  assert.deepEqual(removeGrid(installGrid(base, "x"), "x"), base);
  // macOS: right of the tab bar, as git-tools there; the system's traffic lights need no room in the row.
  assert.deepEqual([gridIntegration.buttonSide("darwin"), gridIntegration.buttonSide("win32"), gridIntegration.buttonSide("linux")], ["right", "left", "left"]);
  const mac = installGrid(base, "x", { side: "right" });
  assert.deepEqual(ids(mac, "toolkit-top"), ["tg-tab-mode", "tg-bar"]);
  const macGit = gridIntegration.addGitPanels(mac, source);
  assert.deepEqual(ids(macGit.tree, "toolkit-top"), ["tg-tab-mode", "git-vcs-widget", "tg-git-buttons", "tg-bar"], "same order: Branch, Changes, Git, Terminal, Grid");
  assert.deepEqual(ids(setIntegratedMode(macGit.tree, normalize(), true, 13), "toolkit-top"), ids(macGit.tree, "toolkit-top"), "and the same place in Grid mode");
  assert.deepEqual(removeGrid(mac, "x"), base);
});

test("D19: the Toolkit's top-row buttons give way before the window buttons, in a row too narrow for all", () => {
  const { topRoom, TOP_SIZES } = gridIntegration;
  // Windows (window buttons in the tab bar), herdr-git with both buttons, Herdr's Files/Changes off.
  assert.deepEqual(topRoom(900, { buttons: true, panels: 0, git: 2 }), { bar: 60, git: "labels", gitPx: 2 * TOP_SIZES.label + 6 });
  assert.equal(topRoom(450, { buttons: true, panels: 0, git: 2 }).git, "icons", "labels go first");
  assert.deepEqual(topRoom(230, { buttons: true, panels: 0, git: 2 }), { bar: 60, git: "hidden", gitPx: 0 }, "then the Git buttons");
  assert.deepEqual(topRoom(150, { buttons: true, panels: 0, git: 2 }), { bar: 0, git: "hidden", gitPx: 0 }, "then the mode buttons");
  // What stays for the tab bar never drops below what it needs while the Toolkit still shows something.
  for (let row = 100; row <= 1200; row += 5) {
    for (const panels of [0, 1, 2]) for (const git of [0, 1, 2]) for (const buttons of [true, false]) {
      const room = topRoom(row, { buttons, panels, git });
      const taken = room.bar + room.gitPx;
      if (taken) assert.ok(row - taken >= (buttons ? 135 : 45) + panels * 80, `row ${row} panels ${panels} git ${git}`);
    }
  }
  assert.equal(topRoom(400, { buttons: false, git: 2 }).git, "icons", "macOS: no window buttons to keep room for");
  // The meter goes under the top row with the Grid, and out with it.
  const tree = installGrid(gridIntegration.toolkitBase(), "x");
  assert.deepEqual(ids(tree, "work").slice(0, 2), ["toolkit-top", "tg-top-meter"]);
  assert.deepEqual(findNode(tree, "tg-top-meter").size, { px: 0 });
  assert.equal(gridIntegration.addRowMeter(tree), false, "once");
  const old = structuredClone(tree);
  findNode(old, "work").children = findNode(old, "work").children.filter((c) => c.id !== "tg-top-meter");
  assert.equal(gridIntegration.addRowMeter(old), true, "a D18 layout from before gets it on update");
  assert.deepEqual(old, tree);
  assert.equal(gridIntegration.addRowMeter(WINDOWS("main.json")), false, "no top row: nothing");
});

test("D19: the row meter resizes the mode buttons and tells the Git buttons, only when that changes", () => {
  const added = gridIntegration.addGitPanels(installGrid(gridIntegration.toolkitBase(), "x"), gitSourceOf(WINDOWS("git-tools.pre-dock.json"))).tree;
  const meter = (tree, store = {}) => {
    const runs = [];
    const element = new Proxy({}, { get: () => () => element });
    const View = loadMod("../features/terminal-grid/mods/terminal-grid/main.js", {
      ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
      View: class {}, Button: { new: () => element }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
      props: () => ({ role: "measure", axis: "row" }), theme: () => ({}), checking: () => false, layout: () => tree,
      shared: (key) => key === "workspace.panels" ? [] : store[key] ?? null, setShared: (key, value) => { store[key] = value; },
      settings: () => ({ zoom: 1.5 }), appWindow: () => ({ platform: "windows", buttons: true }), appHome: () => "/h",
      readTextFile: () => Promise.resolve(null), run: (name, args) => runs.push([name, args]),
    });
    const view = new View();
    view.init({}, { notify() {}, timer: { every() {}, after() {} }, spawn() {} });
    return { view, runs, store };
  };
  const wide = meter(added);
  wide.view.measureRow(1500);   // 1000 px at zoom 1.5
  assert.deepEqual(wide.runs, [], "everything fits: no layout write");
  assert.equal(wide.store["terminal-grid.top-room"], "labels");
  const narrow = meter(added, wide.store);
  narrow.view.measureRow(240);  // 160 px: less than the tab bar keeps plus the mode buttons
  assert.deepEqual(JSON.parse(JSON.stringify(narrow.runs)), [["layout.resize", { id: "tg-bar", px: 0 }]]);
  assert.equal(narrow.store["terminal-grid.top-room"], "hidden");
  const back = structuredClone(added);
  findNode(back, "tg-bar").size = { px: 0 };
  findNode(back, "tg-git-buttons").size = { px: 0 };
  const wider = meter(back, narrow.store);
  wider.view.measureRow(1500);
  assert.deepEqual(JSON.parse(JSON.stringify(wider.runs)), [["layout.resize", { id: "tg-bar", px: 60 }], ["layout.resize", { id: "tg-git-buttons", px: 162 }]],
    "room again: both back");
  assert.equal(wider.store["terminal-grid.top-room"], "labels");
});

test("D18: update all moves a pre-D18 Toolkit layout to the new design once, keeping the Grid, panels, sizes, keys and herdr-git's panels", async (t) => {
  const s = standalone(t, { git: WINDOWS("git-tools.pre-dock.json") });
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  for (const name of ["main.js", "mod.json"]) fs.writeFileSync(path.join(s.home, "mods", "git-tools", name), "{}");
  assert.equal(s.run("install", "all").status, 0);
  const old = await preD18(s, { git: gitSourceOf(WINDOWS("git-tools.pre-dock.json")) });
  assert.deepEqual(ids(old, "toolkit-status"), ["tg-toolkit-usage", "git-vcs-widget", "tg-git-buttons", "tg-bar"], "the D17 bottom-row buttons");
  // What the person did: a wider sidebar, the side panel open on Changes, the Git panel open and taller,
  // the Grid shown with its own cells and sizes, a Grid font kept by the toolbar.
  findNode(old, "sidebar").size = { px: 301 };
  Object.assign(findNode(old, "panel"), { hidden: false, size: { px: 410 } });
  findNode(old, "panel-body").active = "changes";
  Object.assign(findNode(old, "git-log"), { hidden: false, size: { px: 333 }, active: "git-console" });
  let used = setIntegratedMode(old, { ...normalize(), preset: "2x3" }, true, 12);
  findNode(used, "tg-2x3-row-0").size = { weight: 2 };
  used = { ...used, link_handlers: [{ mod: "files" }] };
  const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
  fs.writeFileSync(file, JSON.stringify(used, null, 2));
  const keys = s.read("keys.json"), git = fs.readFileSync(path.join(s.home, "layouts", "git-tools.json"), "utf8");
  const backups = () => fs.readdirSync(path.join(s.home, "herdr-koboolean-toolkit", "backups"));
  const before = backups();
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /new design/);
  const tree = s.read("layouts/koboolean-toolkit.json");
  assert.ok(gridIntegration.toolkitDesign(tree));
  assert.deepEqual(ids(tree, "toolkit-top"), sided(["git-vcs-widget", "tg-git-buttons", "tg-bar"]), "Git and mode buttons moved to the top");
  assert.equal(findNode(tree, "toolkit-status"), null, "and not left at the bottom");
  assert.equal(modReferencesCount(tree, "usage-bar"), 1);
  assert.equal(JSON.stringify(tree).split('"role":"git"').length - 1, 1, "one set of Git buttons");
  assert.deepEqual(ids(tree, "status-row"), ["tg-toolkit-usage", "status"]);
  assert.ok(findNode(tree, ML.BLOCK_ID));
  assert.deepEqual(findNode(tree, "sidebar").size, { px: 301 });
  assert.deepEqual([Boolean(findNode(tree, "panel").hidden), findNode(tree, "panel").size, findNode(tree, "panel-body").active], [false, { px: 410 }, "changes"]);
  const log = findNode(tree, "git-log");
  assert.deepEqual([Boolean(log.hidden), log.size, log.active], [false, { px: 333 }, "git-console"], "the Git panel as it was");
  assert.equal(findNode(tree, "changes").content.mod, "git-tools");
  assert.ok(gridActive(tree), "still in Grid mode");
  assert.equal(findNode(tree, "tg-tab-mode").active, "tg-grid-toolbar");
  assert.deepEqual(findNode(tree, "tg-grid"), findNode(used, "tg-grid"), "the Grid's cells and sizes as they were");
  assert.deepEqual(findNode(tree, "tg-grid-toolbar").content.props, findNode(used, "tg-grid-toolbar").content.props);
  assert.deepEqual([tree.font_size, tree.link_handlers], [used.font_size, used.link_handlers]);
  assert.equal(tree.options, undefined, "the sheet's Pane gaps option has no place here");
  assert.deepEqual(s.read("keys.json"), keys, "keys untouched");
  assert.equal(fs.readFileSync(path.join(s.home, "layouts", "git-tools.json"), "utf8"), git, "git-tools untouched");
  assert.equal(backups().length, before.length + 1);
  const saved = path.join(s.home, "herdr-koboolean-toolkit", "backups", backups().find((b) => !before.includes(b)), "layouts", "koboolean-toolkit.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(saved, "utf8")), used, "the previous file in the backup");
  const own = s.manifest().features["toolkit-layout"];
  assert.equal(own.design, 18);
  // Once: a repeat changes nothing and backs up nothing.
  const after = s.snapshot(), count = backups().length;
  r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(s.snapshot(), after);
  assert.equal(backups().length, count);
  // Still the Toolkit's own: removal works and leaves herdr-git alone.
  r = s.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(path.join(s.home, "layouts", "git-tools.json"), "utf8"), git);
});

test("D18: a pre-D18 Toolkit layout edited by hand is kept as it is, and the migration rolls back when Herdr reports errors", async (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const old = await preD18(s);
  findNode(old, "sidebar-lists").children.push({ id: "my-notes", type: "block", content: { mod: "files" } });
  const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
  fs.writeFileSync(file, JSON.stringify(old, null, 2));
  const before = s.snapshot();
  const r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /changed by hand.*--rebuild/);
  assert.deepEqual(s.snapshot(), before, "nothing rewritten");

  // Herdr running and showing the layout: an error it reports after the move puts every file back.
  const h = standalone(t);
  assert.equal(h.run("install", "all").status, 0);
  await preD18(h);
  const kit = new Toolkit({ home: h.home, log: () => {} });
  let loaded = false;
  kit.herdr = ([command, ...rest]) => {
    if (command === "--version") return { code: 0, out: "herdr-app 0.1.20" };
    if (command === "status") {
      const moved = gridIntegration.toolkitDesign(JSON.parse(fs.readFileSync(path.join(h.home, "layouts", "koboolean-toolkit.json"), "utf8")));
      loaded ||= moved;
      return { code: 0, out: JSON.stringify({ layout: "koboolean-toolkit", errors: moved ? ["layout koboolean-toolkit: bad"] : [] }) };
    }
    if (command === "check") return { code: 0, out: "check passed" };
    return { code: 0, out: "" };
  };
  const all = h.snapshot(), manifest = h.manifest();
  assert.throws(() => kit.install(["toolkit-layout", "terminal-grid", "usage-bar", "machine-login"]), /put back|되돌/);
  assert.ok(loaded, "the new design was written and read");
  assert.deepEqual(h.snapshot(), all, "every layout back as it was");
  assert.deepEqual(h.manifest(), manifest);
});

// ---- D17: herdr-git, optional ------------------------------------------------------------------------

/** herdr-git's own panels, as its installer put them in its git-tools layout (the real Windows file). */
const gitSourceOf = (tree) => ({ log: findNode(tree, "git-log"), changes: findNode(tree, "changes").content, files: findNode(tree, "files").content });

test("D17: herdr-git's own panels go into the Toolkit layout hidden, the Git buttons left of the Grid's mode buttons, and come out exactly", async () => {
  const { usageSlot } = await import("../install.mjs");
  const source = gitSourceOf(WINDOWS("git-tools.pre-dock.json"));
  const base = WINDOWS("main.json");
  const added = gridIntegration.addGitPanels(installGrid(base, "x"), source);
  const tree = added.tree;
  assert.deepEqual(findNode(tree, "git-work").children.map((c) => c.id), ["work-body", "git-log"], "herdr-git's ids: its Mod finds them");
  assert.equal(findNode(tree, "git-log").hidden, true, "closed until opened");
  assert.deepEqual([findNode(tree, "changes").content, findNode(tree, "files").content], [source.changes, source.files]);
  assert.deepEqual(added.original, { changes: findNode(base, "changes").content, files: findNode(base, "files").content });
  assert.deepEqual(findNode(tree, "toolkit-status").children.map((c) => c.id), ["git-vcs-widget", "tg-git-buttons", "tg-bar"], "bottom row, left of the mode buttons");
  assert.deepEqual(findNode(tree, "tg-tab-mode"), findNode(installGrid(base, "x"), "tg-tab-mode"), "the top row is not touched");
  assert.equal(gridIntegration.addGitPanels(tree, source), null, "once");
  // Both modes keep the Git buttons; the tab bar and the Grid toolbar still take turns (D9-2).
  const grid = setIntegratedMode(tree, normalize(), true, 13);
  assert.equal(findNode(grid, "tg-tab-mode").active, "tg-grid-toolbar");
  assert.ok(findNode(grid, "tg-git-buttons"));
  const normal = setIntegratedMode(grid, normalize(), false);
  assert.equal(findNode(normal, "tg-tab-mode").active, "tabs");
  assert.deepEqual(findNode(usageSlot(normal), "toolkit-status").children.map((c) => c.id), ["tg-toolkit-usage", "git-vcs-widget", "tg-git-buttons", "tg-bar"]);
  // Out again, in either order: the layout as it was.
  assert.deepEqual(removeGrid(gridIntegration.removeGitPanels(normal, added.original), "x"), base);
  assert.deepEqual(gridIntegration.removeGitPanels(removeGrid(normal, "x"), added.original), base);
  assert.equal(gridIntegration.removeGitPanels(base, added.original), null);
});

test("D17: the installer adds herdr-git's panels only when herdr-git is usable, in either install order, and takes them out when it goes", (t) => {
  const gitTools = WINDOWS("git-tools.pre-dock.json");
  const herdrGit = (s, { mod = true, main = true, layout = gitTools } = {}) => {
    if (layout) fs.writeFileSync(path.join(s.home, "layouts", "git-tools.json"), JSON.stringify(layout));
    fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
    if (mod) fs.writeFileSync(path.join(s.home, "mods", "git-tools", "mod.json"), "{}");
    if (main) fs.writeFileSync(path.join(s.home, "mods", "git-tools", "main.js"), "// herdr-git\n");
  };
  const toolkit = (s) => s.read("layouts/koboolean-toolkit.json");
  // C: Toolkit alone: no Git buttons, panels or empty space.
  const c = standalone(t);
  assert.equal(c.run("install", "all").status, 0);
  assert.equal(findNode(toolkit(c), "tg-git-buttons"), null);
  assert.equal(findNode(toolkit(c), "git-log"), null);
  assert.match(c.run("status").stdout, /herdr-git\s+not installed \(optional\)/);
  // A: herdr-git after the Toolkit: the next update adds its panels.
  herdrGit(c);
  const before = c.snapshot()["git-tools.json"];
  let r = c.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /herdr-git: its Git panels/);
  assert.ok(findNode(toolkit(c), "tg-git-buttons") && findNode(toolkit(c), "git-log").hidden);
  assert.equal(findNode(toolkit(c), "changes").content.mod, "git-tools");
  assert.equal(c.snapshot()["git-tools.json"], before, "herdr-git's own layout is never written");
  assert.match(c.run("status").stdout, /herdr-git\s+panels in the koboolean-toolkit layout/);
  const withGit = c.snapshot();
  assert.equal(c.run("update", "all").status, 0);
  assert.deepEqual(c.snapshot(), withGit, "a repeat changes nothing");
  // D: herdr-git removed: the next update takes the panels out; E: back again.
  fs.rmSync(path.join(c.home, "mods", "git-tools"), { recursive: true });
  r = c.run("update", "all");
  assert.match(r.stdout, /no longer usable/);
  assert.equal(findNode(toolkit(c), "tg-git-buttons"), null);
  assert.equal(findNode(toolkit(c), "git-work"), null);
  assert.equal(findNode(toolkit(c), "changes").content.mod, "changes", "Herdr's own Changes is back");
  assert.equal(c.manifest().features["toolkit-layout"].git, undefined);
  herdrGit(c);
  assert.equal(c.run("update", "all").status, 0);
  assert.ok(findNode(toolkit(c), "tg-git-buttons"));
  // With the panels in, the Toolkit layout is still recognised as the Toolkit's own and removed.
  r = c.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(c.has("layouts/koboolean-toolkit.json"), false);
  assert.ok(c.has("mods/git-tools/main.js") && c.has("layouts/git-tools.json"), "herdr-git itself stays");

  // B: herdr-git first.
  const b = standalone(t);
  herdrGit(b);
  assert.equal(b.run("install", "all").status, 0);
  assert.ok(findNode(toolkit(b), "tg-git-buttons"));
  // Not herdr-git: a clone of its repository only, a Mod without main.js, a git-tools layout without its panels.
  for (const partial of [{ mod: false, main: false }, { main: false }, { layout: WINDOWS("main.json") }]) {
    const p = standalone(t);
    herdrGit(p, partial);
    if (!partial.mod && !partial.main) fs.rmSync(path.join(p.home, "mods", "git-tools"), { recursive: true });
    assert.equal(p.run("install", "all").status, 0);
    assert.equal(findNode(toolkit(p), "tg-git-buttons"), null, JSON.stringify(partial));
  }
});

test("D17: the Git buttons show only while herdr-git's Mod is there, run herdr-git's own steps, and leave Changes to Herdr's tab bar when it shows one", async () => {
  let sharedRoom;
  const added = gridIntegration.addGitPanels(installGrid(WINDOWS("main.json"), "x"), gitSourceOf(WINDOWS("git-tools.pre-dock.json"))).tree;
  const render = async ({ mod = true, panels = [], tree = added } = {}) => {
    const texts = [], clicks = {}, runs = [];
    let last = null, size = null;
    const element = new Proxy({}, { get: (_t, name) => (...args) => {
      if (name === "child" && typeof args[0] === "string") texts.push(args[0]);
      if (name === "on_size_change") size = args[0];
      if (name === "when") return args[0] ? args[1](element) : element;
      if (name === "on_click") clicks[last] = args.at(-1);
      return element;
    } });
    const View = loadMod("../features/terminal-grid/mods/terminal-grid/main.js", {
      ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
      View: class {}, Button: { new: (id) => { last = id; return element; } }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
      props: () => ({ role: "git" }), theme: () => ({}), checking: () => false, layout: () => tree,
      shared: (key) => key === "workspace.panels" ? panels : key === "terminal-grid.top-room" ? sharedRoom ?? null : null, setShared() {}, settings: () => ({ zoom: 1 }),
      appWindow: () => ({ platform: "windows", titlebar: "none" }), appHome: () => "/h",
      readTextFile: (file) => Promise.resolve(mod && file === "/h/mods/git-tools/mod.json" ? "{}" : null),
      run: (name, args) => runs.push([name, args]),
    });
    const view = new View();
    const tasks = [];
    view.init({}, { notify() {}, timer: { every() {}, after() {} }, spawn: (fn) => tasks.push(fn({ notify() {} })) });
    await Promise.all(tasks);
    view.render({});
    // The branch widget's show/hide (D21) is checked on its own below; here only the buttons' steps.
    const widgetRuns = runs.splice(0, runs.length);
    runs.push(...widgetRuns.filter(([, args]) => args?.id !== "git-vcs-widget"));
    return { texts, clicks, runs, size, widgetRuns: widgetRuns.filter(([, args]) => args?.id === "git-vcs-widget") };
  };
  const on = await render();
  assert.deepEqual(JSON.parse(JSON.stringify(on.widgetRuns)), [["layout.show", { id: "git-vcs-widget" }]], "D21: herdr-git there, its branch widget shown");
  assert.deepEqual((await render({ mod: false })).widgetRuns, [], "authored hidden: nothing to do without herdr-git");
  assert.deepEqual(on.texts, ["Changes", "Git"], "Herdr's Files and Changes are off here (workspace.panels: [])");
  on.clicks["tg-git-changes"]();
  on.clicks["tg-git-log"]();
  assert.deepEqual(JSON.parse(JSON.stringify(on.runs)), [["layout.select", { stack: "panel-body", child: "changes" }], ["layout.show", { id: "panel" }], ["layout.toggle", { id: "git-log" }]],
    "herdr-git's own steps: its openCommitPanel and toggleLogPanel");
  const open = structuredClone(added);
  findNode(open, "panel").hidden = false;
  findNode(open, "panel-body").active = "changes";
  const shown = await render({ tree: open });
  shown.clicks["tg-git-changes"]();
  assert.deepEqual(JSON.parse(JSON.stringify(shown.runs)), [["layout.hide", { id: "panel" }]], "a second press hides it");
  assert.deepEqual((await render({ panels: ["files", "changes"] })).texts, ["Git"], "no second Changes button");
  assert.deepEqual((await render({ mod: false })).texts, [], "herdr-git's Mod gone: no buttons");
  // D18: the block is as wide as what it shows, through layout.resize, and only when that differs.
  const fit = await render();
  fit.size({ width: 120, height: 26 });
  assert.deepEqual(JSON.parse(JSON.stringify(fit.runs)), [["layout.resize", { id: "tg-git-buttons", px: 126 }]]);
  fit.runs.length = 0;
  fit.size({ width: 144, height: 26 });
  assert.deepEqual(fit.runs, [], "150 px already holds it: no write");
  const gone = await render({ mod: false });
  gone.size({ width: 0, height: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(gone.runs)), [["layout.resize", { id: "tg-git-buttons", px: 0 }]], "nothing shown: no gap left");
  // D19: the row meter's call decides how they show.
  const roomed = async (room) => {
    const r = await (async () => { sharedRoom = room; try { return await render(); } finally { sharedRoom = undefined; } })();
    return r.texts;
  };
  assert.deepEqual(await roomed("icons"), [], "icons only: names stay in the tooltips");
  assert.deepEqual(await roomed("labels"), ["Changes", "Git"]);
  const hidden = await (async () => { sharedRoom = "hidden"; try { return await render(); } finally { sharedRoom = undefined; } })();
  assert.deepEqual(hidden.texts, []);
  const narrow = structuredClone(added);
  findNode(narrow, "tg-git-buttons").size = { px: 0 };
  assert.deepEqual(JSON.parse(JSON.stringify((await render({ tree: narrow })).runs)), [["layout.resize", { id: "tg-git-buttons", px: 150 }]],
    "herdr-git back: room first, then measured");
});

test("toolkit-layout: the layout on screen is neither rebuilt nor removed", (t) => {
  const { kit, write, read } = fixture(t);
  fs.cpSync(new URL("../features/machine-login/", import.meta.url), path.join(kit.source, "features", "machine-login"), { recursive: true });
  write("layouts/main.json", WINDOWS("main.json"));
  kit.install(["terminal-grid", "toolkit-layout"]);
  kit.appState = () => ({ version: "0.1.20", running: true, layout: "koboolean-toolkit" });
  const tree = read("layouts/koboolean-toolkit.json");
  assert.throws(() => kit.install(["toolkit-layout"], { rebuild: true }), /shown now/);
  assert.throws(() => kit.uninstall(["toolkit-layout"]), /shown now/);
  assert.deepEqual(read("layouts/koboolean-toolkit.json"), tree);
  assert.throws(() => kit.uninstall(["terminal-grid"]), /toolkit-layout/);
});

// ---- D9: picking a target outside the Grid leaves it ------------------------------------------------

test("Grid: a space, tab or agent picked elsewhere leaves the Grid; cells, re-picks and other changes don't", async () => {
  const grid = gridHarness();
  grid.tree = setIntegratedMode(installGrid(original), normalize(), true, 13);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  await show({ space: "s1", tab: "t1", pane: "p1", terminal: "a1" });
  assert.equal(grid.active(), true);
  await show({ space: "s1", tab: "t1", pane: "p1", terminal: "a1" });                // re-render, same selection
  await show({ space: "s9", tab: "t9", pane: null, terminal: "cell-terminal" });     // a Grid cell took focus
  assert.equal(grid.active(), true, "cells and unchanged selections keep the Grid");
  await show({ space: "s2", tab: "t2", pane: "p2", terminal: "a2" });                // picked in the sidebar or tab bar
  assert.equal(grid.active(), false, "the picked tab shows");
  assert.ok(findNode(grid.tree, "tg-grid-content"), "the Grid stays in the layout for next time");
  await show({ space: "s3", tab: "t3", pane: "p3", terminal: "a3" });                // normal mode: nothing to do
  assert.equal(grid.active(), false);
});

test("Grid (D9-1): re-picking the agent already shown leaves the Grid; a closed cell or a moment without focus doesn't", async () => {
  // As Herdr 0.1.20 reports it (seen on Windows): picking the shown agent again keeps the space and tab
  // and moves the keyboard from a Grid cell (no pane) to that agent's pane. Re-picking the shown space
  // moves nothing at all, so it has no signal.
  const grid = gridHarness();
  grid.tree = setIntegratedMode(installGrid(original), normalize(), true, 13);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  const cell = { space: "s1", tab: "tab1", pane: null, terminal: "t1" };          // a Grid cell has the keyboard
  const agentPane = { space: "s1", tab: "tab1", pane: "p-agent", terminal: "a1" };
  await show(agentPane);                                                          // the keyboard on the shown tab's pane already
  await show(agentPane);
  await show(null);                                                               // a moment without focus
  await show(agentPane);
  assert.equal(grid.active(), true, "a moment without focus is never read as a pick (D16)");
  await show(cell);
  await show(cell);
  assert.equal(grid.active(), true, "a cell taking focus and re-renders keep the Grid");
  await show(cell);
  await show(agentPane);                                                          // the shown agent picked again
  assert.equal(grid.active(), false, "re-picking the shown agent shows its tab");
  await show(cell);
  await show(agentPane);
  assert.equal(grid.active(), false, "normal mode: nothing to leave");

  const closed = gridHarness();
  closed.tree = setIntegratedMode(installGrid(original), normalize(), true, 13);
  const bar2 = closed.bar();
  const cx2 = { ...asyncCx(closed.clock), timer: { after: (_ms, fn) => fn(cx2), every() {} }, spawn: (fn) => fn(cx2) };
  const show2 = async (focus) => { closed.focus = focus; bar2.render(cx2); await settled(); await settled(); };
  await show2({ space: "s1", tab: "tab1", pane: null, terminal: "gone" });        // its terminal ended since
  await show2(agentPane);
  assert.equal(closed.active(), true, "focus falling back from a closed cell is not a pick");
});

test("--force only lets a hand-edited Toolkit layout go: every other protection stays", (t) => {
  const { kit, write, read, exists } = fixture(t);
  fs.cpSync(new URL("../features/machine-login/", import.meta.url), path.join(kit.source, "features", "machine-login"), { recursive: true });
  write("layouts/main.json", WINDOWS("main.json"));
  kit.force = true;
  // A koboolean-toolkit.json the Toolkit didn't make is never taken over.
  write("layouts/koboolean-toolkit.json", { id: "mine", type: "row", children: [] });
  assert.throws(() => kit.install(["terminal-grid", "toolkit-layout"]), /wasn't made by the Toolkit/);
  assert.deepEqual(read("layouts/koboolean-toolkit.json"), { id: "mine", type: "row", children: [] });
  fs.rmSync(path.join(kit.home, "layouts", "koboolean-toolkit.json"));
  kit.install(["terminal-grid", "toolkit-layout"]);
  // The layout on screen: neither rebuilt nor removed, with --force or not.
  kit.appState = () => ({ version: "0.1.20", running: true, layout: "koboolean-toolkit" });
  assert.throws(() => kit.install(["toolkit-layout"], { rebuild: true }), /shown now/);
  assert.throws(() => kit.uninstall(["toolkit-layout"]), /shown now/);
  assert.ok(exists("layouts/koboolean-toolkit.json"));
  // Herdr's own layouts are never docked into; a Mod file the person edited is never overwritten.
  assert.throws(() => kit.install(["usage-bar"], { dock: "main" }), /main/);
  kit.appState = () => ({ version: "0.1.20", running: true, layout: "git-tools" });
  fs.appendFileSync(path.join(kit.home, "mods", "terminal-grid", "core.js"), "\n// my change\n");
  fs.appendFileSync(path.join(kit.source, "features", "terminal-grid", "mods", "terminal-grid", "core.js"), "\n// a new version\n");
  assert.throws(() => kit.install(["terminal-grid"]), /core\.js/);
  // What --force is for: a hand-edited Toolkit layout, removed after a backup.
  const file = path.join(kit.home, "layouts", "koboolean-toolkit.json");
  const edited = read("layouts/koboolean-toolkit.json");
  findNode(edited, "sidebar-lists").children.push({ id: "mine", type: "block", content: { mod: "files" } });
  fs.writeFileSync(file, JSON.stringify(edited));
  kit.force = false;
  assert.throws(() => kit.uninstall(["toolkit-layout"]), /changed by hand/);
  kit.force = true;
  kit.backedUp = null;
  kit.uninstall(["toolkit-layout"]);
  assert.equal(exists("layouts/koboolean-toolkit.json"), false);
  const backup = kit.manifest().backups.map((rel) => path.join(kit.home, rel, "layouts", "koboolean-toolkit.json")).find((f) => fs.existsSync(f) && fs.readFileSync(f, "utf8").includes('"mine"'));
  assert.ok(backup, "the hand-edited file is in a backup");
});

test("machine login Mod: in a sidebar folded to a rail each machine is its button alone, still logging in", async () => {
  const h = loginHarness();
  const view = h.view(); await h.settle();
  assert.ok(h.render(view).includes("Login required"));
  view.narrow = true;                                   // the block reported a narrow width
  const texts = h.render(view);
  assert.equal(texts.includes("Login required") || texts.includes("m3-max"), false, "no text to cut off");
  view.login(h.row(view), h.cx); await h.settle();
  assert.equal(h.named("tab.new").length, 1);
});

test("Usage Bar: a popup in its own module scope shows what the bar checked, and the bar what the popup checked (D13)", async () => {
  // Seen on Windows: the details popup ran with neither the bar's module state nor its localStorage, so it
  // said "Not checked yet" for services the bar had checked and showed a value the bar had long replaced.
  // Here the popup is a second load of the Mod (its own `states`, its own storage); only shared state is common.
  const a = await claudeAcross();
  a.reply.codex = () => ({ status: "missing" });
  a.clock.now += 6 * 60_000; await a.bar.tick(); await settled(); await settled();   // codex checked by the bar
  const b = usageHarness();
  b.sharedState = a.sharedState;
  b.clock.now = a.clock.now;
  b.store.set("koboolean-usage:v1:claude", JSON.stringify({ at: a.clock.now - 3 * 3600_000, windows: [{ usedPercent: 74, minutes: 10080, resetsAt: null }] }));
  b.reply.claude = a.reply.claude; b.reply.codex = () => ({ status: "timeout" }); b.reply.gemini = a.reply.gemini;
  const popup = b.copy({ role: "details" });
  const shown = () => b.shown(popup);
  const percents = () => shown().filter((text) => /^\d+%\*?$/.test(text)).slice(0, 2);
  assert.deepEqual(percents(), a.claude(), "the bar's values, not the popup's own old cache");
  assert.deepEqual(a.claude(), ["40%", "60%"]);
  assert.ok(shown().includes("Not installed"), "codex as the bar checked it");
  assert.ok(!shown().includes("Not checked yet"), "nothing the bar checked is shown as unchecked");
  assert.ok(!shown().some((text) => text.startsWith("74%")));

  // The popup's refresh: newer values and a failed check reach the bar the same way.
  a.local = { at: a.clock.now, five: 13, week: 61 };
  b.clock.now += 5_000;
  b.click(popup, "kb-usage-details-refresh"); await settled(); await settled();
  assert.deepEqual(percents(), ["13%", "61%"]);
  assert.deepEqual(a.claude(), ["13%", "61%"], "the bar shows what the popup's refresh brought in");
  const barTexts = a.shown(a.bar);
  assert.ok(barTexts.includes("Request timed out") && !barTexts.includes("Not installed"), "a failed check stays a failure in the bar, never Not installed");

  // An older answer never replaces a newer published one.
  const before = JSON.stringify(a.sharedState.get("koboolean-usage.states"));
  const stale = usageHarness();
  stale.sharedState = a.sharedState;
  stale.clock.now = b.clock.now - 120_000;   // a copy whose answer is two minutes older
  stale.reply.claude = () => ({ status: "ok", at: stale.clock.now - 60_000, account: "acct-a", windows: [{ usedPercent: 99, minutes: 300, resetsAt: null }] });
  const old = stale.copy();
  await old.tick(); await settled(); await settled();
  assert.equal(JSON.stringify(a.sharedState.get("koboolean-usage.states")), before);
  assert.deepEqual(percents(), ["13%", "61%"]);
});

test("Usage Bar: what the popup's refresh brings in redraws the bar too, so both show the same values (D12)", async () => {
  const u = await claudeAcross();
  const details = u.copy({ role: "details" });
  let barDrawn = 0;
  u.bar.cx.notify = () => { barDrawn++; };
  // Herdr redraws every Mod when shared state changes: count that as the bar being drawn.
  const set = u.sharedState.set.bind(u.sharedState);
  u.sharedState.set = (key, value) => { if (key !== "koboolean-usage.view") barDrawn++; return set(key, value); };
  const bar = () => u.claude();
  const popup = () => u.shown(details).filter((text) => /^\d+%\*?$/.test(text)).slice(0, 2);
  assert.deepEqual(bar(), popup(), "the same at first");
  // New values arrive; the popup's own refresh fetches them before the bar's next minute.
  u.local = { at: u.clock.now, five: 13, week: 61 };
  u.clock.now += 5_000;
  barDrawn = 0;
  u.click(details, "kb-usage-details-refresh"); await settled(); await settled();
  assert.deepEqual(popup(), ["13%", "61%"]);
  assert.ok(barDrawn > 0, "the bar is redrawn, not left on the old values");
  assert.deepEqual(bar(), popup());
  // The same for a remote cache read by the popup's refresh, and for a per-service refresh.
  u.remote("m3-max", { at: u.clock.now + 30_000, five: 20 });
  u.clock.now += 5_000; barDrawn = 0;
  u.click(details, "kb-usage-refresh-claude"); await settled(); await settled();
  assert.deepEqual(popup(), ["20%", "70%"]);
  assert.ok(barDrawn > 0);
  assert.deepEqual(bar(), popup());
  // The bar's own runs still redraw only through its own notify (no shared-state write each minute).
  const writes = [];
  u.sharedState.set = (key, value) => { writes.push(key); return set(key, value); };
  await u.round();
  assert.deepEqual(writes.filter((key) => key !== "koboolean-usage.view"), []);
});

// ---- D20: several Claude Code sessions on one computer --------------------------------------------
// Every session's statusLine writes the one cache, and Claude Code also runs it when a session only
// redraws (a resize), handing over that session's last rate_limits, possibly hours old.

const RESET = { five: Math.floor(Date.now() / 1000) + 7_200, week: Math.floor(Date.now() / 1000) + 3 * 86_400 };
const sessionPayload = (session, five, week, { fiveReset = RESET.five, weekReset = RESET.week } = {}) => JSON.stringify({
  session_id: session, rate_limits: {
    ...(five !== null && { five_hour: { used_percentage: five, resets_at: fiveReset } }),
    ...(week !== null && { seven_day: { used_percentage: week, resets_at: weekReset } }) } });
const cacheOf = (c) => JSON.parse(fs.readFileSync(path.join(c.home, "mods", "usage-bar", ".claude-quota.json"), "utf8"));
const percents = (c) => Object.fromEntries(cacheOf(c).windows.map((w) => [w.minutes, w.usedPercent]));
const tick = () => new Promise((resolve) => setTimeout(resolve, 15));

test("D20: an idle session's redraw with its old values never overwrites newer usage", async (t) => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  c.run(["claude-statusline"], sessionPayload("active", 45, 82)); await tick();  // the session in use
  c.run(["claude-statusline"], sessionPayload("active", 46, 82)); await tick();  // its next reply
  c.run(["claude-statusline"], sessionPayload("idle", 7, 75)); await tick();     // first seen: when it came is unknown
  assert.deepEqual(percents(c), { 300: 46, 10080: 82 }, "a session seen for the first time doesn't replace what is shown");
  for (let i = 0; i < 3; i++) { c.run(["claude-statusline"], sessionPayload("idle", 7, 75)); await tick(); }  // redraws
  assert.deepEqual(percents(c), { 300: 46, 10080: 82 }, "the same old values again are no news");
  c.run(["claude-statusline"], sessionPayload("active", 47, 82)); await tick();
  assert.deepEqual(percents(c), { 300: 47, 10080: 82 }, "real increases apply");
  c.run(["claude-statusline"], sessionPayload("idle", 9, 76)); await tick();     // the idle session replied: new values
  assert.deepEqual(percents(c), { 300: 9, 10080: 76 }, "a session's new values apply at once, lower or not (no max, no monotonic rule)");
  c.run(["claude-statusline"], sessionPayload("active", 2, 76, { fiveReset: RESET.five + 18_000 })); await tick();  // a new 5-hour window
  assert.deepEqual(percents(c), { 300: 2, 10080: 76 }, "a reset shows");
});

test("D20: windows are fresh on their own; a missing window is kept, not refreshed", async (t) => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  c.run(["claude-statusline"], sessionPayload("a", 40, 60)); await tick();
  c.run(["claude-statusline"], sessionPayload("b", 40, 60)); await tick();       // b first seen
  c.run(["claude-statusline"], sessionPayload("b", 41, 60)); await tick();       // only 5h moved in b
  c.run(["claude-statusline"], sessionPayload("a", 40, 61)); await tick();       // a: 5h repeated (old), 7d new
  assert.deepEqual(percents(c), { 300: 41, 10080: 61 }, "a's repeated 5h doesn't come back over b's newer 5h");
  c.run(["claude-statusline"], sessionPayload("c", null, 61)); await tick();     // 7d only, first seen
  c.run(["claude-statusline"], sessionPayload("c", null, 62)); await tick();     // then it moves
  assert.deepEqual(percents(c), { 300: 41, 10080: 62 });
});

test("D20: several statusLines at once keep every session's record and the newest values", async (t) => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  const collect = path.join(c.home, "mods", "usage-bar", "collect.mjs");
  const { spawn } = await import("node:child_process");
  const one = (input) => new Promise((resolve) => {
    const child = spawn(process.execPath, [collect, "claude-statusline"], { env: c.env, stdio: ["pipe", "ignore", "ignore"] });
    child.on("close", resolve); child.stdin.end(input);
  });
  await Promise.all(Array.from({ length: 8 }, (_, i) => one(sessionPayload(`s${i}`, 10 + i, 50))));   // a redraw of every session
  const cache = cacheOf(c);
  assert.equal(Object.keys(cache.sessions ?? {}).length, 8, "no session's record is lost to another's write");
  // Every one of them repeating its values now changes nothing.
  const before = JSON.stringify(cache.windows);
  await Promise.all(Array.from({ length: 8 }, (_, i) => one(sessionPayload(`s${i}`, 10 + i, 50))));
  assert.equal(JSON.stringify(cacheOf(c).windows), before);
});

test("D20: observeClaude — old caches, missing ids, pruning, no needless writes", async () => {
  const { observeClaude } = await import("../features/koboolean-usage/mods/usage-bar/protocol.mjs");
  const now = 2_000_000_000_000, r5 = now / 1000 + 3600, r7 = now / 1000 + 86_400;
  const w = (five, week) => [{ usedPercent: five, minutes: 300, resetsAt: r5 }, { usedPercent: week, minutes: 10080, resetsAt: r7 }];
  // A cache from before D20 keeps its values, each window at the cache's time; nothing is reset.
  const old = { at: now - 60_000, windows: w(46, 82) };
  const first = observeClaude(old, w(46, 82), "s1", now);
  assert.deepEqual(first.windows.map((x) => [x.usedPercent, x.at]), [[46, now - 60_000], [82, now - 60_000]], "kept as they were, with their time");
  const idle = observeClaude(old, w(7, 75), "idle", now);
  assert.deepEqual(idle.windows.map((x) => x.usedPercent), [46, 82], "a session's first payload has no known time: it never replaces");
  assert.deepEqual(observeClaude({ windows: [] }, w(7, 75), "idle", now).windows.map((x) => [x.usedPercent, x.at]), [[7, 0], [75, 0]], "it only fills what nothing else has");
  const moved = observeClaude(idle, w(8, 75), "idle", now + 1_000);
  assert.deepEqual(moved.windows.map((x) => x.usedPercent), [8, 82], "its next change counts from then (5h); its unchanged 7d still doesn't");
  // Repeats change nothing a reader sees and write nothing (within the hour).
  assert.equal(observeClaude(first, w(46, 82), "s1", now + 5_000), null);
  // No session id: like before D20, every payload is new.
  assert.deepEqual(observeClaude(first, w(7, 75), undefined, now + 1).windows.map((x) => x.usedPercent), [7, 75]);
  assert.equal(Object.keys(observeClaude(first, w(7, 75), "../../x", now + 1).sessions).includes("../../x"), false, "an odd id isn't stored");
  // Bounded: a week's silence or beyond 32 sessions goes.
  let cache = first;
  for (let i = 0; i < 40; i++) cache = observeClaude(cache, w(46, 82), `t${i}`, now + i) ?? cache;
  assert.equal(Object.keys(cache.sessions).length, 32);
  const later = observeClaude(cache, w(47, 82), "new", now + 8 * 86_400_000);
  assert.deepEqual(Object.keys(later.sessions), ["new"], "everyone silent for a week is dropped");
  // Expired windows go; a reset window comes in fresh.
  const afterReset = observeClaude(first, [{ usedPercent: 1, minutes: 300, resetsAt: r5 + 18_000 }], "s1", r5 * 1000 + 1);
  assert.deepEqual(afterReset.windows.map((x) => [x.minutes, x.usedPercent]), [[300, 1], [10080, 82]]);
});

test("D20: the collector reports windows by their own time, and an account change still hides older ones", async (t) => {
  const c = claudeFixture(t, {});
  c.kit.linkClaude({ env: c.env });
  const bin = c.env.PATH.split(path.delimiter)[0];
  const signIn = (email) => {
    const auth = { loggedIn: true, authMethod: "claude.ai", orgId: "org-1", email };
    if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@echo ${JSON.stringify(auth)}\r\n`);
    else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\necho '${JSON.stringify(auth)}'\n`, { mode: 0o755 });
  };
  signIn("a@example.com");
  c.run(["claude-statusline"], sessionPayload("a", 40, 60)); await tick();
  assert.deepEqual(JSON.parse(c.run(["claude"]).stdout).windows.map((x) => x.usedPercent), [40, 60]);
  signIn("b@example.com");
  assert.equal(JSON.parse(c.run(["claude"]).stdout).status, "waiting", "the other account's windows aren't shown");
  await tick();
  c.run(["claude-statusline"], sessionPayload("b1", 4, null)); await tick();     // the new account's session, first seen
  assert.equal(JSON.parse(c.run(["claude"]).stdout).status, "waiting", "no time known for it yet");
  c.run(["claude-statusline"], sessionPayload("b1", 5, null)); await tick();     // its next reply moves it
  const ok = JSON.parse(c.run(["claude"]).stdout);
  assert.deepEqual(ok.windows.map((x) => [x.minutes, x.usedPercent]), [[300, 5]], "its own window, not the earlier account's 7d");
  // Repeats of a's old session don't come back for b either.
  c.run(["claude-statusline"], sessionPayload("a", 40, 60)); await tick();
  assert.deepEqual(JSON.parse(c.run(["claude"]).stdout).windows.map((x) => [x.minutes, x.usedPercent]), [[300, 5]]);
});

// ---- D21: herdr-git's branch widget in the Toolkit layout ------------------------------------------

test("D21: what gives way as the top row narrows: Git labels, the widget's width, the widget, the Git buttons, the mode buttons", () => {
  const { topRoom, TOP_SIZES } = gridIntegration;
  const at = (row) => topRoom(row, { buttons: false, panels: 2, git: 1, widget: true });
  // macOS (no window buttons), Files and Changes shown: 45 + 2 × 80 px kept for Herdr's tab bar.
  const seq = [1200, 720, 650, 610, 500, 310, 280, 240].map((row) => { const r = at(row); return [r.git, r.widget, r.bar]; });
  assert.deepEqual(seq, [
    ["labels", TOP_SIZES.widget, 60], ["icons", TOP_SIZES.widget, 60], ["icons", TOP_SIZES.widgetSmall, 60],
    ["icons", TOP_SIZES.widgetSmall, 60], ["icons", 0, 60], ["icons", 0, 60], ["hidden", 0, 60], ["hidden", 0, 0]]);
  let last = Infinity;
  for (let row = 1400; row >= 200; row -= 5) {
    const r = at(row), left = row - 205 - r.bar;
    if (r.widget) assert.ok(left - r.gitPx - r.widget >= 160, `row ${row}: the tabs keep 160 px beside the widget`);
    const rank = r.bar + r.gitPx + r.widget;
    assert.ok(rank <= last, `row ${row}: narrowing never gives anything back`);
    last = rank;
  }
  assert.equal(topRoom(1200, { buttons: false, panels: 2, git: 1 }).widget, undefined, "no widget: as before (D19)");
});

test("D21: the row meter sizes the shown branch widget, only when that changes; a hidden one is left alone", () => {
  const added = gridIntegration.addGitPanels(installGrid(gridIntegration.toolkitBase(), "x"), gitSourceOf(WINDOWS("git-tools.pre-dock.json"))).tree;
  const shown = structuredClone(added);
  delete findNode(shown, "git-vcs-widget").hidden;
  const meter = (tree) => {
    const runs = [], store = {};
    const element = new Proxy({}, { get: () => () => element });
    const View = loadMod("../features/terminal-grid/mods/terminal-grid/main.js", {
      ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
      View: class {}, Button: { new: () => element }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
      props: () => ({ role: "measure", axis: "row" }), theme: () => ({}), checking: () => false, layout: () => tree,
      shared: (key) => key === "workspace.panels" ? ["files", "changes"] : store[key] ?? null, setShared: (key, value) => { store[key] = value; },
      settings: () => ({ zoom: 1 }), appWindow: () => ({ platform: "macos", buttons: false }), appHome: () => "/h",
      readTextFile: () => Promise.resolve(null), run: (name, args) => runs.push([name, args]),
    });
    const view = new View();
    view.init({}, { notify() {}, timer: { every() {}, after() {} }, spawn() {} });
    return { view, runs };
  };
  const wide = meter(shown); wide.view.measureRow(1400);
  assert.deepEqual(wide.runs, [], "240 px already: nothing written");
  const mid = meter(shown); mid.view.measureRow(650);
  assert.deepEqual(JSON.parse(JSON.stringify(mid.runs)), [["layout.resize", { id: "git-vcs-widget", px: 140 }]]);
  const small = meter(shown); small.view.measureRow(450);
  assert.deepEqual(JSON.parse(JSON.stringify(small.runs)), [["layout.resize", { id: "git-vcs-widget", px: 0 }]]);
  const hidden = meter(added); hidden.view.measureRow(450);
  assert.equal(hidden.runs.some(([, args]) => args.id === "git-vcs-widget"), false, "without herdr-git it stays as it is");
});

test("D21: update adds only the branch widget to a Toolkit layout that has herdr-git's panels, once; it goes and comes with herdr-git", (t) => {
  const gitTools = structuredClone(WINDOWS("git-tools.pre-dock.json"));
  const s = standalone(t, { git: gitTools });
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "mod.json"), "{}");
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "main.js"), "// herdr-git\n");
  assert.equal(s.run("install", "all").status, 0);
  const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
  const ids = (tree) => findNode(tree, "toolkit-top").children.map((c) => c.id);
  let tree = s.read("layouts/koboolean-toolkit.json");
  const widget = findNode(tree, "git-vcs-widget");
  assert.deepEqual(widget.content, { mod: "git-tools", props: { view: "vcs-widget" } }, "herdr-git's own public view");
  assert.equal(widget.hidden, true, "authored hidden: shown by the Grid Mod while herdr-git's Mod is there");
  assert.ok(ids(tree).indexOf("git-vcs-widget") === ids(tree).indexOf("tg-git-buttons") - 1, "just before the Git buttons");
  // A layout from before D21: its panels, no widget. The update adds the widget only.
  findNode(tree, "toolkit-top").children = findNode(tree, "toolkit-top").children.filter((c) => c.id !== "git-vcs-widget");
  findNode(tree, "sidebar").size = { px: 300 };          // something the person set: kept
  fs.writeFileSync(file, JSON.stringify(tree));
  const keys = s.read("keys.json"), gitFile = s.snapshot()["git-tools.json"];
  const dirs = () => fs.readdirSync(path.join(s.home, "herdr-koboolean-toolkit", "backups")).length;
  const backupsBefore = dirs();
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /branch widget/);
  tree = s.read("layouts/koboolean-toolkit.json");
  assert.ok(findNode(tree, "git-vcs-widget"));
  assert.deepEqual(findNode(tree, "sidebar").size, { px: 300 });
  assert.ok(dirs() > backupsBefore, "backed up first");
  assert.deepEqual(s.read("keys.json"), keys);
  assert.equal(s.snapshot()["git-tools.json"], gitFile, "herdr-git's layout untouched");
  const once = s.snapshot();
  assert.equal(s.run("update", "all").status, 0);
  assert.deepEqual(s.snapshot(), once, "a repeat changes nothing");
  // herdr-git gone: the widget goes with its panels, no gap; back: it comes back.
  fs.rmSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  assert.equal(s.run("update", "all").status, 0);
  assert.equal(findNode(s.read("layouts/koboolean-toolkit.json"), "git-vcs-widget"), null);
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "mod.json"), "{}");
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "main.js"), "// herdr-git\n");
  assert.equal(s.run("update", "all").status, 0);
  tree = s.read("layouts/koboolean-toolkit.json");
  assert.equal(JSON.stringify(tree).split('"git-vcs-widget"').length - 1, 1, "back, once");
  // Still the Toolkit's own layout: removable without --force.
  r = s.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
});
