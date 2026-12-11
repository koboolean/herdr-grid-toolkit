import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { installGrid, removeGrid, applyIntegratedGrid, setIntegratedMode, gridActive } from "../grid-toolkit/mods/terminal-grid/integration.js";
import { assign, cellAt, closeCell, findNode, gridChildren, normalize, gridFont, reconcile, setPreset } from "../grid-toolkit/mods/terminal-grid/core.js";
import { Toolkit, installerCommand, linkedCollector, modReferences, parseArgs, undockUsage, removeUsageSlot, shapeKey, galleryFiles, galleryLayout } from "../install.mjs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as gridCore from "../grid-toolkit/mods/terminal-grid/core.js";
import * as gridIntegration from "../grid-toolkit/mods/terminal-grid/integration.js";
import * as i18nModule from "../shared/i18n/index.js";
import * as loginModule from "../grid-toolkit/mods/machine-login/login.js";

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
const project = "herdr-grid-toolkit";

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
  const main = fs.readFileSync(new URL("../grid-toolkit/mods/terminal-grid/main.js", import.meta.url), "utf8");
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
  const harness = { tree: installGrid(original), writes: [], plan: [], notices: [], focused: [], overlays: [], closed: [], runs: [], shares: [], saved: true, clock };
  const element = new Proxy({}, { get: () => () => element });
  const bindings = {
    ...gridCore, ...gridIntegration,
    Date: { now: () => clock.now }, JSON, Number, Object, Math, String, Array, Promise, Error,
    View: class {}, Button: { new: () => element }, h_flex: () => element, svg: () => element,
    props: () => ({ role: "bar", integrated: true }), theme: () => ({}), checking: () => false,
    layout: () => harness.tree,
    shared: key => key === "layout" ? gridIntegration.GIT_LAYOUT : key === gridCore.STATE_KEY ? (harness.saved ? harness.state ?? state : null) : key === "terminal-grid.focus-empty" ? harness.emptyAsk ?? null : key === "terminal-grid.cell-menu" ? harness.menu ?? null : key === gridCore.PROFILES_KEY ? harness.profiles ?? null
      : key === "terminal-grid.chat" ? harness.chat ?? null : key === "terminal-grid.show-chat" ? harness.showChat ?? null : null,
    openOverlay: (overlay) => harness.overlays.push(overlay),
    closeOverlay: (id) => harness.closed.push(id),
    setShared: (key, value) => {
      harness.shares.push(value === null ? `${key}=null` : key);
      if (key === "terminal-grid.focus" && value?.address) harness.focused.push(value.address);
      if (key === "terminal-grid.focus-empty") harness.emptyAsk = value;
      if (key === "terminal-grid.cell-menu") harness.menu = value;
      if (key === gridCore.PROFILES_KEY) harness.profiles = value;
      if (key === "terminal-grid.show-chat") harness.showChat = value;
    },
    notify: notice => harness.notices.push(notice), run: (name, args) => { harness.runs.push([name, args]); },
    spaces: () => harness.spaces ?? [{ id: shell.space, tabs: [{ id: shell.tab }] }, { id: ref(2).space, tabs: [{ id: ref(2).tab }] }],
    panes: () => harness.panes ?? [{ terminal: shell.address, pane: shell.pane, tab: shell.tab }, { terminal: ref(2).address, pane: ref(2).pane, tab: ref(2).tab }],
    terminals: () => harness.terminals ?? [],
    machines: () => [],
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
  const Grid = loadMod("../grid-toolkit/mods/terminal-grid/main.js", bindings);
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

test("D55: normal mode reached without the Grid's own leave gets its normal font back, once; a font changed since is kept", async () => {
  const grid = gridHarness();
  grid.tree.font_size = 16.8;
  const bar = grid.bar();
  const cx = asyncCx(grid.clock);
  cx.timer = { after: (_ms, fn) => fn(cx), every() {} };
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const marks = () => findNode(grid.tree, "tg-grid-toolbar").content.props;
  await bar.command("enter", cx);
  const gridFont = grid.tree.font_size;
  assert.ok(grid.active());
  assert.deepEqual([marks().normalFont, marks().gridFont], [16.8, gridFont]);
  // Entered and left the usual way: font back, no marks, nothing more to do.
  await bar.command("leave", cx);
  assert.equal(grid.tree.font_size, 16.8);
  assert.equal(gridIntegration.leftGridFont(grid.tree), null);
  // A layout.select (or a saved click) shows normal mode, the Grid's font still in the layout.
  await bar.command("enter", cx);
  assert.equal(grid.tree.font_size, gridFont, "the Grid's own font again on re-entry");
  findNode(grid.tree, "tg-git-terminal-mode").active = "main";
  const writes = grid.writes.length;
  bar.bar(cx); await flush();
  assert.equal(grid.tree.font_size, 16.8, "the normal font back");
  assert.equal(Object.hasOwn(marks(), "normalFont") || Object.hasOwn(marks(), "gridFont"), false);
  assert.equal(grid.writes.length, writes + 1);
  grid.clock.now += 60_000;
  bar.bar(cx); bar.bar(cx); await flush();
  assert.equal(grid.writes.length, writes + 1, "restored once, never again");
  // The font changed in normal mode since (Herdr's text size): the person's, kept; only the marks go.
  await bar.command("enter", cx);
  findNode(grid.tree, "tg-git-terminal-mode").active = "main";
  grid.tree.font_size = 18;
  grid.clock.now += 60_000;
  bar.bar(cx); await flush();
  assert.equal(grid.tree.font_size, 18);
  assert.equal(Object.hasOwn(marks(), "normalFont"), false);
  // Herdr's f32 copy of the Grid's font is still the Grid's font; a layout from before D55 (no gridFont)
  // gets its font back; a layout with no normal font loses the Grid's.
  const left = structuredClone(grid.tree);
  Object.assign(findNode(left, "tg-grid-toolbar").content.props, { normalFont: 12, gridFont: 13.6 });
  left.font_size = Math.fround(13.6);
  assert.equal(gridIntegration.leftGridFont(left).font_size, 12);
  delete findNode(left, "tg-grid-toolbar").content.props.gridFont;
  left.font_size = 11;
  assert.equal(gridIntegration.leftGridFont(left).font_size, 12);
  findNode(left, "tg-grid-toolbar").content.props.normalFont = null;
  assert.equal(Object.hasOwn(gridIntegration.leftGridFont(left), "font_size"), false);
  // In Grid mode nothing is touched.
  findNode(left, "tg-git-terminal-mode").active = "tg-grid";
  assert.equal(gridIntegration.leftGridFont(left), null);
});

test("applyIntegratedGrid returns null instead of throwing when the grid node is gone", () => {
  const installed = installGrid(original);
  const broken = structuredClone(installed);
  const stack = findNode(broken, "tg-git-terminal-mode");
  stack.children = stack.children.filter((child) => child.id !== "tg-grid");
  assert.equal(applyIntegratedGrid(broken, assign(normalize(), 0, ref(1))), null);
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
  const Grid = loadMod("../grid-toolkit/mods/terminal-grid/main.js", bindings);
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
const { CATALOGS, translate, resolveLanguage, createI18n, LANGUAGE_KEY } = i18nModule;
const placeholders = (value) => new Set([...(typeof value === "string" ? [value] : Object.values(value))
  .flatMap((text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))]);
const sourceOf = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const MOD_SOURCES = ["../grid-toolkit/mods/terminal-grid/main.js", "../grid-toolkit/mods/terminal-grid/integration.js",
  "../grid-toolkit/mods/machine-login/main.js", "../grid-toolkit/mods/machine-login/login.js", "../install.mjs"];

test("D69: every installer message that names the layout shortcut names it for Linux too", () => {
  for (const [lang, catalog] of Object.entries(CATALOGS)) {
    const named = Object.entries(catalog).filter(([key, text]) => key.startsWith("installer.") && typeof text === "string" && text.includes("Ctrl+Shift+L"));
    assert.ok(named.length >= 4, `${lang}: ${named.length}`);
    for (const [key, text] of named) assert.match(text, /Linux/, `${lang} ${key}`);
  }
});

test("i18n: Korean has exactly the English keys with the same placeholders", () => {
  const en = Object.keys(CATALOGS.en).sort(), ko = Object.keys(CATALOGS.ko).sort();
  assert.deepEqual(ko, en, "same keys");
  for (const key of en) {
    assert.deepEqual([...placeholders(CATALOGS.ko[key])].sort(), [...placeholders(CATALOGS.en[key])].sort(), key);
    for (const value of [CATALOGS.en[key], CATALOGS.ko[key]]) {
      for (const text of typeof value === "string" ? [value] : Object.values(value)) assert.ok(text.trim(), `${key} is empty`);
    }
  }
  assert.ok(en.length > 100, `catalog size ${en.length}`);
});

test("i18n: every key the code uses exists, and feature code has no hard-coded Korean", () => {
  const used = new Set();
  for (const rel of MOD_SOURCES) {
    const source = sourceOf(rel);
    for (const m of source.matchAll(/\b(?:tx|t|fail|translate\([^,]+,)\(?\s*"((?:common|settings|grid|installer|machineLogin)\.[\w.]+)"/g)) used.add(m[1]);
    for (const m of source.matchAll(/"((?:grid|installer|common|settings|machineLogin)\.[\w.]+)"/g)) used.add(m[1]);
    const code = source.split("\n").filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.equal(/[가-힣]/.test(code.replace(/"[^"\n]*한국어[^"\n]*"/g, "")), false, `${rel} has Korean text outside the catalog`);
  }
  // Keys built at run time.
  for (const held of ["invalid", "write", "reference"]) used.add(`installer.usage.held.${held}`);
  for (const code of ["gitToolsArea", "gitToolsId", "gitToolsChanged"]) used.add(`installer.error.${code}`);
  for (const state of ["required", "running", "unknown"]) used.add(`machineLogin.status.${state}`);
  const missing = [...used].filter((key) => !Object.hasOwn(CATALOGS.en, key) && !/\.(json|js|mjs)$/.test(key));
  assert.deepEqual(missing, []);
  // Nothing left over from removed features (D22: the Usage Bar's texts went with it).
  const prefixes = ["grid.", "machineLogin."];   // the Mods compose some of theirs (`grid.mode.${...}`)
  const unused = Object.keys(CATALOGS.en).filter((key) => !used.has(key) && !prefixes.some((prefix) => key.startsWith(prefix)));
  assert.deepEqual(unused, [], "catalog keys no code uses");
  assert.deepEqual(Object.keys(CATALOGS.en).filter((key) => /^(usage|time)\./.test(key)), []);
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

function renderTexts(file, role, sharedState, extra = {}, overrides = {}) {
  const texts = [];
  const clicks = {};
  const buttons = {};   // a Button's own on_click (clicks also takes later div clicks under the last Button's id)
  const calls = [];
  let lastId = null;
  const element = new Proxy({}, { get: (_t, name) => (...args) => {
    calls.push([name, ...args]);
    if (["child", "tooltip", "accessibility_label"].includes(name) && typeof args[0] === "string") texts.push(args[0]);
    if (name === "when") return args[0] ? args[1](element) : element;
    if (name === "on_click") { clicks[lastId] = args.at(-1); buttons[lastId] ??= args.at(-1); }
    return element;
  } });
  const make = (id) => { lastId = id; delete buttons[id]; return element; };
  const a = ref(1);
  const state = assign(setPreset(normalize(), "2x2"), 0, a);
  const writes = [], runs = [], timers = [];
  const bindings = {
    ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
    View: class {}, Button: { new: make }, div: () => element, svg: () => element, image: () => element, h_flex: () => element, v_flex: () => element,
    Input: { new: () => element }, InputState: { new: () => ({ on() {}, focus() {}, value: () => "" }) },
    props: () => ({ role, cell: 0, integrated: true, ...extra }), theme: () => ({}), checking: () => true,
    shared: (key) => key === gridCore.STATE_KEY ? (sharedState.get(key) ?? state) : key === "layout" ? gridIntegration.GIT_LAYOUT : sharedState.get(key),
    setShared: (key, value) => { writes.push(key); sharedState.set(key, value); },
    layout: () => setIntegratedMode(installGrid(original), state, true), spaces: () => [{ id: a.space, name: "S", tabs: [{ id: a.tab, name: "1" }] }],
    panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab }], machines: () => [], focused: () => null,
    settings: () => ({ font_size: 14 }), appWindow: () => ({ platform: "macos", active: true, visible: true }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, appHome: () => "/h",
    exec: () => Promise.resolve({ code: 0, stdout: "{}" }), run: (...args) => runs.push(args), notify() {}, openOverlay: (o) => runs.push(["openOverlay", o.props?.role]), closeOverlay() {},
    ...overrides,
  };
  const View = loadMod(file, bindings);
  const view = new View();
  view.role = role; view.gone = {}; view.search = { value: () => "", focus() {} };
  const cx = { notify() {}, stop_propagation() {}, timer: { after: (_ms, fn) => { timers.push(fn); }, every() {} }, spawn() {}, focus_handle: () => ({}) };
  view.init?.({}, cx);
  view.role = role;
  view.render(cx);
  return { texts, clicks, buttons, calls, writes, runs, timers, cx, view, store: sharedState };
}

test("i18n: the Grid follows the one Toolkit language and never shows a key or undefined", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  for (const [language, gridWord] of [[undefined, "Terminal"], ["en", "Terminal"], ["ko", "일반 터미널"]]) {
    const store = new Map(language ? [[LANGUAGE_KEY, language]] : []);
    const grid = [...renderTexts(GRID, "bar", store).texts, ...renderTexts(GRID, "picker", store).texts, ...renderTexts(GRID, "empty", store).texts, ...renderTexts(GRID, "settings", store).texts];
    assert.ok(grid.includes(gridWord), `${language}: grid shows ${gridWord}`);
    for (const text of grid) {
      assert.equal(/undefined|^(grid|machineLogin|installer|common|settings)\.[\w.]+$/.test(text), false, `${language}: "${text}"`);
    }
    assert.ok(grid.includes("English") && grid.includes("한국어"), "language names in their own language");
  }
});

test("i18n: choosing a language writes only the language key", () => {
  for (const [file, role, button] of [["../grid-toolkit/mods/terminal-grid/main.js", "settings", "tg-lang-ko"]]) {
    const store = new Map([["terminal-grid.state", "kept"], ["other-mod.view", { collapsed: true, hidden: ["gemini"] }]]);
    const { clicks, writes, cx } = renderTexts(file, role, store);
    writes.length = 0;
    clicks[button](null, cx);
    assert.deepEqual(writes, [LANGUAGE_KEY]);
    assert.equal(store.get(LANGUAGE_KEY), "ko");
    assert.deepEqual(store.get("other-mod.view"), { collapsed: true, hidden: ["gemini"] });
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
  const { kit, exists, home } = fixture(t);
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

function fixture(t) {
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
  fs.cpSync(new URL("../grid-toolkit/mods/terminal-grid/", import.meta.url), path.join(source, "grid-toolkit", "mods", "terminal-grid"), { recursive: true });
  // Claude Code's settings of this fixture only: a test never reads or writes the real ones.
  const kit = new Toolkit({ home, source, app: false, platform: "darwin", log: () => {}, env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(home, "claude") } });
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
  kit.install(["git-tools"]);
  assert.equal(read("keys.json").global["cmd-alt-g"], "app.help");
  assert.equal(read("keys.json")["layout:git-tools"]["cmd-w"], "terminal-grid.safe-tab-close");
  assert.equal(modReferences({ x: read(gitFile) }, "usage-bar").length, 0, "no Usage Bar (D22)");
  assert.equal(exists("layouts/terminal-grid.json"), false);
  const layout = read(gitFile);
  const keys = read("keys.json");
  const backups = kit.manifest().backups;
  kit.install(["git-tools"]);
  assert.deepEqual(read(gitFile), layout);
  assert.deepEqual(read("keys.json"), keys);
  assert.deepEqual(kit.manifest().backups, backups);
  findNode(layout, "panel").hidden = false;
  write(gitFile, layout);
  kit.uninstall(["terminal-grid", "git-tools"]);
  assert.equal(findNode(read(gitFile), "panel").hidden, false);
  assert.equal(exists("mods/terminal-grid/main.js"), false);
  assert.deepEqual(read("keys.json"), { global: { "cmd-alt-g": "app.help", "cmd-w": "tab.close" } });
});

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
  assert.throws(() => kit.install(["terminal-grid", "git-tools", "machine-login"]), /Install the git-tools layout first/);
  assert.deepEqual(snapshot(home), before, "no i18n copy, Mod file, manifest or backup left behind");
  kit.install(["machine-login"]);
  assert.ok(exists("mods/machine-login/i18n/locales/en.js"), "a feature that doesn't need git-tools isn't blocked");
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
  for (const name of Object.keys(after)) if (!name.startsWith("herdr-grid-toolkit")) assert.equal(after[name], before[name], name);
  for (const name of Object.keys(before)) assert.ok(name in after, `kept: ${name}`);
  assert.equal(exists("mods/machine-login"), false, "a folder this run made is gone");
  assert.equal(exists("herdr-grid-toolkit/manifest.json"), false, "no manifest for an install that didn't happen");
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
  assert.throws(() => kit.install(["machine-login", "git-tools"]), /active-tab block/);
  assert.deepEqual(read(gitFile), incompatible);
  assert.equal(exists("mods/machine-login/main.js"), false);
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
  const { removeEmpty, restoreCell, visibleRows, swap } = await import("../grid-toolkit/mods/terminal-grid/core.js");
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

test("machine login: the block goes above Spaces once and comes out again", () => {
  const tree = sidebarTree();
  const added = ML.addBlock(tree);
  assert.deepEqual(findNode(added, "sidebar-lists").children.map((n) => n.id), [ML.GROUP_ID, "agents"]);
  assert.deepEqual(findNode(added, ML.GROUP_ID).children.map((n) => n.id), [ML.BLOCK_ID, "spaces"]);
  assert.deepEqual(findNode(added, ML.BLOCK_ID).size, { px: 0 });
  assert.equal(ML.addBlock(added), null, "never twice");
  assert.deepEqual(ML.removeBlock(added), tree);
  assert.equal(ML.removeBlock(tree), null);
  assert.equal(ML.addBlock(original), null, "Spaces in a row: nothing to put it under");
});

test("machine login (D33): Spaces and the block share one column, so the line between Spaces and Agents is a plain split", () => {
  const tree = sidebarTree();
  const spacesSize = findNode(tree, "spaces").size;
  const added = ML.addBlock(tree);
  const group = findNode(added, ML.GROUP_ID);
  // The column takes Spaces' place and size; inside, Spaces fills what the block leaves.
  assert.equal(group.type, "column");
  assert.deepEqual(group.size, spacesSize);
  assert.equal(group.resizable, false, "its own boundary would lie on the Spaces | Agents line: not draggable");
  assert.deepEqual(findNode(added, "spaces").size, { weight: 1 });
  assert.deepEqual(findNode(added, ML.BLOCK_ID).size, { px: 0 });
  // Between Spaces' column and Agents only weights: no fixed node takes what the line gives.
  for (const child of findNode(added, "sidebar-lists").children) assert.ok(!child.size?.px, child.id);
  // A layout an earlier version made (block straight under Spaces) is moved into the column, once.
  const earlier = structuredClone(tree);
  const list = findNode(earlier, "sidebar-lists");
  list.children.splice(1, 0, { id: ML.BLOCK_ID, type: "block", size: { px: 36 }, content: { mod: ML.MOD } });
  const grouped = ML.groupBlock(earlier);
  assert.deepEqual(ids(grouped, "sidebar-lists"), [ML.GROUP_ID, "agents"]);
  assert.deepEqual(ids(grouped, ML.GROUP_ID), [ML.BLOCK_ID, "spaces"]);
  assert.deepEqual(findNode(grouped, ML.BLOCK_ID).size, { px: 36 }, "the block keeps its height");
  assert.equal(ML.groupBlock(grouped), null, "never twice");
  assert.equal(ML.groupBlock(added), null);
  assert.equal(ML.groupBlock(tree), null, "no block: nothing to do");
  // Out again: the block and the column go, Spaces back in its place at the column's size, also
  // from the earlier form; a size the person dragged on the column is Spaces' size afterwards.
  assert.deepEqual(ML.removeBlock(grouped), tree);
  assert.deepEqual(ML.removeBlock(earlier), tree);
  const dragged = structuredClone(added);
  findNode(dragged, ML.GROUP_ID).size = { weight: 1.6 };
  assert.deepEqual(findNode(ML.removeBlock(dragged), "spaces").size, { weight: 1.6 });
  // Moved by hand (not right under Spaces), or the id taken by something else: left as it is.
  const moved = structuredClone(earlier);
  const movedList = findNode(moved, "sidebar-lists");
  movedList.children.push(movedList.children.splice(1, 1)[0]);
  assert.equal(ML.groupBlock(moved), null);
  const taken = structuredClone(earlier);
  findNode(taken, "agents").id = ML.GROUP_ID;
  assert.equal(ML.groupBlock(taken), null);
  // D50: a column from before (Spaces, then the block) only swaps its two children, sizes kept.
  const below = structuredClone(added);
  findNode(below, ML.GROUP_ID).children.reverse();
  findNode(below, ML.GROUP_ID).size = { weight: 1.6 };
  findNode(below, ML.BLOCK_ID).size = { px: 36 };
  const raised = ML.groupBlock(below);
  assert.deepEqual(ids(raised, ML.GROUP_ID), [ML.BLOCK_ID, "spaces"]);
  assert.deepEqual(findNode(raised, ML.GROUP_ID).size, { weight: 1.6 });
  assert.deepEqual(findNode(raised, ML.BLOCK_ID).size, { px: 36 });
  assert.deepEqual(ML.removeBlock(raised), ML.removeBlock(below), "nothing else changed");
  assert.equal(ML.groupBlock(raised), null, "never twice");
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
    // Herdr shows a resize in layout() (as a saved click); `lag` holds it back.
    if (name === "layout.resize" && !h.lag) { const node = findNode(h.tree, args.id); if (node) node.size = { px: args.px }; }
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
  const View = loadMod("../grid-toolkit/mods/machine-login/main.js", bindings);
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

test("machine login Mod (D51): the block's height follows layout(), not the last height asked", async () => {
  const h = loginHarness({ machines: [{ name: "m3-max", state: "needs_login" }, { name: "m1", state: "needs_login" }] });
  const view = h.view();
  h.render(view);
  assert.equal(h.named("layout.resize").length, 0, "until hc answers the block keeps its height");
  await h.settle();
  h.render(view);
  assert.deepEqual(h.named("layout.resize").at(-1)[1], { id: ML.BLOCK_ID, px: ML.blockHeight(2) }, "two machines, two rows");
  h.render(view);
  assert.equal(h.named("layout.resize").length, 1, "as tall as it should be: nothing asked");
  // Set to 0 px by something else (a saved click, a layout.set with an older tree): put back.
  findNode(h.tree, ML.BLOCK_ID).size = { px: 0 };
  h.render(view);
  assert.equal(h.named("layout.resize").length, 2);
  assert.deepEqual(findNode(h.tree, ML.BLOCK_ID).size, { px: ML.blockHeight(2) });
  h.render(view);
  assert.equal(h.named("layout.resize").length, 2);
  // A resize not in layout() yet isn't asked again on every frame, only after RESIZE_WAIT.
  h.lag = true;
  findNode(h.tree, ML.BLOCK_ID).size = { px: 0 };
  h.render(view); h.render(view);
  assert.equal(h.named("layout.resize").length, 3);
  h.clock.now += 2_000;
  h.render(view);
  assert.equal(h.named("layout.resize").length, 4);
  h.lag = false;
  // One machine left: one row; none: 0 px, kept at 0.
  h.machines = [{ name: "m1", state: "needs_login" }];
  view.check(h.cx); await h.settle(); h.render(view);
  assert.deepEqual(findNode(h.tree, ML.BLOCK_ID).size, { px: ML.blockHeight(1) });
  h.machines = [];
  view.check(h.cx); await h.settle(); h.render(view);
  assert.deepEqual(findNode(h.tree, ML.BLOCK_ID).size, { px: 0 });
  const asked = h.named("layout.resize").length;
  h.render(view);
  assert.equal(h.named("layout.resize").length, asked);
  // A new copy (a layout switch) finding the block at an older height: put right once hc answers;
  // one finding it right asks nothing.
  findNode(h.tree, ML.BLOCK_ID).size = { px: ML.blockHeight(3) };
  const fresh = h.view(); await h.settle(); h.render(fresh);
  assert.deepEqual(h.named("layout.resize").at(-1)[1], { id: ML.BLOCK_ID, px: 0 });
  const again = h.view(); await h.settle(); h.render(again);
  assert.equal(h.named("layout.resize").length, asked + 1);
});

test("machine login Mod: Korean texts follow the Toolkit language", async () => {
  const h = loginHarness();
  const view = h.view(); await h.settle();
  const shared = new Map([[LANGUAGE_KEY, "ko"]]);
  const ko = loginHarness();
  ko.view = undefined;
  // Reload with the language set.
  const element = new Proxy({}, { get: (_t, name) => (...args) => { if (name === "child" && typeof args[0] === "string") ko.texts.push(args[0]); return element; } });
  const View = loadMod("../grid-toolkit/mods/machine-login/main.js", { ...ML, Date, JSON, Map, Set, Object, Array, String, Number, Boolean, Promise, Error, Math,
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
  fs.cpSync(new URL("../grid-toolkit/mods/machine-login/", import.meta.url), path.join(kit.source, "grid-toolkit", "mods", "machine-login"), { recursive: true });
  const layout = read(gitFile);
  layout.children[0] = { id: "sidebar", type: "column", children: [{ id: "sidebar-lists", type: "column", children: [
    { id: "spaces", type: "block", content: { mod: "spaces" } }, { id: "agents", type: "block", content: { mod: "agents" } }] }] };
  write(gitFile, layout);
  write("keys.json", { global: { "cmd-k": "app.help" } });
  // An existing install of the other features first (the update path), then machine-login with update all.
  kit.install(["terminal-grid", "git-tools"]);
  const before = { keys: read("keys.json"), backups: kit.manifest().backups.length };
  kit.install(["terminal-grid", "git-tools", "machine-login"]);
  const blocks = () => JSON.stringify(read(gitFile)).split(`"${ML.BLOCK_ID}"`).length - 1;
  assert.equal(blocks(), 1);
  assert.ok(exists("mods/machine-login/main.js") && exists("mods/machine-login/login.js") && exists("mods/machine-login/mod.json"));
  assert.deepEqual(read("keys.json"), before.keys);
  assert.ok(kit.manifest().features["terminal-grid"] && kit.manifest().features["git-tools"]);
  const backups = kit.manifest().backups.length;
  kit.backedUp = null;
  kit.install(["terminal-grid", "git-tools", "machine-login"]);
  assert.equal(blocks(), 1, "a repeat update adds nothing");
  assert.equal(kit.manifest().backups.length, backups, "and makes no backup");
  assert.ok(backups > before.backups);
  kit.backedUp = null;
  kit.uninstall(["machine-login"]);
  assert.equal(blocks(), 0);
  assert.equal(exists("mods/machine-login/main.js"), false);
  assert.ok(findNode(read(gitFile), "tg-git-terminal-mode"), "the Grid integration stays");
  assert.ok(exists("mods/terminal-grid/main.js"));
  // herdr-git's git-tools without the Toolkit's integration is not touched (S4).
  const plain = fixture(t);
  fs.cpSync(new URL("../grid-toolkit/mods/machine-login/", import.meta.url), path.join(plain.kit.source, "grid-toolkit", "mods", "machine-login"), { recursive: true });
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

// ---- Standalone install and sheet layouts (D7) ---------------------------------------------------
// Real Herdr 0.1.20 layouts from Windows, used as they are. Herdr 0.1.20's main.json has the same
// content on macOS (content SHA-256 checked against a macOS install), so main.json stands for both.

const WINDOWS = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/windows/${name}`, import.meta.url), "utf8"));
const contentHash = (value) => require256(JSON.stringify(value));
function require256(text) { return crypto.createHash("sha256").update(text).digest("hex"); }
const idsIn = (node, out = new Set()) => { if (node?.id) out.add(node.id); for (const c of node?.children ?? []) idsIn(c, out); return out; };

/** What an install before D22 left in `home` (`install usage-bar`, `--dock`, `install claude-statusline`):
 *  the Usage Bar's files, recorded by hash in the manifest; `originals`: { rel: content } of an earlier
 *  Usage Mod those replaced, kept in a backup and recorded; its slot in the `slots` layouts (`place`:
 *  added here too) and the `docked` layouts; the statusLine (`line`: toolkit | wrapped | none) in
 *  `claude`; the collector's caches. Returns its paths. */
function preD22Usage(home, { originals = {}, slots = [], docked = [], place = true, line = "toolkit", claude = path.join(home, "claude"), caches = true } = {}) {
  const put = (rel, data) => { const file = path.join(home, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
  const digest = (data) => crypto.createHash("sha256").update(data).digest("hex").slice(0, 16);
  const files = {}, kept = {};
  for (const rel of ["main.js", "mod.json", "collect.mjs", "protocol.mjs", "runtime.js", "icons/refresh.svg", "i18n/index.js", "i18n/locales/en.js", "i18n/locales/ko.js"]) {
    const data = originals[rel] !== undefined ? `// the Toolkit's ${rel}, over an earlier one\n` : `// the Toolkit's Usage Bar before D22: ${rel}\n`;
    put(`mods/usage-bar/${rel}`, data);
    files[rel] = digest(data);
  }
  for (const [rel, data] of Object.entries(originals)) {
    const at = `herdr-grid-toolkit/backups/20261203-172525/mods/usage-bar/${rel}`;
    put(at, data);
    if (files[rel]) kept[rel] = at; else put(`mods/usage-bar/${rel}`, data);   // not replaced: the Mod's own file, left there
  }
  if (caches) {
    put("mods/usage-bar/.claude-quota.json", '{"windows":[]}');
    put("mods/usage-bar/.claude-account.json", '{"key":"k"}');
  }
  if (place) for (const name of slots) put(`layouts/${name}.json`, JSON.stringify(oldUsageSlot(JSON.parse(fs.readFileSync(path.join(home, "layouts", `${name}.json`), "utf8"))), null, 2));
  const manifestFile = path.join(home, "herdr-grid-toolkit", "manifest.json");
  const manifest = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : { version: "0.3.0", features: {}, backups: [] };
  manifest.features["usage-bar"] = { files, originals: kept, version: "0.3.0", slots, ...(docked.length && { docked }) };
  put("herdr-grid-toolkit/manifest.json", JSON.stringify(manifest, null, 2));
  const collect = path.join(home, "mods", "usage-bar", "collect.mjs").replace(/\\/g, "/");
  const command = `"/usr/local/bin/node" "${collect}" claude-statusline`;
  const mine = { type: "command", command: "echo mine", padding: 1 };
  const settings = path.join(claude, "settings.json");
  if (line !== "none") {
    fs.mkdirSync(claude, { recursive: true });
    fs.writeFileSync(settings, JSON.stringify({ theme: "dark", model: "opus", statusLine: { type: "command", command, padding: 0 } }, null, 2));
  }
  if (line === "wrapped") put("herdr-grid-toolkit/claude-statusline.json", JSON.stringify({ original: mine, settings }));
  return { settings, command, mine, files };
}

/** The Usage Bar slot installs before D22 added (`usageSlot()` as it was), to build their layouts:
 *  first in herdr-git's `status-row`, else first in the Toolkit's bottom row `toolkit-status`. */
function oldUsageSlot(tree) {
  const next = structuredClone(tree);
  const block = { id: "tg-toolkit-usage", type: "block", size: { weight: 1.35 }, content: { mod: "usage-bar" } };
  const row = findNode(next, "status-row") ?? findNode(next, "toolkit-status");
  if (row?.type !== "row") throw new Error("no bottom row to put the slot in");
  row.children.unshift(block);
  return next;
}

test("windows fixtures are the originals (content SHA-256)", () => {
  assert.equal(contentHash(WINDOWS("main.json")), "c0588fbf1c2e4f88a37bf5b0c208b9b5eb6d7417fc3142f2a49e2c7d3d0c6570");
  assert.equal(contentHash(WINDOWS("git-tools.json")), "dc77cfa33aa630ff7000c369caf79ca776d70425fbe04774f1e7ae1c6313f1d0");
  assert.equal(contentHash(WINDOWS("git-tools.pre-dock.json")), "bc9da81c02768a46f6f10e2026673e6dd09ba661ad7f2b84b9a82b6835e62f57");
  // The Usage Bar dock on Windows (before D22) comes out to exactly the git-tools it was made from.
  assert.deepEqual(undockUsage(WINDOWS("git-tools.json")), WINDOWS("git-tools.pre-dock.json"));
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
  assert.deepEqual(findNode(now, "tg-grid-toolbar").content.props, { normalFont: 12, gridFont: 15, role: "controls" }, "the font to go back to is kept");
  assert.equal(findNode(now, "tg-grid").type, "row");
  assert.equal(findNode(now, "tg-grid-body"), null);
  const left = setIntegratedMode(now, normalize(), false);
  assert.equal(left.font_size, 12, "leaving puts the earlier font back");
  assert.equal(findNode(left, "tg-tab-mode").active, "tabs");
  assert.deepEqual(removeGrid(left, "x"), { ...WINDOWS("main.json"), font_size: 12 });
});

test("sheet layout (D22): the earlier Usage Bar slot leaves the bottom row as it was; the Grid's button stays", () => {
  const before = WINDOWS("git-tools.pre-dock.json");
  const grid = installGrid(before, "x");
  const both = oldUsageSlot(grid);
  assert.deepEqual(findNode(both, "toolkit-status").children.map((c) => c.id), ["tg-toolkit-usage", "tg-bar"]);
  assert.deepEqual(removeUsageSlot(both), grid, "the Grid's row and button stay");
  const usageOnly = removeGrid(both, "x");
  assert.deepEqual(findNode(usageOnly, "toolkit-status").children.map((c) => c.id), ["tg-toolkit-usage"]);
  assert.deepEqual(removeUsageSlot(usageOnly), before, "the row goes with its last block");
  assert.equal(removeUsageSlot(grid), null, "nothing to take out");
  // A usage-bar block under another id (the --dock row, a person's own) is no slot of the Toolkit's.
  assert.equal(removeUsageSlot(WINDOWS("git-tools.json")), null);
  // Machine Login goes above sheet-side's Spaces list.
  const ml = ML.addBlock(before);
  assert.deepEqual(findNode(ml, "sidebar-lists").children.map((c) => c.id), [ML.GROUP_ID, "agents"]);
  assert.deepEqual(findNode(ml, ML.GROUP_ID).children.map((c) => c.id), [ML.BLOCK_ID, "spaces"]);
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
    { encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(home, "claude") } });
  const read = (name) => JSON.parse(fs.readFileSync(path.join(home, name), "utf8"));
  const has = (name) => fs.existsSync(path.join(home, name));
  const snapshot = () => Object.fromEntries(fs.readdirSync(path.join(home, "layouts")).filter((f) => f.endsWith(".json"))
    .map((f) => [f, fs.readFileSync(path.join(home, "layouts", f), "utf8")]));
  const manifest = () => read("herdr-grid-toolkit/manifest.json");
  return { home, run, read, has, snapshot, manifest };
}

test("D59: a manifest the installer can't use stops update, uninstall and install with the file named; nothing changes", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const file = path.join(s.home, "herdr-grid-toolkit", "manifest.json");
  const good = fs.readFileSync(file, "utf8");
  const bad = ["", "{ not json", "null", "[]", "\"x\"", '{"features":null}', '{"features":"x"}', '{"features":[]}',
    '{"features":{},"backups":"x"}', '{"features":{},"backups":[1]}', '{"features":{"terminal-grid":[]}}',
    '{"features":{"terminal-grid":{"files":[]}}}', '{"features":{"terminal-grid":{"files":{"main.js":1}}}}',
    '{"features":{"machine-login":{"slots":"grid-toolkit"}}}'];
  for (const [i, text] of bad.entries()) {
    fs.writeFileSync(file, text);
    const layouts = s.snapshot();
    const commands = i < 2 ? [["update", "all"], ["uninstall", "all"], ["install", "all"], ["uninstall", "terminal-grid"]] : [["update", "all"]];
    for (const [command, ...names] of commands) {
      for (const lang of i < 2 ? ["en", "ko"] : ["en"]) {
        const r = s.run(command, ...names, "--lang", lang);
        assert.equal(r.status, 1, `${command} with ${JSON.stringify(text)} must fail`);
        assert.ok(r.stderr.includes(file), `${command}: the file is named (${r.stderr})`);
        assert.match(r.stderr, lang === "ko" ? /사용할 수 없습니다/ : /can't be used/);
        assert.doesNotMatch(r.stdout, /Installed|Updated|Removed|설치|제거/);
      }
    }
    assert.equal(fs.readFileSync(file, "utf8"), text, "the manifest is never repaired or reset");
    assert.deepEqual(s.snapshot(), layouts);
  }
  fs.writeFileSync(file, good);
  assert.equal(s.run("update", "all").status, 0, "a valid manifest still works");
  // Its own home given as a file: said plainly, not ENOTDIR.
  const notDir = path.join(s.home, "keys.json");
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../install.mjs", import.meta.url)), "update", "all", "--home", notDir, "--no-app"], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /is a file, not a Herdr app home folder/);
  assert.doesNotMatch(r.stderr, /ENOTDIR/);
});

test("D64: a run against a home that doesn't exist fails without making it (relative or absolute)", (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-nohome-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const installer = fileURLToPath(new URL("../install.mjs", import.meta.url));
  for (const home of ["missing", path.join(base, "absent", "deeper")]) {
    for (const args of [["install", "all"], ["update", "all"], ["uninstall", "all"], ["backup"]]) {
      const r = spawnSync(process.execPath, [installer, ...args, "--home", home, "--no-app"], { cwd: base, encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(base, "claude") } });
      assert.equal(r.status, 1, `${args[0]} ${home}`);
      assert.match(r.stderr, /No Herdr app home/);
      assert.equal(fs.existsSync(path.resolve(base, home)), false, `${args[0]} left ${home}`);
    }
  }
  assert.deepEqual(fs.readdirSync(base), []);
});

test("D63: install.sh keeps the caller's folder, so a relative --home is the caller's, from any folder and path", { skip: process.platform === "win32" }, (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-sh-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const repo = fileURLToPath(new URL("..", import.meta.url));
  const caller = path.join(fs.realpathSync(base), "작업 폴더 ✓");
  fs.mkdirSync(path.join(caller, "home dir", "layouts"), { recursive: true });
  fs.writeFileSync(path.join(caller, "home dir", "layouts", "main.json"), JSON.stringify(WINDOWS("main.json")));
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(base, "claude") };
  for (const script of [path.join(repo, "install.sh"), path.relative(caller, path.join(repo, "install.sh"))]) {
    const r = spawnSync("/bin/sh", [script, "status", "--home", "./home dir", "--no-app"], { cwd: caller, encoding: "utf8", env });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes(path.join(caller, "home dir")), r.stdout);
  }
  const r = spawnSync("/bin/sh", ["./install.sh", "install", "terminal-grid", "--home", path.join(caller, "home dir"), "--no-app"], { cwd: repo, encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(caller, "home dir", "mods", "terminal-grid", "main.js")), "from the repository folder too");
  assert.equal(fs.existsSync(path.join(repo, "home dir")), false);
});

test("D65: files the installer rewrites keep their mode; new ones are made as before", { skip: process.platform === "win32" }, (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const mode = (name) => fs.statSync(path.join(s.home, name)).mode & 0o777;
  const files = ["keys.json", "layouts/grid-toolkit.json", "herdr-grid-toolkit/manifest.json"];
  for (const [i, wanted] of [0o600, 0o640, 0o644].entries()) {
    for (const name of files) fs.chmodSync(path.join(s.home, name), wanted);
    // Something to write each time: a key changed back, the layout's title, a manifest version.
    const keys = s.read("keys.json"); delete keys["layout:grid-toolkit"]; fs.writeFileSync(path.join(s.home, "keys.json"), JSON.stringify(keys));
    fs.chmodSync(path.join(s.home, "keys.json"), wanted);
    const r = s.run("install", "all");
    assert.equal(r.status, 0, r.stderr);
    for (const name of ["keys.json", "herdr-grid-toolkit/manifest.json"]) assert.equal(mode(name).toString(8), wanted.toString(8), `${name}, round ${i}`);
    assert.equal(mode("layouts/grid-toolkit.json").toString(8), wanted.toString(8));
  }
  assert.deepEqual(fs.readdirSync(path.join(s.home, "layouts")).filter((name) => name.includes(".tmp")), []);
});

test("S1: with only Herdr, install all builds the Toolkit layout in its own design, with every feature, and repeats cleanly", (t) => {
  const s = standalone(t);
  const main = fs.readFileSync(path.join(s.home, "layouts", "main.json"), "utf8");
  let r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.readFileSync(path.join(s.home, "layouts", "main.json"), "utf8"), main, "Herdr's main is never written");
  assert.equal(s.has("layouts/git-tools.json"), false, "no herdr-git layout needed or made");
  const tree = s.read("layouts/grid-toolkit.json");
  assert.equal(tree.title, "Grid Toolkit");
  assert.equal(tree.cloned_from, undefined, "not a copy of Herdr's main (D18)");
  assert.ok(gridIntegration.isIntegrated(tree));
  assert.deepEqual(findNode(tree, "toolkit-top").children.map((c) => c.id), sided(["tg-bar"]), "mode buttons beside the tab bar, on this OS's side");
  assert.ok(findNode(tree, "tg-top-meter"), "the row meter (D19)");
  assert.deepEqual(findNode(tree, "status-row").children.map((c) => c.id), ["status"], "Herdr's status alone (D22: no Usage Bar)");
  assert.equal(findNode(tree, "toolkit-status"), null);
  assert.equal(s.manifest().features["toolkit-layout"].design, 18);
  assert.ok(findNode(tree, ML.BLOCK_ID));
  const keys = s.read("keys.json");
  assert.equal(keys["layout:grid-toolkit"][ARROW], "terminal-grid.direction-left-pane");
  assert.equal(keys["layout:grid-toolkit"]["cmd-w"], "terminal-grid.safe-tab-close");
  assert.equal(keys.global["cmd-w"], "tab.close", "global keys stay");
  assert.deepEqual(Object.keys(s.manifest().features).sort(), ["machine-login", "terminal-grid", "toolkit-layout"]);
  assert.equal(s.has("mods/usage-bar"), false, "no Usage Bar Mod (D22)");
  assert.match(r.stdout, /not switched to/);
  const backupDirs = () => fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups")).length;
  const before = s.snapshot(), backups = backupDirs();
  r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(s.snapshot(), before, "a repeat changes nothing");
  assert.equal(backupDirs(), backups, "and makes no backup");
  assert.match(s.run("status").stdout, /toolkit-layout\s+installed/);
});

test("S2: an existing git-tools setup updates without a new layout, and gains one only when asked", (t) => {
  const s = standalone(t, { git: original });
  assert.equal(s.run("install", "terminal-grid", "git-tools", "machine-login").status, 0);
  const keysBefore = s.read("keys.json");
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(s.has("layouts/grid-toolkit.json"), false, "update all adds no layout");
  assert.deepEqual(s.read("keys.json"), keysBefore);
  assert.ok(findNode(s.read("layouts/git-tools.json"), "work-body").children.some((c) => c.id === "tg-git-terminal-mode"), "legacy integration kept");
  r = s.run("install", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  const tree = s.read("layouts/grid-toolkit.json");
  assert.ok(findNode(tree, ML.BLOCK_ID), "installed features join the new layout");
  assert.ok(gridIntegration.isIntegrated(s.read("layouts/git-tools.json")), "and git-tools keeps its own");
  assert.ok(s.manifest().features["machine-login"].slots.includes("grid-toolkit"));
});

test("S3/S4: a bare herdr-git layout is left as it is; a Windows git-tools docked before D22 gets its file back", (t) => {
  const s = standalone(t, { git: WINDOWS("git-tools.pre-dock.json") });
  let r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(s.read("layouts/git-tools.json"), WINDOWS("git-tools.pre-dock.json"), "not integrated, not touched");
  assert.equal(modReferencesCount(s.read("layouts/grid-toolkit.json"), "usage-bar"), 0);
  // The Windows machine's own state before D22: herdr-git's git-tools with the Usage Bar row `--dock` added.
  const docked = standalone(t, { git: WINDOWS("git-tools.json") });
  assert.equal(docked.run("install", "all").status, 0);
  preD22Usage(docked.home, { docked: ["git-tools"], slots: ["grid-toolkit"] });
  r = docked.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(docked.read("layouts/git-tools.json"), WINDOWS("git-tools.pre-dock.json"), "the dock row out, the root as it was");
  assert.equal(modReferencesCount(docked.read("layouts/grid-toolkit.json"), "usage-bar"), 0);
  assert.equal(docked.manifest().features["usage-bar"], undefined);
});
const modReferencesCount = (tree, mod) => JSON.stringify(tree).split(`"mod":"${mod}"`).length - 1;

test("toolkit-layout: rebuild, hand edits, the shown layout and failures", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const file = path.join(s.home, "layouts", "grid-toolkit.json");
  // Clicks and Grid writes are not hand edits: sizes and the Grid's own state change, removal still works.
  const used = s.read("layouts/grid-toolkit.json");
  findNode(used, "sidebar").size = { px: 300 };
  findNode(used, "tg-git-terminal-mode").active = "tg-grid";
  fs.writeFileSync(file, JSON.stringify(used));
  // A hand edit: kept unless --force.
  const edited = s.read("layouts/grid-toolkit.json");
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
  const rebuilt = s.read("layouts/grid-toolkit.json");
  assert.equal(findNode(rebuilt, "my-notes"), null);
  assert.ok(findNode(rebuilt, ML.BLOCK_ID) && gridIntegration.isIntegrated(rebuilt));
  // Clicks only: removal works and takes only the Toolkit's keys.
  findNode(rebuilt, "sidebar").size = { px: 320 };
  fs.writeFileSync(file, JSON.stringify(rebuilt));
  r = s.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(fs.existsSync(file), false);
  assert.equal(s.read("keys.json")["layout:grid-toolkit"], undefined);
  assert.equal(s.read("keys.json").global["cmd-w"], "tab.close");
  assert.deepEqual(s.manifest().features["machine-login"].slots, []);
  // D18: the layout no longer comes from main, so a main.json the Toolkit couldn't use changes nothing.
  const bad = WINDOWS("main.json");
  findNode(bad, "sheet").children.push({ id: "again", type: "block", content: { tab: "active" } });
  const b = standalone(t, { main: bad });
  r = b.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(b.read("layouts/main.json"), bad, "never written");
  assert.ok(gridIntegration.isIntegrated(b.read("layouts/grid-toolkit.json")));
  // A layout of that name the Toolkit didn't write: nothing at all is written.
  const c = standalone(t);
  fs.writeFileSync(path.join(c.home, "layouts", "grid-toolkit.json"), JSON.stringify({ id: "root", type: "row", children: [] }));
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
    const file = path.join(s.home, "layouts", "grid-toolkit.json");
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
  assert.equal(a.has("layouts/grid-toolkit.json"), false);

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
  const file = path.join(c.home, "layouts", "grid-toolkit.json");
  const edited = JSON.parse(fs.readFileSync(file, "utf8"));
  findNode(edited, "main").content.pane.lone = false;   // a real change of the block's content
  fs.writeFileSync(file, JSON.stringify(edited));
  r = c.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /changed by hand/);
  assert.ok(c.has("layouts/grid-toolkit.json"));
});

// ---- D18: one Toolkit design on every OS -------------------------------------------------------------

/** Turns an installed `standalone` home into one from before D18: the Toolkit layout as the installer
 *  then built it (Herdr's sheet main copied, Grid, Usage Bar and Machine Login in its bottom row and
 *  sidebar), with its manifest entry of that time (the Usage Bar's too, D22). `raw`: the shape as 0.3.0
 *  first recorded it. */
async function preD18(s, { raw = false, git = null } = {}) {
  const main = s.read("layouts/main.json");
  const base = { ...main, title: "Koboolean Toolkit", cloned_from: { name: "main", version: "0.1.20" } };
  let tree = ML.addBlock(oldUsageSlot(installGrid(base, "grid-toolkit")));
  const manifest = s.manifest();
  const own = manifest.features["toolkit-layout"];
  delete own.design; delete own.git;
  Object.assign(own, { base: "main", herdr: "0.1.20", shape: raw ? shapeKey(main, { raw: true }) : shapeKey(base) });
  if (git) {
    const added = gridIntegration.addGitPanels(tree, git);
    tree = added.tree;
    own.git = added.original;
  }
  fs.writeFileSync(path.join(s.home, "layouts", "grid-toolkit.json"), JSON.stringify(tree, null, 2));
  fs.writeFileSync(path.join(s.home, "herdr-grid-toolkit", "manifest.json"), JSON.stringify(manifest, null, 2));
  preD22Usage(s.home, { slots: ["grid-toolkit"], place: false });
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
  const base = gridIntegration.toolkitBase();
  assert.deepEqual(modsOf(base), ["agents", "changes", "files", "pane", "spaces", "tabs", "workspace-chrome", "workspace-status"],
    "only Herdr's shipped Mods, none of herdr-git's");
  assert.equal(JSON.stringify(base).includes("sheet-"), false);
  assert.deepEqual(ids(base, "sidebar"), ["brand", "sidebar-lists", "sidebar-footer"], "brand (search, fold) on top, Settings and Add machine below");
  assert.deepEqual(ids(base, "sidebar-lists"), ["spaces", "agents"]);
  assert.equal(findNode(base, "sidebar-footer").content.props.footer, true);
  assert.deepEqual([base.titlebar, base.traffic_lights], ["none", [12, 16]], "macOS draws its traffic lights in the brand row");
  assert.deepEqual(gridIntegration.toolkitBase(), base, "the same every time, on every OS");
  // Everything in: Grid, Machine Login.
  const tree = ML.addBlock(installGrid(base, "grid-toolkit"));
  assert.deepEqual(ids(tree, "toolkit-top"), ["tg-bar", "tg-tab-mode"]);
  assert.equal(findNode(tree, "tg-bar").window_drag, true, "the top row drags the window around its buttons");
  assert.deepEqual(ids(tree, "tg-tab-mode"), ["tabs", "tg-grid-toolbar"]);
  assert.deepEqual(ids(tree, "status-row"), ["status"], "Herdr's status row as it is (D22: no Usage Bar)");
  assert.deepEqual(ids(tree, "sidebar-lists"), [ML.GROUP_ID, "agents"]);
  assert.deepEqual(ids(tree, ML.GROUP_ID), [ML.BLOCK_ID, "spaces"]);
  assert.equal(findNode(tree, "toolkit-status"), null, "no second bottom row");
  // Grid mode: the toolbar takes the tab bar's place (D9-2); the Toolkit's buttons don't move.
  const grid = setIntegratedMode(tree, normalize(), true, 13);
  assert.equal(findNode(grid, "tg-tab-mode").active, "tg-grid-toolbar");
  assert.deepEqual(ids(grid, "toolkit-top"), ids(tree, "toolkit-top"));
  assert.equal(findNode(setIntegratedMode(grid, normalize(), false), "tg-tab-mode").active, "tabs", "tabs back on leaving");
  // herdr-git: its buttons join the same row, left of the mode buttons; nothing else differs.
  const source = gitSourceOf(WINDOWS("git-tools.pre-dock.json"));
  const added = gridIntegration.addGitPanels(tree, source);
  assert.deepEqual(ids(added.tree, "toolkit-top"), ["tg-git-buttons", "git-vcs-widget", "tg-git-log-button", "tg-bar", "tg-tab-mode"], "D26: Changes, the branch widget, Git, with nothing between");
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
  assert.deepEqual(ids(macGit.tree, "toolkit-top"), ["tg-tab-mode", "tg-git-buttons", "git-vcs-widget", "tg-git-log-button", "tg-bar"], "same order: Changes, Branch, Git, Terminal, Grid");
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
    const View = loadMod("../grid-toolkit/mods/terminal-grid/main.js", {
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
  findNode(back, "tg-git-log-button").size = { px: 0 };
  const wider = meter(back, narrow.store);
  wider.view.measureRow(1500);
  assert.deepEqual(JSON.parse(JSON.stringify(wider.runs)), [["layout.resize", { id: "tg-bar", px: 60 }],
    ["layout.resize", { id: "tg-git-buttons", px: 84 }], ["layout.resize", { id: "tg-git-log-button", px: 84 }]],
    "room again: all back (Changes and Git each in their block, D26)");
  assert.equal(wider.store["terminal-grid.top-room"], "labels");
});

test("D18: update all moves a pre-D18 Toolkit layout to the new design once, keeping the Grid, panels, sizes, keys and herdr-git's panels", async (t) => {
  const s = standalone(t, { git: WINDOWS("git-tools.pre-dock.json") });
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  for (const name of ["main.js", "mod.json"]) fs.writeFileSync(path.join(s.home, "mods", "git-tools", name), "{}");
  assert.equal(s.run("install", "all").status, 0);
  const old = await preD18(s, { git: gitSourceOf(WINDOWS("git-tools.pre-dock.json")) });
  assert.deepEqual(ids(old, "toolkit-status"), ["tg-toolkit-usage", "tg-git-buttons", "git-vcs-widget", "tg-git-log-button", "tg-bar"], "the D17 bottom-row buttons");
  // What the person did: a wider sidebar, the side panel open on Changes, the Git panel open and taller,
  // the Grid shown with its own cells and sizes, a Grid font kept by the toolbar.
  findNode(old, "sidebar").size = { px: 301 };
  Object.assign(findNode(old, "panel"), { hidden: false, size: { px: 410 } });
  findNode(old, "panel-body").active = "changes";
  Object.assign(findNode(old, "git-log"), { hidden: false, size: { px: 333 }, active: "git-console" });
  let used = setIntegratedMode(old, { ...normalize(), preset: "2x3" }, true, 12);
  findNode(used, "tg-2x3-row-0").size = { weight: 2 };
  used = { ...used, link_handlers: [{ mod: "files" }] };
  const file = path.join(s.home, "layouts", "grid-toolkit.json");
  fs.writeFileSync(file, JSON.stringify(used, null, 2));
  const keys = s.read("keys.json"), git = fs.readFileSync(path.join(s.home, "layouts", "git-tools.json"), "utf8");
  // Herdr backups by time stamp (Claude Code's settings, backed up when D22 takes the statusLine out, go in claude/).
  const backups = () => fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups")).filter((name) => name !== "claude");
  const before = backups();
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /new design/);
  assert.equal(s.read("claude/settings.json").statusLine, undefined, "the earlier statusLine went with the Usage Bar");
  const tree = s.read("layouts/grid-toolkit.json");
  assert.ok(gridIntegration.toolkitDesign(tree));
  assert.deepEqual(ids(tree, "toolkit-top"), sided(["tg-git-buttons", "git-vcs-widget", "tg-git-log-button", "tg-bar"]), "Git and mode buttons moved to the top");
  assert.equal(findNode(tree, "toolkit-status"), null, "and not left at the bottom");
  assert.equal(modReferencesCount(tree, "usage-bar"), 0, "the earlier Usage Bar went first (D22)");
  assert.equal(s.manifest().features["usage-bar"], undefined);
  for (const id of ["tg-git-buttons", "tg-git-log-button", "git-vcs-widget"]) assert.equal(JSON.stringify(tree).split(`"id":"${id}"`).length - 1, 1, `one ${id}`);
  assert.deepEqual(ids(tree, "status-row"), ["status"]);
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
  const saved = path.join(s.home, "herdr-grid-toolkit", "backups", backups().find((b) => !before.includes(b)), "layouts", "grid-toolkit.json");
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
  const file = path.join(s.home, "layouts", "grid-toolkit.json");
  fs.writeFileSync(file, JSON.stringify(old, null, 2));
  const before = s.snapshot();
  const r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /changed by hand.*--rebuild/);
  assert.deepEqual(s.read("layouts/grid-toolkit.json"), removeUsageSlot(old), "only the Toolkit's Usage Bar slot went (D22), nothing else");
  delete before["grid-toolkit.json"];
  assert.deepEqual(Object.fromEntries(Object.entries(s.snapshot()).filter(([name]) => name !== "grid-toolkit.json")), before, "no other layout rewritten");

  // Herdr running and showing the layout: an error it reports after the move puts every file back.
  const h = standalone(t);
  assert.equal(h.run("install", "all").status, 0);
  await preD18(h);
  const kit = new Toolkit({ home: h.home, log: () => {}, env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(h.home, "claude") } });
  let loaded = false;
  kit.herdr = ([command, ...rest]) => {
    if (command === "--version") return { code: 0, out: "herdr-app 0.1.20" };
    if (command === "status") {
      const moved = gridIntegration.toolkitDesign(JSON.parse(fs.readFileSync(path.join(h.home, "layouts", "grid-toolkit.json"), "utf8")));
      loaded ||= moved;
      return { code: 0, out: JSON.stringify({ layout: "grid-toolkit", errors: moved ? ["layout grid-toolkit: bad"] : [] }) };
    }
    if (command === "check") return { code: 0, out: "check passed" };
    return { code: 0, out: "" };
  };
  const all = h.snapshot(), manifest = h.manifest();
  assert.throws(() => kit.install(["toolkit-layout", "terminal-grid", "machine-login"]), /put back|되돌/);
  assert.ok(loaded, "the new design was written and read");
  assert.deepEqual(h.snapshot(), all, "every layout back as it was");
  assert.deepEqual(h.manifest(), manifest);
});

// ---- D17: herdr-git, optional ------------------------------------------------------------------------

/** herdr-git's own panels, as its installer put them in its git-tools layout (the real Windows file). */
const gitSourceOf = (tree) => ({ log: findNode(tree, "git-log"), changes: findNode(tree, "changes").content, files: findNode(tree, "files").content });

test("D17: herdr-git's own panels go into the Toolkit layout hidden, the Git buttons left of the Grid's mode buttons, and come out exactly", async () => {
  const source = gitSourceOf(WINDOWS("git-tools.pre-dock.json"));
  const base = WINDOWS("main.json");
  const added = gridIntegration.addGitPanels(installGrid(base, "x"), source);
  const tree = added.tree;
  assert.deepEqual(findNode(tree, "git-work").children.map((c) => c.id), ["work-body", "git-log"], "herdr-git's ids: its Mod finds them");
  assert.equal(findNode(tree, "git-log").hidden, true, "closed until opened");
  assert.deepEqual([findNode(tree, "changes").content, findNode(tree, "files").content], [source.changes, source.files]);
  assert.deepEqual(added.original, { changes: findNode(base, "changes").content, files: findNode(base, "files").content });
  assert.deepEqual(findNode(tree, "toolkit-status").children.map((c) => c.id), ["tg-git-buttons", "git-vcs-widget", "tg-git-log-button", "tg-bar"], "bottom row, left of the mode buttons");
  assert.deepEqual(findNode(tree, "tg-tab-mode"), findNode(installGrid(base, "x"), "tg-tab-mode"), "the top row is not touched");
  assert.equal(gridIntegration.addGitPanels(tree, source), null, "once");
  // Both modes keep the Git buttons; the tab bar and the Grid toolbar still take turns (D9-2).
  const grid = setIntegratedMode(tree, normalize(), true, 13);
  assert.equal(findNode(grid, "tg-tab-mode").active, "tg-grid-toolbar");
  assert.ok(findNode(grid, "tg-git-buttons"));
  const normal = setIntegratedMode(grid, normalize(), false);
  assert.equal(findNode(normal, "tg-tab-mode").active, "tabs");
  assert.deepEqual(removeUsageSlot(oldUsageSlot(normal)), normal, "an earlier Usage Bar slot comes out from beside the Git buttons (D22)");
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
  const toolkit = (s) => s.read("layouts/grid-toolkit.json");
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
  assert.match(c.run("status").stdout, /herdr-git\s+panels in the grid-toolkit layout/);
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
  assert.equal(c.has("layouts/grid-toolkit.json"), false);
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

test("D66: a herdr-git check that doesn't pass leaves the Toolkit layout as it is; only a herdr-git that is gone takes its panels out", (t) => {
  const s = standalone(t);
  fs.writeFileSync(path.join(s.home, "layouts", "git-tools.json"), JSON.stringify(WINDOWS("git-tools.pre-dock.json")));
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "mod.json"), "{}");
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "main.js"), "// herdr-git\n");
  // The installer in this process, with Herdr's answers given here: only herdr-git's check varies.
  let gitCheck = { code: 0, out: "check passed\n", err: "" }, asked = 0;
  const update = () => {
    const lines = [];
    const kit = new Toolkit({ home: s.home, app: true, platform: "darwin", log: (line) => lines.push(line), env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(s.home, "claude") } });
    kit.herdr = (args) => {
      if (args[0] === "--version") return { code: 0, out: "herdr-app 0.1.20\n", err: "" };
      if (args[0] === "status") return { code: 0, out: JSON.stringify({ layout: "main", errors: [] }), err: "" };
      if (args[0] === "check" && path.basename(args[1]) === "git-tools") { asked++; return gitCheck; }
      return { code: 0, out: "", err: "" };
    };
    kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
    return lines.join("\n");
  };
  const toolkit = () => s.read("layouts/grid-toolkit.json");
  const backups = () => fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups")).length;
  // Not loading yet: nothing is added, and it is said.
  gitCheck = { code: 1, out: "", err: "error: main.js: load failed" };
  assert.match(update(), /did not pass herdr-app check[^]*exit 1, error: main\.js: load failed/);
  assert.equal(findNode(toolkit(), "tg-git-buttons"), null);
  // A check that ended on a signal prints nothing: the signal is said (herdr() keeps it from spawnSync).
  gitCheck = { code: 1, out: "", err: "", signal: "SIGSEGV" };
  assert.match(update(), /did not pass herdr-app check[^]*signal SIGSEGV/);
  if (process.platform !== "win32") {
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-d66-"));
    t.after(() => fs.rmSync(bin, { recursive: true, force: true }));
    fs.writeFileSync(path.join(bin, "herdr-app"), "#!/bin/sh\nkill -SEGV $$\n", { mode: 0o755 });
    const saved = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${saved}`;
    try { assert.equal(new Toolkit({ home: s.home, log: () => {} }).herdr(["check", "x"]).signal, "SIGSEGV"); }
    finally { process.env.PATH = saved; }
  }
  gitCheck = { code: 0, out: "check passed\n", err: "" };
  assert.match(update(), /herdr-git: its Git panels/);
  assert.ok(findNode(toolkit(), "tg-git-buttons") && findNode(toolkit(), "git-log"));
  // The panels are in. One check that doesn't pass (an error, or no answer in time): nothing changes.
  update(); // (the manifest lists the backup the adding run made)
  const withGit = s.snapshot(), manifest = JSON.stringify(s.manifest()), kept = backups();
  asked = 0;
  for (const answer of [{ code: 1, out: "", err: "spawnSync herdr-app ETIMEDOUT" }, { code: 1, out: "", err: "error: main.js: load failed" }]) {
    gitCheck = answer;
    assert.doesNotMatch(update(), /no longer usable/);
    assert.deepEqual(s.snapshot(), withGit, "the layout keeps herdr-git's panels");
    assert.equal(JSON.stringify(s.manifest()), manifest);
    assert.equal(backups(), kept, "no change, no new backup");
  }
  assert.equal(asked, 0, "with nothing to change for herdr-git, its check isn't even asked");
  // Gone for real (its Mod removed): the panels come out, whatever a check would say.
  fs.rmSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  assert.match(update(), /no longer usable/);
  assert.equal(findNode(toolkit(), "tg-git-buttons"), null);
  assert.equal(s.manifest().features["toolkit-layout"].git, undefined);
});

test("D17: the Git buttons show only while herdr-git's Mod is there, run herdr-git's own steps, and leave Changes to Herdr's tab bar when it shows one", async () => {
  let sharedRoom;
  const split = gridIntegration.addGitPanels(installGrid(WINDOWS("main.json"), "x"), gitSourceOf(WINDOWS("git-tools.pre-dock.json"))).tree;
  // A layout from before D26: one block draws Changes and Git.
  const added = structuredClone(split);
  findNode(added, "toolkit-status").children = findNode(added, "toolkit-status").children.filter((c) => c.id !== "tg-git-log-button");
  const render = async ({ mod = true, panels = [], tree = added, part = null, early = null } = {}) => {
    const texts = [], clicks = {}, runs = [];
    let last = null, size = null;
    const element = new Proxy({}, { get: (_t, name) => (...args) => {
      if (name === "child" && typeof args[0] === "string") texts.push(args[0]);
      if (name === "on_size_change") size = args[0];
      if (name === "when") return args[0] ? args[1](element) : element;
      if (name === "on_click") clicks[last] = args.at(-1);
      return element;
    } });
    const View = loadMod("../grid-toolkit/mods/terminal-grid/main.js", {
      ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
      View: class {}, Button: { new: (id) => { last = id; return element; } }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
      props: () => ({ role: "git", ...(part && { part }) }), theme: () => ({}), checking: () => false, layout: () => tree,
      shared: (key) => key === "workspace.panels" ? panels : key === "terminal-grid.top-room" ? sharedRoom ?? null : null, setShared() {}, settings: () => ({ zoom: 1 }),
      appWindow: () => ({ platform: "windows", titlebar: "none" }), appHome: () => "/h",
      readTextFile: (file) => Promise.resolve(mod && file === "/h/mods/git-tools/mod.json" ? "{}" : null),
      run: (name, args) => runs.push([name, args]),
    });
    const view = new View();
    const tasks = [];
    view.init({}, { notify() {}, timer: { every() {}, after() {} }, spawn: (fn) => tasks.push(fn({ notify() {} })) });
    // `early`: the first frame and its measure come before the look at herdr-git's Mod (an app start).
    if (early) { view.render({}); size(early); }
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
  assert.deepEqual(JSON.parse(JSON.stringify(gone.runs)), [["layout.resize", { id: "tg-git-buttons", px: 0 }]], "nothing shown: no gap left, at the look (D38)");
  // D19: the row meter's call decides how they show.
  const roomed = async (room) => {
    const r = await (async () => { sharedRoom = room; try { return await render(); } finally { sharedRoom = undefined; } })();
    return r.texts;
  };
  assert.deepEqual(await roomed("icons"), [], "icons only: names stay in the tooltips");
  assert.deepEqual(await roomed("labels"), ["Changes", "Git"]);
  const hidden = await (async () => { sharedRoom = "hidden"; try { return await render(); } finally { sharedRoom = undefined; } })();
  assert.deepEqual(hidden.texts, []);
  // D26: with the Git button in its own block, right of the branch widget, each block draws its own.
  assert.deepEqual((await render({ tree: split })).texts, ["Changes"]);
  const log = await render({ tree: split, part: "log" });
  assert.deepEqual(log.texts, ["Git"]);
  log.clicks["tg-git-log"]();
  assert.deepEqual(JSON.parse(JSON.stringify(log.runs)), [["layout.toggle", { id: "git-log" }]]);
  assert.deepEqual(log.widgetRuns, [], "the widget is the Changes block's to show");
  assert.deepEqual((await render({ tree: split, panels: ["files", "changes"] })).texts, [], "Herdr's tab bar has Changes: the block draws nothing");
  const narrow = structuredClone(added);
  findNode(narrow, "tg-git-buttons").size = { px: 0 };
  assert.deepEqual(JSON.parse(JSON.stringify((await render({ tree: narrow })).runs)), [["layout.resize", { id: "tg-git-buttons", px: 150 }]],
    "herdr-git back: room first, then measured");
  // D38: a block that draws nothing (Herdr's tab bar has Changes, Git in its own block) gets no room, and
  // one left wide gives it back once herdr-git is known, from the measure taken before that.
  const quiet = structuredClone(split);
  findNode(quiet, "tg-git-buttons").size = { px: 0 };
  assert.deepEqual((await render({ tree: quiet, panels: ["files", "changes"] })).runs, [], "nothing to draw: no room made");
  const wide = structuredClone(split);
  findNode(wide, "tg-git-buttons").size = { px: 150 };
  assert.deepEqual(JSON.parse(JSON.stringify((await render({ tree: wide, panels: ["files", "changes"], early: { width: 0, height: 0 } })).runs)),
    [["layout.resize", { id: "tg-git-buttons", px: 0 }]], "an empty 150 px gap after a start closes");
  // A block that draws Git keeps its room though its first measure (before herdr-git was known) was 0.
  const started = await render({ tree: split, part: "log", panels: ["files", "changes"], early: { width: 0, height: 0 } });
  assert.deepEqual(started.runs, [], "the Git button's block is not closed");
  assert.deepEqual(started.texts, ["Git"]);
});

test("toolkit-layout: the layout on screen is neither rebuilt nor removed", (t) => {
  const { kit, write, read } = fixture(t);
  fs.cpSync(new URL("../grid-toolkit/mods/machine-login/", import.meta.url), path.join(kit.source, "grid-toolkit", "mods", "machine-login"), { recursive: true });
  write("layouts/main.json", WINDOWS("main.json"));
  kit.install(["terminal-grid", "toolkit-layout"]);
  kit.appState = () => ({ version: "0.1.20", running: true, layout: "grid-toolkit" });
  const tree = read("layouts/grid-toolkit.json");
  assert.throws(() => kit.install(["toolkit-layout"], { rebuild: true }), /shown now/);
  assert.throws(() => kit.uninstall(["toolkit-layout"]), /shown now/);
  assert.deepEqual(read("layouts/grid-toolkit.json"), tree);
  assert.throws(() => kit.uninstall(["terminal-grid"]), /toolkit-layout/);
});

const settled = () => new Promise((resolve) => setImmediate(resolve));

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

test("Grid (D9): a frame while the leave is still being written doesn't pull the selection back to a cell", async () => {
  // Seen on macOS: picking a space whose agent was working (Mods redraw on its status) left the Grid on the
  // cell's space, because a frame between the leave and its layout write read the pick as a lost keyboard.
  const grid = gridHarness();
  grid.tree = setIntegratedMode(installGrid(original), normalize(), true, 13);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  grid.runs.length = 0;
  grid.plan.push("hang");                                                         // the leave's layout.set still running
  const pick = { space: "s9", tab: "tab9", pane: "p9", terminal: "a9" };
  await show(pick);
  await show(pick);                                                               // an agent's status redraws every Mod
  assert.deepEqual(grid.runs, [], "the pick stays shown");
  assert.equal(grid.shares.filter((key) => key === "terminal-grid.focus-empty").length, 0, "no empty cell is asked for the keyboard");
});

test("Grid (D37): a smaller size or another cell zoomed takes the keyboard's cell off screen: the Grid stays and a shown cell gets it", async () => {
  for (const hide of [(state) => setPreset(state, "1x1"), (state) => ({ ...state, zoom: 0 })]) {
    const state = assign(assign(setPreset(normalize(), "1x2"), 0, ref(1)), 1, ref(2));
    const grid = gridHarness(state);
    grid.tree = setIntegratedMode(installGrid(original), state, true, 13);
    const bar = grid.bar();
    const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
    const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
    await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
    await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
    grid.state = hide(state);
    grid.tree = setIntegratedMode(installGrid(original), grid.state, true, 13);
    grid.runs.length = 0;
    await show({ space: "s2", tab: "tab2", pane: "p2", terminal: "t2" });        // Herdr moved it to the hidden pane
    assert.equal(grid.active(), true, "no pick: the Grid stays");
    assert.deepEqual(JSON.parse(JSON.stringify(grid.runs.at(-1))), ["pane.focus", { terminal: "t1" }], "the cell still shown gets the keyboard");
    assert.equal(grid.state.cells[1].address, "t2", "the hidden cell keeps its terminal");
  }
});

test("Grid picker (UX-01): machine, then space, then terminal; folds per machine; search keeps the tree and the folds", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const space = (id, name, machine) => ({ id, name, machine, tabs: [{ id: `tab-${id}`, name: "1" }] });
  const pane = (n, id) => ({ terminal: `t${n}`, pane: `p${n}`, tab: `tab-${id}`, program: { name: `agent${n}` } });
  const { texts, buttons: clicks, calls, view, cx } = renderTexts(GRID, "picker", new Map(), {}, {
    spaces: () => [space("r", "app", "zeta"), space("l", "home", undefined), space("m", "app", "m3")],
    panes: () => [pane(1, "r"), pane(2, "l"), pane(3, "m")],
  });
  const shown = () => texts.filter((text) => ["This computer", "home", "app", "m3", "zeta", "agent1", "agent2", "agent3"].includes(text))
    .filter((text, i, all) => text !== all[i - 1]);   // a machine header's label, then its name
  const again = (query = "") => { texts.length = 0; view.search = { value: () => query, focus() {} }; view.render(cx); return shown(); };
  assert.deepEqual(shown(), ["This computer", "home", "agent2", "m3", "app", "agent3", "zeta", "app", "agent1"], "this computer first, same-named spaces apart");
  clicks["tg-pick-machine-m3"]({}, cx);
  assert.deepEqual(again(), ["This computer", "home", "agent2", "m3", "zeta", "app", "agent1"], "m3 folded");
  const headers = () => calls.filter(([name]) => name === "disabled").map(([, value]) => value);
  calls.length = 0;
  assert.deepEqual(again("m3"), ["m3", "app", "agent3"], "a machine's name finds its terminals, unfolded, as a tree");
  assert.deepEqual(headers(), [true], "while searching the header can't fold, and says so");
  assert.ok(calls.some(([name, value]) => name === "opacity" && value < 1), "its chevron is dimmed");
  clicks["tg-pick-machine-m3"]({}, cx);
  calls.length = 0;
  assert.deepEqual(again("m3"), ["m3", "app", "agent3"], "a click while searching folds nothing");
  calls.length = 0;
  again();
  assert.deepEqual(headers(), [false, false, false]);
  assert.ok(!calls.some(([name]) => name === "opacity"));
  assert.deepEqual(again("app"), ["m3", "app", "agent3", "zeta", "app", "agent1"]);
  assert.deepEqual(again("computer"), ["This computer", "home", "agent2"]);
  assert.deepEqual(again(), ["This computer", "home", "agent2", "m3", "zeta", "app", "agent1"], "the fold is back after the search");
  clicks["tg-pick-machine-m3"]({}, cx);
  assert.equal(again().length, 9);
});

test("Grid (D39): pick with cell 1 removed and every shown cell full opens the picker for a cell that is shown", async () => {
  const state = { ...assign(assign(setPreset(normalize(), "1x3"), 1, ref(1)), 2, ref(2)), removed: [0] };
  const grid = gridHarness(state);
  grid.tree = setIntegratedMode(installGrid(original), state, true, 13);
  await grid.bar().command("pick", asyncCx(grid.clock));
  assert.equal(grid.overlays.length, 1);
  assert.equal(grid.overlays[0].props.cell, 1, "the first cell shown, not the removed one");
  assert.deepEqual(JSON.parse(JSON.stringify(grid.state ?? state)).removed, [0], "nothing restored");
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

test("D60: entering the Grid gives the keyboard to the cell of what is selected, and a pick meanwhile wins", async () => {
  const two = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  const setup = (state = two) => {
    const grid = gridHarness(state);
    const bar = grid.bar();
    const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
    const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
    return { grid, bar, cx, show };
  };
  const focusRuns = (grid) => grid.runs.filter(([name]) => name === "pane.focus").map(([, args]) => args.terminal);
  // The terminal of the second cell had the keyboard in normal mode: its cell, not the first.
  let { grid, bar, cx, show } = setup();
  await show({ space: "s2", tab: "tab2", pane: "p2", terminal: "t2" });
  await bar.command("enter", cx);
  await show({ space: "s2", tab: "tab2", pane: "p2", terminal: "t2" });
  assert.deepEqual(focusRuns(grid), ["t2"]);
  assert.equal(grid.active(), true);
  // A tab the Grid doesn't show, in a space it does: that space's cell.
  ({ grid, bar, cx, show } = setup());
  await show({ space: "s2", tab: "tab9", pane: "p9", terminal: "t9" });
  await bar.command("enter", cx);
  await show({ space: "s2", tab: "tab9", pane: "p9", terminal: "t9" });
  assert.deepEqual(focusRuns(grid), ["t2"]);
  assert.ok(grid.runs.some(([name, args]) => name === "tab.select" && args.id === "tab2"));
  // Back from another layout: a new bar copy, the Grid already shown, the keyboard on the second shell.
  ({ grid, bar, cx, show } = setup());
  await bar.command("enter", cx);
  const back = grid.bar();
  grid.focus = { space: "s2", tab: "tab2", pane: "p2", terminal: "t2" };
  back.render(cx); await settled(); await settled();
  assert.equal(focusRuns(grid).at(-1), "t2");
  // A space picked right after entering, while the Grid's own move settles, is the person's pick.
  ({ grid, bar, cx, show } = setup());
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.deepEqual(focusRuns(grid), ["t1"]);
  await show({ space: "s2", tab: "tab2", pane: "p2", terminal: "t2" });
  assert.deepEqual(focusRuns(grid), ["t1", "t2"], "not sent back to the first cell");
  assert.equal(grid.active(), true);
  // A zoomed cell is the only one shown: it takes the keyboard, never the hidden selected terminal.
  ({ grid, bar, cx, show } = setup({ ...two, zoom: 1 }));
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.deepEqual(focusRuns(grid), ["t2"]);
});

test("D61: a cell menu left open goes when the Grid is left, closing itself by its own id", async () => {
  const grid = gridHarness(assign(assign(normalize(), 0, ref(1)), 1, ref(2)));
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  grid.menu = "overlay-7";                                    // a header opened its menu
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  assert.equal(grid.menu, "overlay-7", "on the Grid it stays");
  await bar.command("leave", cx);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(grid.menu, null, "the bar clears the key (a redraw of every Mod)");
  assert.deepEqual(grid.closed, [], "the bar never closes an overlay by a stored id");
  // Left without the Grid's own leave (a layout set from outside, a pick): the same.
  await bar.command("enter", cx);
  grid.menu = "overlay-8";
  findNode(grid.tree, "tg-git-terminal-mode").active = "main";
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(grid.menu, null);
});

test("D61: the cell menu, drawn off the Grid, closes itself once; closed any way, it takes its id out of the key", async () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const store = new Map([["terminal-grid.cell-menu", "o5"]]);
  const closed = [];
  const off = { checking: () => false, closeOverlay: (id) => closed.push(id),
    layout: () => setIntegratedMode(installGrid(original), assign(setPreset(normalize(), "2x2"), 0, ref(1)), false) };
  const r = renderTexts(GRID, "cell-actions", store, { terminal: "t1", overlay: "o5" }, off);
  r.timers.splice(0).forEach((fn) => fn(r.cx));
  r.view.render(r.cx); r.timers.splice(0).forEach((fn) => fn(r.cx));
  assert.deepEqual(closed, ["o5"], "its own id, once");
  await r.view.close();
  assert.equal(store.get("terminal-grid.cell-menu"), null);
  // On the Grid it stays open; another menu's id in the key is left alone.
  const kept = new Map([["terminal-grid.cell-menu", "o9"]]);
  const on = renderTexts(GRID, "cell-actions", kept, { terminal: "t1", overlay: "o6" }, { checking: () => false, closeOverlay: (id) => closed.push(id) });
  on.timers.forEach((fn) => fn(on.cx));
  assert.deepEqual(closed, ["o5"]);
  await on.view.close();
  assert.equal(kept.get("terminal-grid.cell-menu"), "o9");
});

test("Grid (D23): entering keeps the Grid when the space changed before it with no frame between; D9 and D9-1 still leave", async () => {
  // Herdr redraws the bar (and so its D9 check) only when it renders it: with the screen locked, the
  // window hidden, or a command doing it, the space can change in normal mode with no frame between.
  const two = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  const grid = gridHarness(two);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  const elsewhere = { space: "s9", tab: "tab9", pane: "p9", terminal: "t9" };
  const here = { space: "s1", tab: "tab1", pane: "p-here", terminal: "t-here" };    // a normal pane has the keyboard
  await show(elsewhere);                                     // the bar's last frame: another space, normal mode
  grid.focus = here;                                         // picked since, no frame (locked screen, a command)
  await bar.command("enter", cx);
  assert.equal(grid.active(), true);
  assert.deepEqual(grid.focused, [], "D60: entering asks for no cell itself");
  await show(here);                                          // the first frame in Grid mode, keyboard still on the pane
  assert.equal(grid.runs.at(-1)[0] + " " + grid.runs.at(-1)[1].terminal, "pane.focus t1", "the first Grid frame: the cell of the selected space");
  assert.equal(grid.active(), true, "a change from before the Grid was entered is no pick");
  await show(here);
  assert.equal(grid.active(), true);
  // The first direction key from there, and the next ones: from cell to cell.
  await bar.command("direction-right-pane", cx);
  assert.equal(grid.focused.at(-1), "t1", "nothing focused yet: the first cell");
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  await bar.command("direction-right-pane", cx);
  assert.equal(grid.focused.at(-1), "t2");
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t2" });
  await bar.command("direction-left-pane", cx);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  assert.equal(grid.active(), true, "moving between cells keeps the Grid");
  // D9 still: another space picked while the Grid shows (one no cell shows: D34).
  await show({ space: "s3", tab: "tab3", pane: "p3", terminal: "a3" });
  assert.equal(grid.active(), false, "another space picked in Grid mode leaves");
  // Back in, then the shown agent picked again (D9-1) still leaves.
  await bar.command("toggle", cx);
  assert.equal(grid.active(), true);
  await show({ space: "s3", tab: "tab3", pane: "p3", terminal: "a3" });
  assert.equal(grid.active(), true, "re-entering in the same place stays");
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  await show({ space: "s1", tab: "tab1", pane: "p-agent", terminal: "a1" });
  assert.equal(grid.active(), false, "re-picking the shown agent from a cell leaves (D9-1)");
  // And right after entering, another space picked once the Grid shows still leaves.
  await bar.command("enter", cx);
  await show({ space: "s3", tab: "tab3", pane: "p3", terminal: "a3" });
  await show({ space: "s4", tab: "tab4", pane: "p4", terminal: "a4" });
  assert.equal(grid.active(), false, "a pick after the first Grid frame leaves");
  assert.deepEqual(gridIntegration.gridActive(grid.tree), false);
  assert.ok(findNode(grid.tree, "tg-grid-content"), "the Grid and its cells stay for next time");
});

test("Grid (D23): the Grid button and its toggle bring a saved Grid straight back, ask its size only the first time, and go back", async () => {
  const two = assign(assign(setPreset(normalize(), "2x3"), 0, ref(1)), 4, ref(2));
  const grid = gridHarness(two);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  const cells = () => JSON.stringify(findNode(grid.tree, "tg-grid"));
  // Nothing saved yet: the rows-and-columns picker, nothing else.
  grid.saved = false;
  await bar.command("toggle", cx);
  assert.equal(grid.active(), false);
  assert.deepEqual(grid.overlays.map((o) => o.props.role), ["presets"], "the first time: choose the size");
  // Saved: straight back, no picker; again: normal mode; and again, as often as pressed.
  grid.saved = true;
  await bar.command("toggle", cx);
  assert.equal(grid.active(), true);
  const shown = cells();
  assert.ok(shown.includes('"terminal":"t1"') && shown.includes('"terminal":"t2"'), "its cells as they were");
  for (const want of [false, true, false, true]) {
    await bar.command("toggle", cx);
    assert.equal(grid.active(), want);
  }
  assert.equal(cells(), shown, "rows, columns, cells and sizes the same each time");
  assert.equal(grid.overlays.length, 1, "no picker once a Grid is saved");
  // Left by picking another space (D9, one no cell shows): the Grid stays saved and comes back as it was.
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  await show({ space: "s3", tab: "tab3", pane: "p3", terminal: "a3" });
  assert.equal(grid.active(), false);
  await bar.command("toggle", cx);
  assert.equal(grid.active(), true);
  assert.equal(cells(), shown);
  // The size stays reachable from inside the Grid: the toolbar's picker.
  bar.command("sizes", cx);
  assert.equal(grid.overlays.at(-1).props.role, "presets");
  // The mode block's Grid button is that same toggle (no popup of its own); the toolbar's size button opens the picker.
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const normal = renderTexts(GRID, "bar", new Map());
  normal.clicks["tg-grid-mode"](null, normal.cx);
  assert.deepEqual(normal.runs, [["terminal-grid.toggle"]]);
  const tools = renderTexts(GRID, "controls", new Map(), { integrated: false });
  tools.clicks["tg-presets"](null, tools.cx);
  assert.deepEqual(tools.runs, [["openOverlay", "presets"]]);
});

test("Grid (D34): a cell taking the keyboard shows its space and tab; a pick the Grid shows keeps the Grid; leaving shows the Grid's shell", async () => {
  // Two cells: t1 (space s1, tab1) and t2 (space s2, tab2), as the harness's shells place them.
  const two = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  const grid = gridHarness(two);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  const runs = () => JSON.parse(JSON.stringify(grid.runs.splice(0)));
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  assert.deepEqual(runs(), [], "the cell's own space and tab already show");
  // A click on t2's cell: its space and tab show (the Spaces sidebar marks it), the keyboard back in the cell.
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t2" });
  assert.deepEqual(runs(), [["space.select", { id: "s2" }], ["tab.select", { id: "tab2" }], ["pane.focus", { terminal: "t2" }]]);
  // Herdr moved the keyboard to tab2's pane on the way: the bar's own change, sent back, the Grid stays.
  await show({ space: "s2", tab: "tab2", pane: "p2", terminal: "t2" });
  assert.equal(grid.active(), true, "its own change is no pick");
  assert.deepEqual(runs(), [["pane.focus", { terminal: "t2" }]]);
  await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
  await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
  assert.deepEqual(runs(), [], "settled: nothing more");
  // The sidebar: a space a cell shows keeps the Grid, its cell gets the keyboard.
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(grid.active(), true, "a space in the Grid keeps the Grid");
  assert.deepEqual(runs(), [["pane.focus", { terminal: "t1" }]]);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  // Picked by its space only (another tab or pane of it shown): that space's cell.
  await show({ space: "s2", tab: "tab-other", pane: "p-other", terminal: "a-other" });
  assert.equal(grid.active(), true);
  assert.deepEqual(runs(), [["tab.select", { id: "tab2" }], ["pane.focus", { terminal: "t2" }]]);
  await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
  // Re-picking, in the shown space, an agent no cell shows still leaves (D9-1); so does a space no cell shows.
  await show({ space: "s2", tab: "tab2", pane: "p-agent", terminal: "a9" });
  assert.equal(grid.active(), false, "an agent the Grid doesn't show: its tab");
  assert.deepEqual(runs(), [], "a pick leaving shows what was picked, nothing else");
  await bar.command("enter", cx);
  await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
  runs();
  await show({ space: "s9", tab: "tab9", pane: "p9", terminal: "a9" });
  assert.equal(grid.active(), false, "a space the Grid doesn't show: normal tabs");
  assert.deepEqual(runs(), []);
  // Leaving with the button, shortcut or command shows the Grid's selected shell: space, tab, pane.
  await bar.command("enter", cx);
  await show({ space: "s9", tab: "tab9", pane: "p9", terminal: "a9" });
  await show({ space: "s9", tab: "tab9", pane: null, terminal: "t2" });
  runs();
  await bar.command("toggle", cx);
  assert.equal(grid.active(), false);
  assert.deepEqual(runs(), [["space.select", { id: "s2" }], ["tab.select", { id: "tab2" }], ["pane.focus", { pane: "p2" }]]);
  // The keyboard off the cells at that moment (a toolbar, a popup): the last cell that had it.
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  grid.focus = { space: "s1", tab: "tab1", pane: null, terminal: null };
  runs();
  await bar.command("leave", cx);
  assert.deepEqual(runs(), [["space.select", { id: "s1" }], ["tab.select", { id: "tab1" }], ["pane.focus", { pane: "p1" }]]);
});

test("Grid (D35): the keyboard never stays on a terminal hidden behind the Grid", async () => {
  // Cells t1 (s1) and t2 (s2). In Grid mode a tab's pane is behind the Grid: a keyboard Herdr leaves on
  // one (a cell emptied, a cell whose terminal ended) goes to a cell still shown, else to an empty cell.
  const two = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  const grid = gridHarness(two);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  const runs = () => JSON.parse(JSON.stringify(grid.runs.splice(0)));
  const asked = () => grid.shares.splice(0).filter((key) => key === "terminal-grid.focus-empty").length;
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  runs(); asked();
  // A cell without the keyboard emptied: nothing moves.
  grid.state = gridCore.closeCell(two, 1);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  assert.deepEqual(runs(), [], "the keyboard stays where it is");
  // The keyboard's cell emptied (×): Herdr puts the keyboard on the tab's hidden pane; it goes to the cell left.
  grid.state = two;
  await show({ space: "s2", tab: "tab2", pane: null, terminal: "t2" });
  runs();
  grid.state = gridCore.closeCell(two, 1);
  await show({ space: "s2", tab: "tab2", pane: "p2", terminal: "t2" });
  assert.equal(grid.active(), true, "D24: emptying a cell never leaves the Grid");
  assert.deepEqual(runs(), [["space.select", { id: "s1" }], ["tab.select", { id: "tab1" }], ["pane.focus", { terminal: "t1" }]]);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  // The last cell emptied: no terminal to give it to, so the first empty cell takes it (once per pane).
  grid.state = gridCore.clearCells(two);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(grid.active(), true);
  assert.deepEqual(runs(), [], "no pane is focused");
  assert.equal(asked(), 1, "the empty cell is asked");
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(asked(), 0, "asked once, not on every frame");
  // Entering a Grid with nothing shown (Clear All earlier): the same.
  await bar.command("leave", cx);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  await bar.command("enter", cx);
  asked();
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(asked(), 1, "entering an empty Grid: the empty cell takes the keyboard");
  // A terminal added and picked takes the keyboard as before.
  grid.state = two;
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  assert.equal(grid.active(), true);
  assert.equal(asked(), 0);

  // The empty cell: only the first one on screen takes the keyboard, once per request.
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  // (The screen's cell 0 is a terminal block; the saved Grid has no terminal left.)
  const store = new Map([[gridCore.STATE_KEY, setPreset(normalize(), "2x2")], ["terminal-grid.focus-empty", { at: 5 }]]);
  assert.equal(renderTexts(GRID, "empty", store, { cell: 2 }).timers.length, 0, "not the others");
  assert.deepEqual(store.get("terminal-grid.focus-empty"), { at: 5 }, "the others leave it");
  assert.equal(renderTexts(GRID, "empty", store, { cell: 1 }).timers.length, 1, "the first empty cell");
});

test("Grid (D35): an empty-cell keyboard request is taken once, and never once a cell shows a terminal or the Grid is left", async () => {
  // Seen on Windows: × on the keyboard's cell, with an earlier request still in the shared state. The
  // new empty block in that cell (a new view, nothing taken yet) took the old request and the keyboard,
  // while Herdr's focus said the cell left: the keys typed there reached no terminal.
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const KEY = "terminal-grid.focus-empty";
  const emptyGrid = setPreset(normalize(), "2x2");
  // Taken: the request is spent, so a later empty cell (a new block, a new view) finds none.
  const store = new Map([[gridCore.STATE_KEY, emptyGrid], [KEY, { at: 5 }]]);
  assert.equal(renderTexts(GRID, "empty", store, { cell: 1 }).timers.length, 1, "the first empty cell takes it");
  assert.equal(store.get(KEY), null, "and spends it");
  assert.equal(renderTexts(GRID, "empty", store, { cell: 1 }).timers.length, 0, "a new empty cell: nothing to take");
  // Void: a cell still shows a terminal (the cell left after ×). Not taken, dropped; no time limit.
  const stale = new Map([[KEY, { at: 7 }]]);
  const left = renderTexts(GRID, "empty", stale, { cell: 1 });
  assert.equal(left.timers.length, 0, "the keyboard stays with the terminal's cell");
  assert.equal(stale.get(KEY), null, "the old request is dropped");

  // The bar drops a request still waiting once a cell has the keyboard (a terminal added to the empty
  // Grid), once a cell shows a terminal, and once the Grid is left, so none reaches the next Grid.
  const two = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  const grid = gridHarness(gridCore.clearCells(two));
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  const show = async (focus) => { grid.focus = focus; bar.render(cx); await settled(); await settled(); };
  await bar.command("enter", cx);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.ok(grid.emptyAsk?.at, "an empty Grid asks");
  grid.state = two;
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  assert.equal(grid.emptyAsk, null, "a cell took the keyboard: dropped");
  grid.state = gridCore.clearCells(two);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.ok(grid.emptyAsk?.at);
  grid.state = two;
  grid.runs.splice(0);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(grid.emptyAsk, null, "a cell shows a terminal again: dropped, that cell gets the keyboard");
  assert.deepEqual(JSON.parse(JSON.stringify(grid.runs.splice(0))).at(-1), ["pane.focus", { terminal: "t1" }]);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  grid.state = gridCore.clearCells(two);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.ok(grid.emptyAsk?.at);
  await bar.command("leave", cx);
  await show({ space: "s1", tab: "tab1", pane: "p1", terminal: "t1" });
  assert.equal(grid.emptyAsk, null, "the Grid left: dropped");
});

test("Grid (D24): Clear All Cells unassigns every cell after asking, keeps the Grid's shape, and an empty saved Grid still comes straight back", async () => {
  // Core: every slot (hidden ones too) empty; rows and columns, removed cells, sizes and fonts stay.
  let state = setPreset(normalize(), "3x3");
  state = assign(assign(assign(state, 0, ref(1)), 4, ref(2)), 8, ref(3));
  state = gridCore.removeEmpty(state, 1);
  state.ratios["3x3"] = { "row-0": { weight: 2 } };
  state.fonts["3x3"] = 11;
  state = setPreset(state, "2x2");                                // slot 8 is now hidden, still assigned
  const cleared = gridCore.clearCells(state);
  assert.deepEqual(cleared.cells.filter(Boolean), [], "shown and hidden cells alike");
  assert.deepEqual([cleared.preset, cleared.removed, cleared.ratios, cleared.fonts], [state.preset, state.removed, state.ratios, state.fonts]);
  assert.deepEqual(setPreset(cleared, "3x3").cells.filter(Boolean), [], "growing back brings no earlier terminal");
  assert.equal(gridCore.hasAssigned(cleared), false);
  assert.equal(gridCore.hasAssigned(state), true);
  assert.deepEqual(gridCore.clearCells(cleared), cleared, "clearing an empty Grid changes nothing");

  // The Grid toolbar's eraser, next to the cell tools: it asks first (its own popup), Cancel changes
  // nothing, Clear empties the cells. The rows-and-columns popup only sizes.
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const store = new Map([[gridCore.STATE_KEY, state]]);
  const tools = renderTexts(GRID, "controls", store, { integrated: false });
  assert.ok(tools.texts.includes("Clear All Cells"), "its tooltip");
  tools.clicks["tg-clear-cells"](null, tools.cx);
  assert.deepEqual(tools.runs, [["openOverlay", "clear-cells"]]);
  assert.deepEqual(tools.writes, [], "asking changes nothing");
  const sizes = renderTexts(GRID, "presets", store);
  assert.equal(sizes.texts.some((text) => /clear/i.test(text)), false, "no Clear in the size popup");
  assert.equal(sizes.texts.includes("English"), false, "the language is in the settings popup, not the size popup");
  tools.runs.length = 0;
  tools.clicks["tg-settings"](null, tools.cx);
  assert.deepEqual(tools.runs, [["openOverlay", "settings"]]);
  const ask = renderTexts(GRID, "clear-cells", store);
  assert.ok(ask.texts.includes("Clear all cell assignments?") && ask.texts.includes("Running terminals will not be closed."));
  ask.writes.length = 0;
  ask.clicks["tg-clear-cancel"](null, ask.cx);
  assert.deepEqual(ask.writes, [], "cancel changes nothing");
  assert.equal(store.get(gridCore.STATE_KEY), state);
  ask.clicks["tg-clear-confirm"](null, ask.cx);
  assert.deepEqual(ask.writes, [gridCore.STATE_KEY], "only the Grid's saved state");
  assert.deepEqual(store.get(gridCore.STATE_KEY).cells.filter(Boolean), []);
  assert.equal(store.get(gridCore.STATE_KEY).preset, "2x2");
  // Nothing assigned: the eraser says so and opens nothing.
  const empty = renderTexts(GRID, "controls", new Map([[gridCore.STATE_KEY, cleared]]), { integrated: false });
  assert.ok(empty.texts.includes("No cell has a terminal"));
  empty.clicks["tg-clear-cells"](null, empty.cx);
  assert.deepEqual(empty.runs, [], "nothing to clear, no popup");
  // Korean.
  const ko = renderTexts(GRID, "clear-cells", new Map([[LANGUAGE_KEY, "ko"], [gridCore.STATE_KEY, state]]));
  assert.ok(ko.texts.includes("모든 셀의 터미널 할당을 초기화하시겠습니까?") && ko.texts.includes("초기화") && ko.texts.includes("취소"));
  assert.ok(renderTexts(GRID, "controls", new Map([[LANGUAGE_KEY, "ko"], [gridCore.STATE_KEY, state]]), { integrated: false }).texts.includes("모든 셀 초기화"));

  // D23 stays: an empty saved Grid is still a saved Grid, back at once and empty.
  const grid = gridHarness(cleared);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  await bar.command("toggle", cx);
  assert.equal(grid.active(), true);
  assert.deepEqual(grid.overlays, [], "no picker for an empty saved Grid");
  assert.equal(JSON.stringify(findNode(grid.tree, "tg-grid")).includes('"terminal":'), false, "no earlier terminal comes back");
  await bar.command("toggle", cx);
  await bar.command("toggle", cx);
  assert.equal(JSON.stringify(findNode(grid.tree, "tg-grid")).includes('"terminal":'), false);
  // Clearing the cell that has the keyboard: Herdr moves it to the tab's pane (seen on macOS). The Grid
  // emptied that cell itself, so this is no re-pick of the shown agent (D9-1): the Grid stays.
  const live = gridHarness(state);
  const lb = live.bar();
  const lcx = { ...asyncCx(live.clock), timer: { after: (_ms, fn) => fn(lcx), every() {} }, spawn: (fn) => fn(lcx) };
  const show = async (focus) => { live.focus = focus; lb.render(lcx); await settled(); await settled(); };
  await lb.command("enter", lcx);
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });       // the keyboard in cell 1
  live.state = cleared;                                                      // Clear All (or its ×)
  await show({ space: "s1", tab: "tab1", pane: "p-agent", terminal: "a1" }); // the fallback
  assert.equal(live.active(), true, "clearing never leaves the Grid");
  // While a cell still shows its terminal, the same move is a re-pick and leaves (D9-1 unchanged).
  live.state = state;
  await show({ space: "s1", tab: "tab1", pane: null, terminal: "t1" });
  await show({ space: "s1", tab: "tab1", pane: "p-agent", terminal: "a1" });
  assert.equal(live.active(), false);
});

test("--force only lets a hand-edited Toolkit layout go: every other protection stays", (t) => {
  const { kit, write, read, exists } = fixture(t);
  fs.cpSync(new URL("../grid-toolkit/mods/machine-login/", import.meta.url), path.join(kit.source, "grid-toolkit", "mods", "machine-login"), { recursive: true });
  write("layouts/main.json", WINDOWS("main.json"));
  kit.force = true;
  // A grid-toolkit.json the Toolkit didn't make is never taken over.
  write("layouts/grid-toolkit.json", { id: "mine", type: "row", children: [] });
  assert.throws(() => kit.install(["terminal-grid", "toolkit-layout"]), /wasn't made by the Toolkit/);
  assert.deepEqual(read("layouts/grid-toolkit.json"), { id: "mine", type: "row", children: [] });
  fs.rmSync(path.join(kit.home, "layouts", "grid-toolkit.json"));
  kit.install(["terminal-grid", "toolkit-layout"]);
  // The layout on screen: neither rebuilt nor removed, with --force or not.
  kit.appState = () => ({ version: "0.1.20", running: true, layout: "grid-toolkit" });
  assert.throws(() => kit.install(["toolkit-layout"], { rebuild: true }), /shown now/);
  assert.throws(() => kit.uninstall(["toolkit-layout"]), /shown now/);
  assert.ok(exists("layouts/grid-toolkit.json"));
  // A Mod file the person edited is never overwritten.
  kit.appState = () => ({ version: "0.1.20", running: true, layout: "git-tools" });
  fs.appendFileSync(path.join(kit.home, "mods", "terminal-grid", "core.js"), "\n// my change\n");
  fs.appendFileSync(path.join(kit.source, "grid-toolkit", "mods", "terminal-grid", "core.js"), "\n// a new version\n");
  assert.throws(() => kit.install(["terminal-grid"]), /core\.js/);
  // What --force is for: a hand-edited Toolkit layout, removed after a backup.
  const file = path.join(kit.home, "layouts", "grid-toolkit.json");
  const edited = read("layouts/grid-toolkit.json");
  findNode(edited, "sidebar-lists").children.push({ id: "mine", type: "block", content: { mod: "files" } });
  fs.writeFileSync(file, JSON.stringify(edited));
  kit.force = false;
  assert.throws(() => kit.uninstall(["toolkit-layout"]), /changed by hand/);
  kit.force = true;
  kit.backedUp = null;
  kit.uninstall(["toolkit-layout"]);
  assert.equal(exists("layouts/grid-toolkit.json"), false);
  const backup = kit.manifest().backups.map((rel) => path.join(kit.home, rel, "layouts", "grid-toolkit.json")).find((f) => fs.existsSync(f) && fs.readFileSync(f, "utf8").includes('"mine"'));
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
    const View = loadMod("../grid-toolkit/mods/terminal-grid/main.js", {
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
  // D27: herdr-git fits the block to what it shows itself: 4 px with no repository, a short branch
  // narrower than 240. The Toolkit leaves that width alone (before, it set 240 px again on every window
  // resize: an empty gap between Changes and Git), narrows or hides it only for room, and gives it back.
  const empty = structuredClone(shown);
  findNode(empty, "git-vcs-widget").size = { px: 4 };
  const none = meter(empty); none.view.measureRow(1400);
  assert.deepEqual(none.runs, [], "no repository: herdr-git's 4 px stay");
  const branch = structuredClone(shown);
  findNode(branch, "git-vcs-widget").size = { px: 90 };
  const tree = { current: branch };
  const live = meter(new Proxy({}, { get: (_t, key) => tree.current[key] }));
  live.view.measureRow(1400);
  assert.deepEqual(live.runs, [], "a short branch keeps its own width");
  live.view.measureRow(450);
  assert.deepEqual(JSON.parse(JSON.stringify(live.runs)), [["layout.resize", { id: "git-vcs-widget", px: 0 }]], "no room: hidden");
  findNode(tree.current, "git-vcs-widget").size = { px: 0 };
  live.runs.length = 0;
  live.view.measureRow(1400);
  assert.deepEqual(JSON.parse(JSON.stringify(live.runs)), [["layout.resize", { id: "git-vcs-widget", px: 90 }]], "room again: herdr-git's width back, not 240");
});

test("D21: update adds only the branch widget to a Toolkit layout that has herdr-git's panels, once; it goes and comes with herdr-git", (t) => {
  const gitTools = structuredClone(WINDOWS("git-tools.pre-dock.json"));
  const s = standalone(t, { git: gitTools });
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "mod.json"), "{}");
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "main.js"), "// herdr-git\n");
  assert.equal(s.run("install", "all").status, 0);
  const file = path.join(s.home, "layouts", "grid-toolkit.json");
  const ids = (tree) => findNode(tree, "toolkit-top").children.map((c) => c.id);
  let tree = s.read("layouts/grid-toolkit.json");
  const widget = findNode(tree, "git-vcs-widget");
  assert.deepEqual(widget.content, { mod: "git-tools", props: { view: "vcs-widget" } }, "herdr-git's own public view");
  assert.equal(widget.hidden, true, "authored hidden: shown by the Grid Mod while herdr-git's Mod is there");
  assert.deepEqual([widget.padding, widget.background], [[4, 0], "chrome"], "D28: level with the row's other buttons under herdr-git's bottom-aligned widget");
  assert.deepEqual(ids(tree).slice(ids(tree).indexOf("tg-git-buttons"), ids(tree).indexOf("tg-git-buttons") + 3), ["tg-git-buttons", "git-vcs-widget", "tg-git-log-button"],
    "D26: Changes, the branch widget, Git");
  // A layout from before D21: its panels, no widget. The update adds the widget only.
  findNode(tree, "toolkit-top").children = findNode(tree, "toolkit-top").children.filter((c) => c.id !== "git-vcs-widget");
  findNode(tree, "sidebar").size = { px: 300 };          // something the person set: kept
  fs.writeFileSync(file, JSON.stringify(tree));
  const keys = s.read("keys.json"), gitFile = s.snapshot()["git-tools.json"];
  const dirs = () => fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups")).length;
  const backupsBefore = dirs();
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /branch widget/);
  tree = s.read("layouts/grid-toolkit.json");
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
  assert.equal(findNode(s.read("layouts/grid-toolkit.json"), "git-vcs-widget"), null);
  fs.mkdirSync(path.join(s.home, "mods", "git-tools"), { recursive: true });
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "mod.json"), "{}");
  fs.writeFileSync(path.join(s.home, "mods", "git-tools", "main.js"), "// herdr-git\n");
  assert.equal(s.run("update", "all").status, 0);
  tree = s.read("layouts/grid-toolkit.json");
  assert.equal(JSON.stringify(tree).split('"git-vcs-widget"').length - 1, 1, "back, once");
  // D26: a D21 layout (widget before the one Git buttons block) is put in order on update; the widget's
  // state stays, nothing else moves, and a repeat changes nothing.
  const d21 = s.read("layouts/grid-toolkit.json");
  const row = findNode(d21, "toolkit-top");
  const w = row.children.find((c) => c.id === "git-vcs-widget");
  w.size = { px: 140 };
  row.children = row.children.filter((c) => c.id !== "git-vcs-widget" && c.id !== "tg-git-log-button");
  row.children.splice(row.children.findIndex((c) => c.id === "tg-git-buttons"), 0, w);
  fs.writeFileSync(file, JSON.stringify(d21));
  assert.equal(s.run("update", "all").status, 0);
  tree = s.read("layouts/grid-toolkit.json");
  assert.deepEqual(ids(tree).slice(ids(tree).indexOf("tg-git-buttons"), ids(tree).indexOf("tg-git-buttons") + 3), ["tg-git-buttons", "git-vcs-widget", "tg-git-log-button"]);
  assert.deepEqual(findNode(tree, "git-vcs-widget").size, { px: 140 });
  const ordered = s.snapshot();
  assert.equal(s.run("update", "all").status, 0);
  assert.deepEqual(s.snapshot(), ordered);
  // Still the Toolkit's own layout: removable without --force.
  r = s.run("uninstall", "toolkit-layout");
  assert.equal(r.status, 0, r.stderr);
});

// ---- D22: the Toolkit's own Usage Bar is gone; earlier installs are taken out ----------------------

/** Every file and folder under `home` but the Toolkit's backups, with its content (the manifest without
 *  its list of backups, which a run after one that made a backup brings up to date). */
const homeState = (home) => Object.fromEntries(Object.entries(snapshot(home))
  .filter(([name]) => !name.startsWith(path.join("herdr-grid-toolkit", "backups")))
  .map(([name, data]) => [name, name === path.join("herdr-grid-toolkit", "manifest.json") ? JSON.stringify({ ...JSON.parse(data), backups: null }) : data]));
const herdrBackups = (home) => fs.readdirSync(path.join(home, "herdr-grid-toolkit", "backups")).filter((name) => name !== "claude");

test("D22: update all takes an earlier install's Usage Bar out: statusLine first, the Toolkit's blocks, files and caches; a repeat changes nothing", (t) => {
  const s = standalone(t, { git: original });
  assert.equal(s.run("install", "all").status, 0);
  // A usage-bar block the person put in git-tools themselves: not the Toolkit's.
  const git = s.read("layouts/git-tools.json");
  findNode(git, "status-row").children.push({ id: "usage-bar", type: "block", content: { mod: "usage-bar" } });
  fs.writeFileSync(path.join(s.home, "layouts", "git-tools.json"), JSON.stringify(git));
  const usage = preD22Usage(s.home, { slots: ["grid-toolkit"] });
  const toolkit = s.read("layouts/grid-toolkit.json");
  assert.deepEqual(ids(toolkit, "status-row"), ["tg-toolkit-usage", "status"], "as installs before D22 had it");
  assert.match(s.run("status").stdout, /usage-bar\s+an earlier install's Usage Bar is still here: .* update all/);
  const backups = herdrBackups(s.home).length;

  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  // Claude Code: the Toolkit's statusLine gone, every other setting kept, the file backed up first.
  const settings = s.read("claude/settings.json");
  assert.deepEqual(settings, { theme: "dark", model: "opus" });
  const claudeBackups = fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups", "claude"));
  assert.equal(claudeBackups.length, 1);
  assert.equal(s.read(`herdr-grid-toolkit/backups/claude/${claudeBackups[0]}`).statusLine.command, usage.command);
  // Layouts: only the Toolkit's slot out; the person's own block, the Grid and the rest stay.
  assert.deepEqual(s.read("layouts/grid-toolkit.json"), removeUsageSlot(toolkit));
  assert.deepEqual(ids(s.read("layouts/grid-toolkit.json"), "status-row"), ["status"], "Herdr's status alone, no empty slot");
  assert.deepEqual(s.read("layouts/git-tools.json"), git);
  // Files and caches: the Mod folder held only the Toolkit's, so it is gone; a backup keeps it all.
  assert.equal(s.has("mods/usage-bar"), false);
  assert.equal(herdrBackups(s.home).length, backups + 1);
  const saved = path.join("herdr-grid-toolkit", "backups", herdrBackups(s.home).sort().at(-1), "installed-mods", "usage-bar");
  assert.ok(s.has(path.join(saved, "collect.mjs")) && s.has(path.join(saved, ".claude-quota.json")), "the backup has the Mod and its caches");
  assert.equal(s.manifest().features["usage-bar"], undefined);
  assert.deepEqual(Object.keys(s.manifest().features).sort(), ["machine-login", "terminal-grid", "toolkit-layout"]);
  assert.match(r.stdout, /no longer part of the Toolkit and was taken out \(9 files\)/);
  assert.match(r.stdout, /removed 2 usage cache files/);
  assert.match(r.stdout, /layouts git-tools still have a usage-bar block the Toolkit didn't add/);
  assert.doesNotMatch(s.run("status").stdout, /usage-bar/);
  // Again: nothing to do, nothing written, no backup.
  const after = homeState(s.home), count = herdrBackups(s.home).length;
  r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(homeState(s.home), after);
  assert.equal(herdrBackups(s.home).length, count);
  assert.equal(fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups", "claude")).length, 1, "statusLine not touched again");
  assert.doesNotMatch(r.stdout, /Usage Bar/);
});

test("D22 (U1): an earlier Usage Mod's files the Toolkit replaced come back; its other files and files changed since stay", (t) => {
  const { kit, home, write, read, exists } = fixture(t);
  kit.install(["git-tools"]);
  const layout = read(gitFile);
  findNode(layout, "status-row").children.push({ id: "usage-bar", type: "block", content: { mod: "usage-bar" } });
  write(gitFile, layout);
  const earlier = { "main.js": "// the earlier Usage Mod\n", "mod.json": '{"title":"Usage Bar"}', "collect.py": "# its helper\n" };
  preD22Usage(home, { originals: earlier, line: "none" });
  fs.appendFileSync(path.join(home, "mods/usage-bar/protocol.mjs"), "// changed by someone\n");
  const lines = [];
  kit.log = (line) => lines.push(line);
  // Herdr checks the Mod put back; a failure there is reported, not ours to fix or roll back.
  kit.app = true;
  kit.herdr = ([command, ...rest]) => command === "--version" ? { code: 0, out: "herdr-app 0.1.20" }
    : command === "check" ? { code: rest[0].endsWith("usage-bar") ? 1 : 0, out: "error: something", err: "" } : { code: 1, out: "", err: "No such file or directory" };
  kit.install([]);
  for (const [rel, data] of Object.entries(earlier)) assert.equal(fs.readFileSync(path.join(home, "mods/usage-bar", rel), "utf8"), data, rel);
  assert.match(fs.readFileSync(path.join(home, "mods/usage-bar/protocol.mjs"), "utf8"), /changed by someone/, "a file changed since is left");
  for (const rel of ["collect.mjs", "runtime.js", "icons", "i18n", ".claude-quota.json", ".claude-account.json"]) assert.equal(exists(`mods/usage-bar/${rel}`), false, rel);
  assert.ok(exists("herdr-grid-toolkit/backups/20261203-172525/mods/usage-bar/main.js"), "the backup of the original stays");
  assert.deepEqual(read(gitFile), layout, "its block stays, and shows it again");
  assert.equal(kit.manifest().features["usage-bar"], undefined);
  const said = lines.join("\n");
  assert.match(said, /put back: main\.js, mod\.json/);
  assert.match(said, /protocol\.mjs was changed since the Toolkit wrote it/);
  assert.match(said, /doesn't pass herdr-app check[\s\S]*error: something/);
  assert.doesNotMatch(said, /still have a usage-bar block/, "a Mod is there for it again");
  // A collector already running during that update can still write its cache after it (reproduced with
  // the old collect.mjs), here into the folder the earlier Mod keeps. Nothing tells that file from the
  // earlier Mod's own cache of the same name, so it stays (the other Mod's data comes first), and the
  // marker goes: later runs never look at that folder again.
  assert.equal(typeof kit.manifest().usageRetired, "number", "when the migration ran");
  fs.writeFileSync(path.join(home, "mods/usage-bar/.claude-quota.json"), '{"windows":[]}');
  for (let run = 0; run < 2; run++) {
    kit.backedUp = null;
    kit.install([]);
    assert.equal(fs.readFileSync(path.join(home, "mods/usage-bar/.claude-quota.json"), "utf8"), '{"windows":[]}', "kept: the folder is another Mod's");
  }
  assert.equal(kit.manifest().usageRetired, undefined);
  for (const [rel, data] of Object.entries(earlier)) assert.equal(fs.readFileSync(path.join(home, "mods/usage-bar", rel), "utf8"), data, `${rel} untouched`);
});

test("D22: caches written after the migration go only from a folder no other Mod holds; time and names alone never decide", (t) => {
  // A migrated home: the Toolkit's Usage Bar gone with its folder, the marker set.
  const setup = (minutesAgo) => {
    const { kit, home } = fixture(t);
    kit.app = false;
    fs.mkdirSync(path.join(home, "herdr-grid-toolkit"), { recursive: true });
    fs.writeFileSync(path.join(home, "herdr-grid-toolkit/manifest.json"),
      JSON.stringify({ version: "0.3.0", features: {}, backups: [], usageRetired: minutesAgo === true ? true : Date.now() - minutesAgo * 60_000 }));
    const dir = path.join(home, "mods/usage-bar");
    fs.mkdirSync(dir, { recursive: true });
    const run = () => { kit.backedUp = null; kit.install([]); };
    const marker = () => JSON.parse(fs.readFileSync(path.join(home, "herdr-grid-toolkit/manifest.json"), "utf8")).usageRetired;
    const backups = () => (fs.existsSync(path.join(home, "herdr-grid-toolkit/backups")) ? fs.readdirSync(path.join(home, "herdr-grid-toolkit/backups")).length : 0);
    return { kit, home, dir, run, marker, backups };
  };
  const externalMod = (dir) => {
    fs.writeFileSync(path.join(dir, "mod.json"), '{"name":"Usage Bar"}');
    fs.writeFileSync(path.join(dir, "main.js"), "// another Usage Mod");
  };
  // S1: the old collector, already running, writes its cache back where nothing else is: it goes.
  const s1 = setup(1);
  fs.writeFileSync(path.join(s1.dir, ".claude-quota.json"), '{"windows":[]}');
  s1.run();
  assert.equal(fs.existsSync(path.join(s1.dir, ".claude-quota.json")), false);
  assert.equal(typeof s1.marker(), "number", "kept while such a collector may still write");
  // S2: another Usage Mod put in the folder within those minutes, writing the same names: everything stays.
  const s2 = setup(1);
  externalMod(s2.dir);
  fs.writeFileSync(path.join(s2.dir, ".claude-quota.json"), '{"external":1}');
  fs.writeFileSync(path.join(s2.dir, ".claude-account.json"), '{"external":1}');
  s2.run();
  assert.equal(fs.readFileSync(path.join(s2.dir, ".claude-quota.json"), "utf8"), '{"external":1}');
  assert.equal(fs.readFileSync(path.join(s2.dir, ".claude-account.json"), "utf8"), '{"external":1}');
  assert.equal(s2.marker(), undefined, "the folder is another Mod's: the marker goes");
  // S3: the same, later on: stays.
  const s3 = setup(30);
  externalMod(s3.dir);
  fs.writeFileSync(path.join(s3.dir, ".claude-quota.json"), '{"external":3}');
  s3.run();
  assert.equal(fs.readFileSync(path.join(s3.dir, ".claude-quota.json"), "utf8"), '{"external":3}');
  assert.equal(s3.marker(), undefined);
  // Without another Mod, once the time is over the marker goes too (what was there is swept first).
  const late = setup(30);
  late.run();
  assert.equal(late.marker(), undefined);
  // S4: a marker from before it carried a time: nothing taken out, the marker goes.
  const s4 = setup(true);
  fs.writeFileSync(path.join(s4.dir, ".claude-quota.json"), '{"unknown":4}');
  s4.run();
  assert.equal(fs.readFileSync(path.join(s4.dir, ".claude-quota.json"), "utf8"), '{"unknown":4}');
  assert.equal(s4.marker(), undefined);
  // S5: repeats change nothing and back up nothing; the other Mod's files stay as they were.
  for (const x of [s2, s3, s4]) {
    const files = fs.readdirSync(x.dir).map((name) => [name, fs.readFileSync(path.join(x.dir, name), "utf8")]);
    const count = x.backups();
    x.run();
    x.run();
    assert.deepEqual(fs.readdirSync(x.dir).map((name) => [name, fs.readFileSync(path.join(x.dir, name), "utf8")]), files);
    assert.equal(x.backups(), count);
  }
  // A collector holding its lock: nothing goes yet, even where nothing else is.
  const locked = setup(1);
  fs.writeFileSync(path.join(locked.dir, ".claude-quota.json"), "{}");
  fs.writeFileSync(path.join(locked.dir, ".claude-quota.json.lock"), "");
  locked.run();
  assert.equal(fs.existsSync(path.join(locked.dir, ".claude-quota.json")), true);
});

test("D22: Claude Code's statusLine: the Toolkit's alone goes, one it ran alongside comes back, anything else stays", (t) => {
  const run = (setup) => {
    const fx = fixture(t);
    const usage = preD22Usage(fx.home, { line: setup.line ?? "toolkit" });
    if (setup.settings) fs.writeFileSync(usage.settings, JSON.stringify(setup.settings(usage)));
    const before = fs.existsSync(usage.settings) ? fs.readFileSync(usage.settings, "utf8") : null;
    fx.kit.install([]);
    return { ...fx, usage, before, now: fs.existsSync(usage.settings) ? fs.readFileSync(usage.settings, "utf8") : null };
  };
  let c = run({});
  assert.deepEqual(JSON.parse(c.now), { theme: "dark", model: "opus" }, "the Toolkit's alone: no statusLine, as before it");
  assert.equal(c.exists("mods/usage-bar"), false);
  c = run({ line: "wrapped" });
  assert.deepEqual(JSON.parse(c.now).statusLine, c.usage.mine, "the one it ran alongside is back");
  assert.equal(c.exists("herdr-grid-toolkit/claude-statusline.json"), false);
  // The person's own now, with the Toolkit's note of an earlier one still there: theirs stays, the note goes.
  c = run({ line: "wrapped", settings: () => ({ statusLine: { type: "command", command: "my-line" } }) });
  assert.equal(c.now, c.before);
  assert.equal(c.exists("herdr-grid-toolkit/claude-statusline.json"), false);
  assert.equal(c.exists("mods/usage-bar"), false);
  // Another Herdr home's collector: not this install's, left; this one's files go.
  c = run({ settings: () => ({ statusLine: { type: "command", command: '"/usr/local/bin/node" "/elsewhere/mods/usage-bar/collect.mjs" claude-statusline' } }) });
  assert.equal(c.now, c.before);
  assert.equal(c.exists("mods/usage-bar"), false);
  // No Claude Code here at all.
  c = run({ line: "none" });
  assert.equal(c.now, null);
  assert.equal(c.exists("mods/usage-bar"), false);
  assert.equal(linkedCollector('& "C:/node.exe" "C:/h/mods/usage-bar/collect.mjs" claude-statusline'), "C:/h/mods/usage-bar/collect.mjs", "the PowerShell form");
  assert.equal(linkedCollector('sh -c \'"node" "/h/mods/usage-bar/collect.mjs" claude-statusline; echo x\''), null, "a command built around it isn't the Toolkit's");
});

test("D22: while some statusLine may still run the collector, its files and caches stay recorded, and a later update finishes", (t) => {
  const { kit, home, exists, read } = fixture(t);
  kit.install(["git-tools"]);
  const lines = [];
  kit.log = (line) => lines.push(line);
  const usage = preD22Usage(home, { slots: ["git-tools"] });
  const left = () => fs.readdirSync(path.join(home, "mods/usage-bar")).sort();
  const held = [".claude-account.json", ".claude-quota.json", "collect.mjs", "protocol.mjs"];

  // Settings that aren't JSON: whether the Toolkit's line is in there can't be told.
  fs.writeFileSync(usage.settings, `{ "statusLine": { "command": ${JSON.stringify(usage.command)} `);
  const broken = fs.readFileSync(usage.settings, "utf8");
  kit.install(["git-tools"]);
  assert.equal(fs.readFileSync(usage.settings, "utf8"), broken, "never rewritten");
  assert.deepEqual(left(), held, "what the statusLine runs and writes stays; the rest went");
  assert.equal(findNode(read(gitFile), "tg-toolkit-usage"), null, "the slot went anyway");
  assert.deepEqual(Object.keys(kit.manifest().features["usage-bar"].files).sort(), ["collect.mjs", "protocol.mjs"]);
  assert.equal(kit.manifest().features["usage-bar"].pending, "invalid");
  assert.match(lines.join("\n"), /isn't valid JSON[\s\S]*collect\.mjs, protocol\.mjs stay/);
  const state = homeState(home), backups = herdrBackups(home).length;
  kit.backedUp = null;
  kit.install(["git-tools"]);
  assert.deepEqual(homeState(home), state, "while it stays so: nothing changes");
  assert.equal(herdrBackups(home).length, backups, "and no backup");

  // A command of the person's own that calls the collector: theirs, and it keeps working.
  fs.writeFileSync(usage.settings, JSON.stringify({ statusLine: { type: "command", command: `sh -c '${usage.command}; echo mine'` } }));
  const own = fs.readFileSync(usage.settings, "utf8");
  kit.install(["git-tools"]);
  assert.equal(fs.readFileSync(usage.settings, "utf8"), own);
  assert.deepEqual(left(), held);
  assert.equal(kit.manifest().features["usage-bar"].pending, "reference");

  // The Toolkit's own line again, in a folder that can't be written (not on Windows, nor as root).
  if (process.platform !== "win32" && process.getuid?.() !== 0) {
    fs.writeFileSync(usage.settings, JSON.stringify({ statusLine: { type: "command", command: usage.command } }));
    fs.chmodSync(path.dirname(usage.settings), 0o500);
    try { kit.install(["git-tools"]); } finally { fs.chmodSync(path.dirname(usage.settings), 0o700); }
    assert.deepEqual(left(), held);
    assert.equal(kit.manifest().features["usage-bar"].pending, "write");
    assert.equal(read("claude/settings.json").statusLine.command, usage.command);
  }
  // Fixed: the next update finishes.
  fs.writeFileSync(usage.settings, JSON.stringify({ theme: "light", statusLine: { type: "command", command: usage.command } }));
  kit.install(["git-tools"]);
  assert.deepEqual(read("claude/settings.json"), { theme: "light" });
  assert.equal(exists("mods/usage-bar"), false);
  assert.equal(kit.manifest().features["usage-bar"], undefined);
});

test("D22: a collector lock in use is never taken; an abandoned one goes with the caches", (t) => {
  const { kit, home, exists } = fixture(t);
  const lines = [];
  kit.log = (line) => lines.push(line);
  preD22Usage(home, { line: "none" });
  const dir = path.join(home, "mods/usage-bar");
  fs.writeFileSync(path.join(dir, ".claude-quota.json.lock"), "");
  fs.writeFileSync(path.join(dir, ".claude-quota.json.5f0c"), "{}");   // a temporary the collector left
  kit.install([]);
  assert.deepEqual(fs.readdirSync(dir).sort(), [".claude-account.json", ".claude-quota.json", ".claude-quota.json.5f0c", ".claude-quota.json.lock"]);
  assert.equal(kit.manifest().features["usage-bar"].pending, "cache");
  assert.match(lines.join("\n"), /being written right now/);
  const old = (Date.now() - 10_000) / 1000;
  fs.utimesSync(path.join(dir, ".claude-quota.json.lock"), old, old);
  kit.backedUp = null;
  kit.install([]);
  assert.equal(exists("mods/usage-bar"), false);
  assert.equal(kit.manifest().features["usage-bar"], undefined);
});

test("D22: a failure part way puts every file back, Claude Code's settings and the caches included", (t) => {
  const { kit, home, write } = fixture(t);
  kit.install(["git-tools"]);
  preD22Usage(home, { slots: ["git-tools"], line: "wrapped", originals: { "main.js": "// earlier\n" } });
  write("keys.json", "{ not json");   // the Grid's step after the Usage Bar's fails on it
  const before = snapshot(home);
  assert.throws(() => kit.install(["git-tools"]), /JSON/);
  const after = snapshot(home);
  for (const name of Object.keys(before)) assert.equal(after[name], before[name], name);
  for (const name of Object.keys(after)) assert.ok(name in before || name.startsWith(path.join("herdr-grid-toolkit", "backups")), `only backups are new: ${name}`);
});

test("D22: removed commands say so and change nothing; uninstall usage-bar and claude-statusline only take an earlier install out", (t) => {
  const empty = standalone(t);
  for (const args of [["install", "usage-bar"], ["update", "usage-bar"], ["install", "claude-statusline"], ["install", "all", "--dock", "git-tools"]]) {
    const r = empty.run(...args);
    assert.equal(r.status, 1, args.join(" "));
    assert.match(r.stderr, /Usage Bar support has been removed from Herdr Grid Toolkit\. Install an external Usage Mod separately\./);
    assert.ok(r.stderr.includes(`${installerCommand(path.dirname(fileURLToPath(new URL("../install.mjs", import.meta.url))), process.platform)} update all`), "with this platform's command");
  }
  assert.match(empty.run("install", "usage-bar", "--lang", "ko").stderr, /Usage Bar 지원이 제거되었습니다\. 외부 Usage Mod를 별도로 설치하세요\./);
  assert.equal(empty.has("herdr-grid-toolkit"), false, "nothing written");
  for (const name of ["usage-bar", "claude-statusline"]) assert.equal(empty.run("uninstall", name).status, 0, `${name} with nothing to take out`);
  assert.equal(empty.has("herdr-grid-toolkit"), false, "still nothing written");
  assert.match(empty.run("uninstall").stderr, /Name what to uninstall: terminal-grid, toolkit-layout, git-tools, machine-login or all/);

  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preD22Usage(s.home, { slots: ["grid-toolkit"] });
  let r = s.run("uninstall", "claude-statusline");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(s.read("claude/settings.json").statusLine, undefined);
  assert.equal(s.has("mods/usage-bar"), false, "the files it ran go too: no Usage Bar is left to link");
  assert.ok(gridIntegration.isIntegrated(s.read("layouts/grid-toolkit.json")), "nothing else is uninstalled");
  assert.deepEqual(Object.keys(s.manifest().features).sort(), ["machine-login", "terminal-grid", "toolkit-layout"]);
  const state = homeState(s.home);
  r = s.run("uninstall", "usage-bar");
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(homeState(s.home), state, "a repeat changes nothing");
  // uninstall all: the earlier Usage Bar goes with everything else.
  const u = standalone(t);
  assert.equal(u.run("install", "all").status, 0);
  preD22Usage(u.home, { slots: ["grid-toolkit"] });
  r = u.run("uninstall", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(u.has("mods/usage-bar"), false);
  assert.equal(u.read("claude/settings.json").statusLine, undefined);
  assert.equal(u.has("layouts/grid-toolkit.json"), false);
  assert.deepEqual(u.manifest().features, {});
});

// ---- Rebrand: Herdr Koboolean Toolkit → Herdr Grid Toolkit (same version 0.1.0) ---------------------

/** Turns an installed `standalone` home into one Herdr Koboolean Toolkit 0.1.0 left: the layout as
 *  `koboolean-toolkit` (title Koboolean Toolkit), its key section, the manifest's records of both, and
 *  the installer's folder as `herdr-koboolean-toolkit/`. */
function preRebrand(s) {
  const layouts = path.join(s.home, "layouts");
  const tree = s.read("layouts/grid-toolkit.json");
  fs.writeFileSync(path.join(layouts, "koboolean-toolkit.json"), JSON.stringify({ ...tree, title: "Koboolean Toolkit" }, null, 2));
  fs.rmSync(path.join(layouts, "grid-toolkit.json"));
  const keys = s.read("keys.json");
  keys["layout:koboolean-toolkit"] = keys["layout:grid-toolkit"];
  delete keys["layout:grid-toolkit"];
  fs.writeFileSync(path.join(s.home, "keys.json"), JSON.stringify(keys, null, 2));
  const manifest = s.manifest();
  for (const binding of manifest.features["toolkit-layout"].keys) if (binding.section === "layout:grid-toolkit") binding.section = "layout:koboolean-toolkit";
  const login = manifest.features["machine-login"];
  if (login?.slots) login.slots = login.slots.map((name) => name === "grid-toolkit" ? "koboolean-toolkit" : name);
  manifest.backups = manifest.backups.map((rel) => rel.replace(/^herdr-grid-toolkit\//, "herdr-koboolean-toolkit/"));
  fs.writeFileSync(path.join(s.home, "herdr-grid-toolkit", "manifest.json"), JSON.stringify(manifest, null, 2));
  fs.renameSync(path.join(s.home, "herdr-grid-toolkit"), path.join(s.home, "herdr-koboolean-toolkit"));
}
const toolkitOf = (s, shown) => {
  const kit = new Toolkit({ home: s.home, app: false, platform: process.platform, log: () => {}, env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(s.home, "claude") } });
  kit.appState = () => ({ version: "0.1.20", running: shown !== null, layout: shown });
  return kit;
};

test("D30: the command that shows a layout is given in forms that work where it is pasted: Windows PowerShell 5.1 and Git Bash named on Windows, one form elsewhere", async (t) => {
  // Seen on Windows: PowerShell 5.1 drops the inner double quotes of '{"name":"grid-toolkit"}', so Herdr
  // gets {name:grid-toolkit} and says "args are not JSON"; '{\"name\":\"grid-toolkit\"}' works there, and
  // the plain form works in Git Bash and on macOS. The installer can't tell the shell (install.ps1 only
  // starts node), so on Windows it gives both, each with its shell, and switches nothing itself.
  const { layoutSwitchCommand, setInstallerLanguage } = await import("../install.mjs");
  t.after(() => setInstallerLanguage("en"));
  const plain = "herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'";
  const powershell = "herdr-app do layout.switch '{\\\"name\\\":\\\"grid-toolkit\\\"}'";
  for (const platform of ["darwin", "linux"]) assert.equal(layoutSwitchCommand("grid-toolkit", platform), plain);
  assert.equal(layoutSwitchCommand("grid-toolkit", "win32"), powershell + " in Windows PowerShell 5.1, " + plain + " in Git Bash");
  setInstallerLanguage("ko");
  assert.equal(layoutSwitchCommand("grid-toolkit", "win32"), "Windows PowerShell 5.1에서는 " + powershell + ", Git Bash에서는 " + plain);
  setInstallerLanguage("en");
  // The installer's own messages carry it: a fresh install's "created" line and the closing line.
  const s = standalone(t);
  const r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  const expected = layoutSwitchCommand("grid-toolkit", process.platform);
  assert.ok(r.stdout.includes("or run " + expected + "). Backup:"), r.stdout);
  assert.ok(r.stdout.includes("; to show Grid Toolkit directly, run " + expected + "."), r.stdout);
  assert.doesNotMatch(r.stdout, /\{switch\}/);
  // The rebrand's "copied" line too, for either platform's form.
  for (const platform of ["win32", "darwin"]) {
    preRebrand(s);
    const lines = [];
    const kit = new Toolkit({ home: s.home, app: false, platform, log: (line) => lines.push(line), env: { ...process.env, CLAUDE_CONFIG_DIR: path.join(s.home, "claude") } });
    kit.appState = () => ({ version: "0.1.20", running: true, layout: "koboolean-toolkit" });
    kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
    assert.ok(lines.join("\n").includes("or run " + layoutSwitchCommand("grid-toolkit", platform) + ");"), lines.join("\n"));
    // Back to a moved state for the next platform: drop the earlier copy and the installer's note of it.
    fs.rmSync(path.join(s.home, "layouts", "koboolean-toolkit.json"));
    const manifest = s.manifest();
    delete manifest.features["toolkit-layout"].earlier;
    fs.writeFileSync(path.join(s.home, "herdr-grid-toolkit", "manifest.json"), JSON.stringify(manifest, null, 2));
  }
});

test("Rebrand: a fresh install is Grid Toolkit only: grid-toolkit, its keys, herdr-grid-toolkit/, the new names in what it says", (t) => {
  const s = standalone(t);
  const r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(s.has("layouts/grid-toolkit.json") && !s.has("layouts/koboolean-toolkit.json"));
  assert.equal(s.read("layouts/grid-toolkit.json").title, "Grid Toolkit");
  assert.ok(s.read("keys.json")["layout:grid-toolkit"] && !s.read("keys.json")["layout:koboolean-toolkit"]);
  assert.ok(s.has("herdr-grid-toolkit/manifest.json") && !s.has("herdr-koboolean-toolkit"));
  assert.match(r.stdout, /Grid Toolkit layout/);
  const version = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  assert.match(s.run("status").stdout, new RegExp(`toolkit-layout\\s+installed ${version.replaceAll(".", "\\.")}`));
  assert.equal(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).repository.url, "https://github.com/koboolean/herdr-grid-toolkit.git");
  // What people see carries the new name only: the earlier one stays where it is a compatibility id.
  for (const language of ["en", "ko"]) for (const [key, text] of Object.entries(i18nModule.CATALOGS[language])) assert.doesNotMatch(String(text), /Koboolean/, `${language} ${key}`);
});

test("Rebrand: update all from Herdr Koboolean Toolkit 0.1.0 moves the installer's folder whole, backups and their references included", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  assert.equal(s.run("update", "all").status, 0);          // the manifest lists its backups from the second run
  assert.ok(s.manifest().backups.length > 0);
  preRebrand(s);
  assert.ok(JSON.parse(fs.readFileSync(path.join(s.home, "herdr-koboolean-toolkit", "manifest.json"), "utf8")).backups.every((rel) => rel.startsWith("herdr-koboolean-toolkit/")));
  const earlier = path.join(s.home, "herdr-koboolean-toolkit");
  const backupNames = fs.readdirSync(path.join(earlier, "backups")).sort();
  const backupData = fs.readFileSync(path.join(earlier, "backups", backupNames[0], "keys.json"), "utf8");
  // Before the move, status still reads the earlier folder and says what to do.
  assert.match(s.run("status").stdout, /installed as koboolean-toolkit \(the earlier name\): run .* update all/);
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /installer's folder moved from .*herdr-koboolean-toolkit to .*herdr-grid-toolkit/);
  assert.equal(s.has("herdr-koboolean-toolkit"), false);
  assert.deepEqual(fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups")).filter((name) => backupNames.includes(name)).sort(), backupNames, "every backup moved");
  assert.equal(fs.readFileSync(path.join(s.home, "herdr-grid-toolkit", "backups", backupNames[0], "keys.json"), "utf8"), backupData, "as it was");
  const manifest = s.manifest();
  assert.ok(manifest.backups.every((rel) => !rel.startsWith("herdr-koboolean-toolkit/")) && manifest.backups.some((rel) => rel === `herdr-grid-toolkit/backups/${backupNames[0]}`));
  // A backup from before the move restores by its name.
  r = s.run("restore", backupNames[0]);
  assert.equal(r.status, 0, r.stderr);
  // Again: nothing to move.
  r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /installer's folder moved/);
  // Uninstall works from the new folder.
  r = s.run("uninstall", "all", "--force");
  assert.equal(r.status, 0, r.stderr);
});

test("Rebrand: the installer's folder is never merged: both folders, a run holding the earlier one, an unreadable manifest", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  const before = snapshot(s.home);
  // Both, the new one not empty: stop, change nothing.
  fs.mkdirSync(path.join(s.home, "herdr-grid-toolkit"));
  fs.writeFileSync(path.join(s.home, "herdr-grid-toolkit", "mine.txt"), "someone's");
  let r = s.run("update", "all");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Both .*herdr-koboolean-toolkit and .*herdr-grid-toolkit exist/);
  assert.equal(fs.readFileSync(path.join(s.home, "herdr-grid-toolkit", "mine.txt"), "utf8"), "someone's");
  fs.rmSync(path.join(s.home, "herdr-grid-toolkit"), { recursive: true });
  assert.deepEqual(snapshot(s.home), before, "nothing else touched");
  // An empty one (left by something else) is no conflict.
  fs.mkdirSync(path.join(s.home, "herdr-grid-toolkit"));
  // A run of the earlier installer holding its folder: stop.
  fs.writeFileSync(path.join(s.home, "herdr-koboolean-toolkit", "install.lock"), "");
  r = s.run("update", "all");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /holds .*herdr-koboolean-toolkit/);
  fs.rmSync(path.join(s.home, "herdr-koboolean-toolkit", "install.lock"));
  // A manifest that can't be read while it moves: the folder goes back as it was.
  const manifestFile = path.join(s.home, "herdr-koboolean-toolkit", "manifest.json");
  const manifestText = fs.readFileSync(manifestFile, "utf8");
  fs.writeFileSync(manifestFile, "{ broken");
  assert.throws(() => toolkitOf(s, null).install([]), /JSON/);
  assert.ok(fs.existsSync(manifestFile) && !s.has("herdr-grid-toolkit/manifest.json"), "moved back");
  fs.writeFileSync(manifestFile, manifestText);
  r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(s.has("herdr-grid-toolkit/manifest.json") && !s.has("herdr-koboolean-toolkit"));
});

test("Rebrand: the Toolkit layout is copied as grid-toolkit as it stands; the earlier one goes only once another shows and only as copied", (t) => {
  const s = standalone(t, { git: original });
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  // What the person has there: an external Usage Bar block, a hand edit, Grid cells, sizes; and own keys.
  const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
  const earlier = JSON.parse(fs.readFileSync(file, "utf8"));
  findNode(earlier, "status-row").children.unshift({ id: "usage-bar", type: "block", content: { mod: "usage-bar" }, size: { weight: 1.35 }, min: 300 });
  findNode(earlier, "sidebar").size = { px: 301 };
  fs.writeFileSync(file, JSON.stringify(earlier, null, 2));
  const keys = s.read("keys.json");
  keys["layout:koboolean-toolkit"]["cmd-k"] = "app.help";    // the person's own key in that section
  fs.writeFileSync(path.join(s.home, "keys.json"), JSON.stringify(keys, null, 2));
  const gitTools = fs.readFileSync(path.join(s.home, "layouts", "git-tools.json"), "utf8");

  // Shown: copied, the earlier one kept, nothing switched.
  let kit = toolkitOf(s, "koboolean-toolkit");
  const lines = [];
  kit.log = (line) => lines.push(line);
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  const copy = s.read("layouts/grid-toolkit.json");
  assert.equal(copy.title, "Grid Toolkit");
  assert.deepEqual({ ...copy, title: earlier.title }, earlier, "everything else as it was");
  assert.ok(s.has("layouts/koboolean-toolkit.json"), "the shown one stays");
  const after = s.read("keys.json");
  assert.deepEqual(after["layout:grid-toolkit"], keys["layout:koboolean-toolkit"], "its keys, the person's own too");
  assert.deepEqual(after["layout:koboolean-toolkit"], keys["layout:koboolean-toolkit"], "and still there for the shown one");
  assert.ok(s.manifest().features["machine-login"].slots.includes("grid-toolkit"));
  assert.equal(fs.readFileSync(path.join(s.home, "layouts", "git-tools.json"), "utf8"), gitTools, "git-tools untouched");
  assert.match(lines.join("\n"), /copied koboolean-toolkit as grid-toolkit/);
  // Again while it shows: no second copy, no change.
  const state = homeState(s.home);
  kit = toolkitOf(s, "koboolean-toolkit");
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.deepEqual(homeState(s.home), state);
  // Herdr not running: can't tell what shows, so it stays.
  kit = toolkitOf(s, null);
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.ok(s.has("layouts/koboolean-toolkit.json"));
  // Switched to Grid Toolkit: the earlier layout goes, with only the Toolkit's keys in its section.
  kit = toolkitOf(s, "grid-toolkit");
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.equal(s.has("layouts/koboolean-toolkit.json"), false);
  assert.deepEqual(s.read("keys.json")["layout:koboolean-toolkit"], { "cmd-k": "app.help" }, "the person's key stays");
  assert.ok(s.read("keys.json")["layout:grid-toolkit"]["cmd-k"]);
  assert.equal(s.manifest().features["toolkit-layout"].earlier, undefined);
  assert.ok(s.manifest().features["toolkit-layout"].keys.every((binding) => binding.section !== "layout:koboolean-toolkit"));
  const done = homeState(s.home);
  kit = toolkitOf(s, "grid-toolkit");
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.deepEqual(homeState(s.home), done, "then nothing");
  // Uninstall takes the Toolkit's keys out of grid-toolkit's section only.
  kit = toolkitOf(s, "git-tools");
  kit.force = true;
  kit.uninstall(["toolkit-layout"]);
  assert.equal(s.has("layouts/grid-toolkit.json"), false);
});

test("Rebrand: an earlier layout changed since it was copied stays; a grid-toolkit that isn't the Toolkit's is never overwritten; a failure puts all back", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  let kit = toolkitOf(s, "koboolean-toolkit");
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  const file = path.join(s.home, "layouts", "koboolean-toolkit.json");
  const changed = JSON.parse(fs.readFileSync(file, "utf8"));
  findNode(changed, "sidebar-lists").children.push({ id: "my-notes", type: "block", content: { mod: "files" } });
  fs.writeFileSync(file, JSON.stringify(changed));
  const lines = [];
  kit = toolkitOf(s, "grid-toolkit");
  kit.log = (line) => lines.push(line);
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.ok(s.has("layouts/koboolean-toolkit.json"), "changed since the copy: the person's now");
  assert.match(lines.join("\n"), /was changed since it was copied, so it stays/);
  assert.match(s.run("status").stdout, /koboolean-toolkit \(the earlier name\) is still there/);

  // Someone's own grid-toolkit.json: the move stops, nothing changes.
  const other = standalone(t);
  assert.equal(other.run("install", "all").status, 0);
  preRebrand(other);
  fs.writeFileSync(path.join(other.home, "layouts", "grid-toolkit.json"), JSON.stringify({ id: "mine", type: "row", children: [] }));
  const before = snapshot(other.home);
  kit = toolkitOf(other, "koboolean-toolkit");
  assert.throws(() => kit.install(["terminal-grid", "toolkit-layout", "machine-login"]), /grid-toolkit\.json already exists and wasn't made by the Toolkit/);
  const after = snapshot(other.home);
  for (const [name, data] of Object.entries(before)) if (!name.startsWith("herdr-")) assert.equal(after[name], data, name);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(other.home, "layouts", "grid-toolkit.json"), "utf8")), { id: "mine", type: "row", children: [] });

  // A failure after the copy: the copy, the keys and the manifest go back.
  const third = standalone(t);
  assert.equal(third.run("install", "all").status, 0);
  assert.equal(third.run("update", "all").status, 0);       // so the manifest lists its backups
  preRebrand(third);
  kit = toolkitOf(third, "koboolean-toolkit");
  kit.integrateGrid = () => { throw new Error("later step failed"); };
  const was = { keys: third.read("keys.json"), layouts: third.snapshot() };
  assert.throws(() => kit.install(["terminal-grid", "toolkit-layout", "machine-login"]), /later step failed/);
  assert.equal(third.has("layouts/grid-toolkit.json"), false);
  assert.deepEqual(third.read("keys.json"), was.keys);
  assert.deepEqual(third.snapshot(), was.layouts);
  // What stays is a whole, usable state: the folder moved with its manifest's references already
  // rewritten (that step finished before the run failed), the earlier layout and its keys untouched.
  assert.ok(third.has("herdr-grid-toolkit/manifest.json") && !third.has("herdr-koboolean-toolkit"));
  assert.ok(third.manifest().backups.length > 0 && third.manifest().backups.every((rel) => !rel.startsWith("herdr-koboolean-toolkit/")));
  assert.equal(third.manifest().features["toolkit-layout"].earlier, undefined, "no half-recorded move");
  assert.match(third.run("status").stdout, /installed as koboolean-toolkit \(the earlier name\)/);
  // Run again: the move picks up from there.
  kit = toolkitOf(third, "koboolean-toolkit");
  kit.install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.equal(third.read("layouts/grid-toolkit.json").title, "Grid Toolkit");
  assert.deepEqual(third.read("keys.json")["layout:grid-toolkit"], was.keys["layout:koboolean-toolkit"]);
  assert.ok(third.manifest().features["toolkit-layout"].earlier);
});

test("Rebrand: the language moves to grid-toolkit.language once; a language set there wins; every copy agrees meanwhile", () => {
  const store = new Map();
  const make = () => createI18n({ read: () => store.get("grid-toolkit.language"), write: (code) => store.set("grid-toolkit.language", code),
    legacy: () => store.get("koboolean-toolkit.language") ?? store.get("terminal-grid.lang") });
  assert.equal(i18nModule.LANGUAGE_KEY, "grid-toolkit.language");
  assert.equal(i18nModule.EARLIER_LANGUAGE_KEY, "koboolean-toolkit.language");
  // Earlier key only: every copy reads it before anything moves (any load order).
  store.set("koboolean-toolkit.language", "ko");
  const a = make(), b = make();
  assert.equal(a.language(), "ko");
  assert.equal(b.language(), "ko");
  assert.equal(a.adopt(), true);
  assert.equal(store.get("grid-toolkit.language"), "ko");
  assert.equal(store.get("koboolean-toolkit.language"), "ko", "the earlier key is never removed");
  assert.equal(b.adopt(), false, "once");
  // A language chosen under the new key since wins, and is never overwritten.
  a.setLanguage("en");
  assert.equal(b.language(), "en");
  assert.equal(b.adopt(), false);
  assert.equal(store.get("grid-toolkit.language"), "en");
  // Neither key, or a bad value: the earliest one, then English.
  store.clear();
  store.set("terminal-grid.lang", "ko");
  assert.equal(make().language(), "ko");
  store.set("grid-toolkit.language", "fr");
  assert.equal(make().language(), "ko", "an invalid new value falls back");
  store.clear();
  assert.equal(make().language(), "en");
  assert.equal(make().adopt(), false);
  // A Mod copy shows the earlier key's language before anything has moved.
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  assert.ok(renderTexts(GRID, "bar", new Map([["koboolean-toolkit.language", "ko"]])).texts.includes("일반 터미널"), "Korean from the earlier key");
});

test("Rebrand (D29): a data folder held open by another program stops the move in the person's language, keeps the system's own error, changes nothing, and a re-run completes", async (t) => {
  const { setInstallerLanguage } = await import("../install.mjs");
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  const earlier = path.join(s.home, "herdr-koboolean-toolkit");
  const before = snapshot(s.home);
  const rename = fs.renameSync;
  const failWith = (code) => { fs.renameSync = (from, to) => { if (from === earlier) throw Object.assign(new Error(`${code}: resource busy or locked, rename '${from}' -> '${to}'`), { code }); return rename(from, to); }; };
  t.after(() => { fs.renameSync = rename; setInstallerLanguage("en"); });
  failWith("EBUSY");
  let error = null;
  try { toolkitOf(s, null).install([]); } catch (e) { error = e; }
  assert.match(error?.message ?? "", /Toolkit data files in .*herdr-koboolean-toolkit are in use by another program, so nothing was moved\. Close the program using them/);
  assert.match(error.message, /\(EBUSY: EBUSY: resource busy or locked, rename/, "the system's own code and text are kept");
  assert.equal(error.code, "EBUSY");
  assert.equal(error.cause?.code, "EBUSY");
  assert.deepEqual(snapshot(s.home), before, "nothing changed, nothing half moved");
  setInstallerLanguage("ko");
  try { toolkitOf(s, null).install([]); } catch (e) { error = e; }
  assert.match(error.message, /Toolkit 데이터 파일을 다른 프로그램이 사용 중이어서 아무것도 옮기지 않았습니다\. .*업데이트를 다시 실행하세요\. \(EBUSY: /);
  setInstallerLanguage("en");
  // Another error is not a lock: it stays as the system gave it.
  failWith("EACCES");
  try { toolkitOf(s, null).install([]); } catch (e) { error = e; }
  assert.match(error.message, /^EACCES: resource busy or locked/);
  assert.deepEqual(snapshot(s.home), before);
  // Freed: the next run moves it.
  fs.renameSync = rename;
  toolkitOf(s, "koboolean-toolkit").install(["terminal-grid", "toolkit-layout", "machine-login"]);
  assert.ok(s.has("herdr-grid-toolkit/manifest.json") && !s.has("herdr-koboolean-toolkit") && s.has("layouts/grid-toolkit.json"));
});

test("Rebrand (D29, Windows): a manifest held open (EBUSY on read) and a rename refused (EPERM) are said in the person's language; nothing changes; other errors stay as they were; a re-run completes", async (t) => {
  // Seen on Windows 11 with real locks (a file opened with no sharing): the CLI's first manifest read
  // fails with EBUSY before the move, and with any other file in the folder held the folder rename fails
  // with EPERM. Both are injected here at those two operations only.
  const { main, setInstallerLanguage } = await import("../install.mjs");
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  const earlier = path.join(s.home, "herdr-koboolean-toolkit");
  const earlierManifest = path.join(earlier, "manifest.json");
  const before = snapshot(s.home);
  const { readFileSync, renameSync } = fs;
  const restore = () => { fs.readFileSync = readFileSync; fs.renameSync = renameSync; };
  t.after(() => { restore(); setInstallerLanguage("en"); });
  const readFails = (file, code) => { fs.readFileSync = (p, ...rest) => { if (path.resolve(String(p)) === path.resolve(file)) throw Object.assign(new Error(`${code}: resource busy or locked, open '${p}'`), { code, errno: -4082, syscall: "open" }); return readFileSync(p, ...rest); }; };
  const renameFails = (code) => { fs.renameSync = (from, to) => { if (from === earlier) throw Object.assign(new Error(`${code}: operation not permitted, rename '${from}' -> '${to}'`), { code, syscall: "rename" }); return renameSync(from, to); }; };
  const update = () => main(["update", "all", "--home", s.home, "--no-app"], { ...process.env, CLAUDE_CONFIG_DIR: path.join(s.home, "claude") });
  const attempt = (run) => { try { run(); } catch (e) { return e; } return null; };
  // The test's own snapshots read files: with the real readFileSync, whatever is injected at the time.
  const unpatched = (read) => { const injected = fs.readFileSync; fs.readFileSync = readFileSync; try { return read(); } finally { fs.readFileSync = injected; } };

  // T1: the earlier manifest held: the CLI's first read.
  readFails(earlierManifest, "EBUSY");
  let error = attempt(update);
  assert.ok(error?.message?.startsWith("Unable to read the Toolkit manifest at "), error?.message);
  for (const part of [path.join("herdr-koboolean-toolkit", "manifest.json"),". The file may be in use by another program. Close the program using it, then run the update again. (EBUSY: EBUSY: resource busy or locked, open "]) assert.ok(error.message.includes(part), part);
  assert.equal(error.code, "EBUSY");
  assert.equal(error.cause?.code, "EBUSY");
  assert.equal(error.cause?.syscall, "open", "the system's own error is kept as the cause");
  assert.deepEqual(unpatched(() => snapshot(s.home)), before, "no manifest written, no folder made, layouts and keys as they were");
  setInstallerLanguage("ko");
  error = attempt(update);
  for (const part of ["manifest.json의 Toolkit 매니페스트를 읽을 수 없습니다. 다른 프로그램에서 파일을 사용 중일 수 있습니다. 해당 프로그램을 종료한 뒤 업데이트를 다시 실행하세요. (EBUSY: "]) assert.ok(error.message.includes(part), part);
  setInstallerLanguage("en");
  assert.deepEqual(unpatched(() => snapshot(s.home)), before);
  restore();

  // T2: the folder rename refused with EPERM: a file in it in use, or permissions.
  renameFails("EPERM");
  error = attempt(update);
  assert.ok(error?.message?.startsWith("Unable to move the Toolkit data directory at "), error?.message);
  for (const part of ["herdr-koboolean-toolkit, so nothing was moved. Files in it may be in use, or you may not have sufficient permissions. Check for open files and the directory's permissions, then run the update again. (EPERM: EPERM: operation not permitted, rename "]) assert.ok(error.message.includes(part), part);
  assert.equal(error.code, "EPERM");
  assert.equal(error.cause?.syscall, "rename");
  assert.deepEqual(unpatched(() => snapshot(s.home)), before);
  setInstallerLanguage("ko");
  error = attempt(update);
  for (const part of ["의 Toolkit 데이터 디렉터리를 이전할 수 없어 아무것도 옮기지 않았습니다. 파일이 사용 중이거나 접근 권한이 부족할 수 있습니다.","(EPERM: "]) assert.ok(error.message.includes(part), part);
  setInstallerLanguage("en");
  restore();

  // T4: other errors keep their own text: another code on the manifest read, EBUSY/EPERM on another
  // file, a manifest that isn't JSON. None is called a lock.
  for (const [file, code] of [[earlierManifest, "EACCES"], [earlierManifest, "EPERM"]]) {
    readFails(file, code);
    error = attempt(update);
    assert.match(error?.message ?? "", new RegExp(`^${code}: resource busy or locked, open`), `${code} on ${path.basename(file)}: as the system said it`);
    assert.doesNotMatch(error.message, /in use|permissions/);
    restore();
    assert.deepEqual(unpatched(() => snapshot(s.home)), before);
  }
  const good = fs.readFileSync(earlierManifest, "utf8");
  fs.writeFileSync(earlierManifest, "{ not json");
  error = attempt(update);
  // D59: a damaged manifest is no lock and no missing manifest: said with the file, nothing changed.
  assert.ok(error?.message.includes(earlierManifest) && /can't be used/.test(error.message), error?.message);
  assert.equal(fs.readFileSync(earlierManifest, "utf8"), "{ not json", "and it isn't replaced");
  assert.equal(s.has("herdr-grid-toolkit/manifest.json"), false);
  fs.writeFileSync(earlierManifest, good);
  assert.deepEqual(unpatched(() => snapshot(s.home)), before);

  // T5: let go: the next run moves the folder and copies the layout.
  const backups = fs.readdirSync(path.join(earlier, "backups"));
  update();
  assert.ok(s.has("herdr-grid-toolkit/manifest.json") && !s.has("herdr-koboolean-toolkit") && s.has("layouts/grid-toolkit.json"));
  for (const b of backups) assert.ok(s.has(`herdr-grid-toolkit/backups/${b}/layouts`), b);
  assert.ok(s.manifest().backups.every((b) => b.startsWith("herdr-grid-toolkit/")));
  assert.ok(s.read("keys.json")["layout:grid-toolkit"]);
  // T4, other files: EBUSY or EPERM on keys.json is that file's own error, as the system gave it.
  for (const code of ["EBUSY", "EPERM"]) {
    readFails(path.join(s.home, "keys.json"), code);
    error = attempt(update);
    restore();
    assert.match(error?.message ?? "", new RegExp(`^${code}: resource busy or locked, open`), `${code} on keys.json`);
    assert.doesNotMatch(error.message, /in use|permissions/);
  }
});

test("Machine Login (D33): update moves a block an earlier version put straight under Spaces into its column, once; the layout stays the Toolkit's own and comes out cleanly", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const file = path.join(s.home, "layouts", "grid-toolkit.json");
  const built = s.read("layouts/grid-toolkit.json");
  assert.deepEqual(ids(built, ML.GROUP_ID), [ML.BLOCK_ID, "spaces"], "a new install has the column, the block above Spaces (D50)");
  // What an install before D33 left: the block between Spaces and Agents, 36 px for a machine row.
  const earlier = ML.removeBlock(built);
  const list = findNode(earlier, "sidebar-lists");
  list.children.splice(list.children.findIndex((c) => c.id === "spaces") + 1, 0, { id: ML.BLOCK_ID, type: "block", size: { px: 36 }, content: { mod: ML.MOD } });
  fs.writeFileSync(file, JSON.stringify(earlier, null, 2));
  const backups = s.manifest().backups.length;
  let r = s.run("update", "all");
  assert.equal(r.status, 0, r.stderr);
  const moved = s.read("layouts/grid-toolkit.json");
  assert.deepEqual(ids(moved, "sidebar-lists"), [ML.GROUP_ID, "agents"]);
  assert.deepEqual(ids(moved, ML.GROUP_ID), [ML.BLOCK_ID, "spaces"]);
  assert.deepEqual(findNode(moved, ML.BLOCK_ID).size, { px: 36 });
  assert.deepEqual(ML.removeBlock(moved), ML.removeBlock(earlier), "nothing else in the layout changed");
  assert.equal(s.manifest().backups.length, backups + 1, "backed up before the write");
  // Repeats change nothing.
  s.run("update", "all");
  const settled = s.snapshot();
  assert.equal(s.run("update", "all").status, 0);
  assert.deepEqual(s.snapshot(), settled);
  // Machine Login out: Spaces back in its own place, as before the block went in.
  assert.equal(s.run("uninstall", "machine-login").status, 0);
  const without = s.read("layouts/grid-toolkit.json");
  assert.equal(findNode(without, ML.GROUP_ID), null);
  assert.equal(findNode(without, ML.BLOCK_ID), null);
  assert.deepEqual(ids(without, "sidebar-lists"), ids(ML.removeBlock(built), "sidebar-lists"));
  // Still the layout the Toolkit built: uninstall removes it without --force.
  r = s.run("uninstall", "all");
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(s.has("layouts/grid-toolkit.json"), false);
});

test("D40: a failed run puts back the Toolkit layout under its earlier name and Machine Login's layouts", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  toolkitOf(s, "koboolean-toolkit").install(["terminal-grid", "toolkit-layout", "machine-login"]);   // copied, kept while shown
  const earlier = fs.readFileSync(path.join(s.home, "layouts", "koboolean-toolkit.json"));
  const kit = toolkitOf(s, "grid-toolkit");                                                          // shown elsewhere: it would go
  kit.integrateGrid = () => { throw new Error("later step failed"); };
  assert.throws(() => kit.install(["terminal-grid", "toolkit-layout", "machine-login"]), /later step failed/);
  assert.ok(fs.readFileSync(path.join(s.home, "layouts", "koboolean-toolkit.json")).equals(earlier), "back as it was");
  assert.ok(s.manifest().features["toolkit-layout"].earlier, "and the manifest that still names it");
});

test("D41: originals recorded with backslashes (Windows) follow the folder move; a missing original never costs the file", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  const at = "herdr-koboolean-toolkit/backups/20261203-172525/mods/terminal-grid/extra.txt";
  fs.mkdirSync(path.dirname(path.join(s.home, at)), { recursive: true });
  fs.writeFileSync(path.join(s.home, at), "earlier\n");
  const file = path.join(s.home, "herdr-koboolean-toolkit", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  manifest.features["terminal-grid"].originals = { "extra.txt": at.replaceAll("/", "\\") };
  fs.writeFileSync(file, JSON.stringify(manifest));
  const kit = toolkitOf(s, "grid-toolkit");
  kit.transaction(() => {});
  const moved = s.manifest().features["terminal-grid"].originals["extra.txt"];
  assert.equal(moved, at.replace("herdr-koboolean-toolkit/", "herdr-grid-toolkit/"));
  assert.ok(fs.existsSync(path.join(s.home, moved)));
  // A manifest an earlier version already moved (the "\" entry left pointing into the earlier folder).
  const later = s.manifest();
  later.features["terminal-grid"].originals["extra.txt"] = at.replaceAll("/", "\\");
  fs.writeFileSync(path.join(s.home, "herdr-grid-toolkit", "manifest.json"), JSON.stringify(later));
  assert.equal(kit.manifest().features["terminal-grid"].originals["extra.txt"], moved);

  // Retiring the Usage Bar: an original recorded but gone leaves the Toolkit's copy where it is.
  const { kit: kit2, home } = fixture(t);
  kit2.install(["git-tools"]);
  preD22Usage(home, { originals: { "main.js": "// earlier\n" }, line: "none" });
  fs.rmSync(path.join(home, "herdr-grid-toolkit/backups/20261203-172525/mods/usage-bar/main.js"));
  const lines = [];
  kit2.log = (line) => lines.push(line);
  kit2.install([]);
  assert.ok(fs.existsSync(path.join(home, "mods/usage-bar/main.js")), "not removed without its original");
  assert.match(lines.join("\n"), /recorded at .* is gone, so the Toolkit's copy was left where it is/);
});

test("D41 (Windows): a manifest path leading out with \"\\\" or \"/\", or an original outside the backups, stops the run; nothing outside is removed or read", (t) => {
  // Seen on Windows: a files entry `..\..\..\x` passed the "/"-only check and uninstall removed a file
  // outside the home; an original anywhere was read back over a Mod's file.
  const digest = (data) => crypto.createHash("sha256").update(data).digest("hex").slice(0, 16);
  for (const sep of ["\\", "/"]) {
    const s = standalone(t);
    assert.equal(s.run("install", "all").status, 0);
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "herdr-outside-"));
    t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
    const victim = path.join(outside, "victim.txt");
    fs.writeFileSync(victim, "someone else's file\n");
    const file = path.join(s.home, "herdr-grid-toolkit", "manifest.json");
    const clean = fs.readFileSync(file, "utf8");
    const manifest = JSON.parse(clean);
    manifest.features["terminal-grid"].files[path.relative(path.join(s.home, "mods", "terminal-grid"), victim).split(path.sep).join(sep)] = digest(fs.readFileSync(victim));
    fs.writeFileSync(file, JSON.stringify(manifest));
    let r = s.run("uninstall", "all");
    assert.equal(r.status, 1, `${sep}: stops`);
    assert.match(r.stderr + r.stdout, /Invalid manifest file path/);
    assert.ok(fs.existsSync(victim), `${sep}: the file outside stays`);
    assert.ok(s.has("mods/terminal-grid/main.js"), `${sep}: nothing uninstalled`);

    const main = fs.readFileSync(path.join(s.home, "mods", "terminal-grid", "main.js"));
    const reading = JSON.parse(clean);
    reading.features["terminal-grid"].originals = { "main.js": path.relative(s.home, victim).split(path.sep).join(sep) };
    fs.writeFileSync(file, JSON.stringify(reading));
    r = s.run("uninstall", "all");
    assert.equal(r.status, 1, `${sep}: an original outside the backups stops it too`);
    assert.ok(fs.readFileSync(path.join(s.home, "mods", "terminal-grid", "main.js")).equals(main), `${sep}: never read back over the Mod's file`);
    // An original in the backups written with "\" (D41) still goes through.
    fs.writeFileSync(file, clean);
    assert.equal(s.run("update", "all").status, 0);
  }
});

test("D42: uninstall toolkit-layout before the rebrand move takes the layout under its earlier name; terminal-grid then goes too", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);
  assert.throws(() => toolkitOf(s, "koboolean-toolkit").uninstall(["toolkit-layout"]), /koboolean-toolkit/, "never the shown one");
  assert.ok(s.has("layouts/koboolean-toolkit.json"));
  const kit = toolkitOf(s, "main");
  kit.uninstall(["toolkit-layout"]);
  assert.equal(s.has("layouts/koboolean-toolkit.json"), false);
  assert.equal(s.has("layouts/grid-toolkit.json"), false, "nothing made for it");
  assert.equal(s.manifest().features["toolkit-layout"], undefined);
  assert.equal(s.read("keys.json")["layout:koboolean-toolkit"], undefined);
  kit.uninstall(["terminal-grid", "machine-login"]);
  assert.equal(s.has("mods/terminal-grid/main.js"), false);
});

test("D43: a lock left by a run that ended is taken over; a live, foreign or ownerless one stops the run with a hint", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const lock = path.join(s.home, "herdr-grid-toolkit", "install.lock");
  const kit = toolkitOf(s, "grid-toolkit");
  const gone = spawnSync(process.execPath, ["-e", ""]).pid;
  fs.writeFileSync(lock, JSON.stringify({ pid: gone, host: os.hostname() }));
  assert.equal(kit.transaction(() => "ran"), "ran");
  assert.equal(fs.existsSync(lock), false, "released after the run");
  for (const owner of [{ pid: process.pid, host: os.hostname() }, { pid: gone, host: "another-host" }, ""]) {
    fs.writeFileSync(lock, typeof owner === "string" ? owner : JSON.stringify(owner));
    assert.throws(() => kit.transaction(() => "ran"), /may hold .*install\.lock.*delete that file/);
    assert.ok(fs.existsSync(lock), "never removed when its owner can't be known gone");
  }
  fs.rmSync(lock);
});

test("D48: taking over an ended run's lock never moves or removes a lock another run has made, and a run removes only its own", (t) => {
  // The order that let two runs in (three runs): B reads the ended lock S; A takes S over and makes its
  // own lock L_A; B moves L_A aside (it was removing "the lock it read" by name), sees it isn't S and
  // puts it back, but C made a lock in that gap: L_A is gone from its name, A and C both run, and A's
  // release then removes C's lock. Here the other runs act at exactly those moments.
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const lock = path.join(s.home, "herdr-grid-toolkit", "install.lock");
  const kit = toolkitOf(s, "grid-toolkit");
  const ended = JSON.stringify({ pid: spawnSync(process.execPath, ["-e", ""]).pid, host: os.hostname() });
  const runA = JSON.stringify({ pid: process.pid, host: os.hostname(), run: "A" });
  const runC = JSON.stringify({ pid: process.pid, host: os.hostname(), run: "C" });
  fs.writeFileSync(lock, ended);
  let aTookOver = false;
  const aTakesOver = () => { if (!aTookOver && fs.readFileSync(lock, "utf8") === ended) { aTookOver = true; fs.writeFileSync(lock, runA); } };
  const { openSync, renameSync, rmSync, linkSync } = fs;
  t.mock.method(fs, "openSync", (file, ...rest) => { if (String(file) !== lock) aTakesOver(); return openSync(file, ...rest); });
  t.mock.method(fs, "renameSync", (from, ...rest) => { if (String(from) === lock) aTakesOver(); return renameSync(from, ...rest); });
  t.mock.method(fs, "rmSync", (file, ...rest) => { if (String(file) === lock) aTakesOver(); return rmSync(file, ...rest); });
  t.mock.method(fs, "linkSync", (from, to, ...rest) => { if (String(to) === lock && !fs.existsSync(lock)) fs.writeFileSync(lock, runC); return linkSync(from, to, ...rest); });
  assert.throws(() => kit.transaction(() => assert.fail("must not run")), /may hold .*install\.lock/);
  assert.equal(fs.readFileSync(lock, "utf8"), runA, "A's lock stays where it is, untouched");
  t.mock.restoreAll();

  // A run's release removes its own lock only: one that isn't its own any more stays.
  fs.rmSync(lock);
  assert.throws(() => kit.transaction(() => { fs.writeFileSync(lock, runC); throw new Error("stop"); }), /stop/);
  assert.equal(fs.readFileSync(lock, "utf8"), runC, "never removed by a run that doesn't own it");
  fs.rmSync(lock);
  assert.equal(kit.transaction(() => "ran"), "ran");
  assert.equal(fs.existsSync(lock), false, "its own lock goes");

  // A takeover left by a run that stopped in it is never cleared on its own: the run names that file.
  fs.writeFileSync(lock, ended);
  fs.writeFileSync(`${lock}.takeover`, "");
  assert.throws(() => kit.transaction(() => "ran"), /may hold .*install\.lock\.takeover.*delete that file/);
  assert.equal(fs.readFileSync(lock, "utf8"), ended, "the ended lock isn't touched either");
  fs.rmSync(`${lock}.takeover`);
  assert.equal(kit.transaction(() => "ran"), "ran", "once it is deleted, the ended lock is taken over");
  assert.deepEqual(fs.readdirSync(path.dirname(lock)).filter((name) => name.startsWith("install.lock")), []);
});

test("D43: runs started together over a lock left by an ended run: one at a time, the others told it's locked", async (t) => {
  // Seen on Windows (real processes): every run that found the ended run's lock said it took it over,
  // then most stopped with a bare EEXIST, ENOENT or EPERM; and as a held lock there can be removed and
  // made again, a run removing it by name could take a newer run's lock away.
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  const lock = path.join(s.home, "herdr-grid-toolkit", "install.lock");
  const out = path.join(s.home, "runs.jsonl");
  const run = path.join(s.home, "run.mjs");
  fs.writeFileSync(run, `
import fs from "node:fs";
const { Toolkit } = await import(${JSON.stringify(new URL("../install.mjs", import.meta.url).href)});
const [home, out, start] = process.argv.slice(2);
const said = [];
const kit = new Toolkit({ home, app: false, log: (line) => said.push(line), env: { ...process.env, CLAUDE_CONFIG_DIR: home + "/claude" } });
kit.appState = () => ({ version: "0.1.20", running: false, layout: null });
while (Date.now() < Number(start)) {}
const row = { said };
try { kit.transaction(() => { row.a = Date.now(); while (Date.now() - row.a < 400) {} row.b = Date.now(); }); }
catch (error) { row.error = error.message; }
fs.appendFileSync(out, JSON.stringify(row) + String.fromCharCode(10));
`);
  for (let round = 0; round < 3; round++) {
    fs.writeFileSync(lock, JSON.stringify({ pid: spawnSync(process.execPath, ["-e", ""]).pid, host: os.hostname() }));
    fs.rmSync(out, { force: true });
    const start = Date.now() + 800;
    const runs = Array.from({ length: 5 }, () => spawn(process.execPath, [run, s.home, out, String(start)]));
    await Promise.all(runs.map((child) => new Promise((done) => child.on("exit", done))));
    const rows = fs.readFileSync(out, "utf8").trim().split("\n").map((line) => JSON.parse(line));
    assert.equal(rows.length, 5);
    const ran = rows.filter((row) => row.a).sort((x, y) => x.a - y.a);
    assert.ok(ran.length >= 1);
    for (let i = 1; i < ran.length; i++) assert.ok(ran[i].a >= ran[i - 1].b, "never two runs at once");
    for (const row of rows.filter((row) => row.error)) {
      assert.match(row.error, /may hold .*install\.lock/, "a run that didn't get in is told why");
      assert.equal(row.said.some((line) => /taken over/.test(line)), false, "and never says it took the lock over");
    }
    // One run takes the ended lock over, or none does: a run that starts in the moment between the
    // takeover removing the ended lock and making its own makes the lock first, as on a free lock, and
    // the run taking over stops (`locked`). Seen here with the whole suite running (late starts).
    const took = rows.filter((row) => row.said.some((line) => /taken over/.test(line)));
    assert.ok(took.length <= 1, "never two takeovers");
    if (!took.length) assert.ok(rows.some((row) => /may hold .*install\.lock/.test(row.error ?? "")), "then the run that was taking over was stopped");
    for (const row of took) assert.ok(row.a, "the run that says it took the lock over ran");
    assert.equal(fs.existsSync(lock), false, "no lock left");
    assert.deepEqual(fs.readdirSync(path.dirname(lock)).filter((name) => name.startsWith("install.lock")), []);
  }
});

test("D44: restore reads a backed-up layout saved with a BOM and writes it back as it was", (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  assert.equal(s.run("update", "all").status, 0);
  const kit = toolkitOf(s, "main");
  const rel = kit.manifest().backups[0];
  const file = path.join(s.home, rel, "layouts", "grid-toolkit.json");    // as saved on Windows, with a BOM
  const raw = Buffer.concat([Buffer.from("\uFEFF"), fs.readFileSync(path.join(s.home, "layouts", "grid-toolkit.json"))]);
  fs.writeFileSync(file, raw);
  kit.restore(path.basename(rel));
  assert.ok(fs.readFileSync(path.join(s.home, "layouts", "grid-toolkit.json")).equals(raw));
  assert.ok(fs.readFileSync(file).equals(raw), "the backup itself unchanged");
  fs.writeFileSync(file, "﻿{ not json");
  assert.throws(() => kit.restore(path.basename(rel)), SyntaxError, "bad JSON is never taken as a layout");
});

test("D45: a rolled-back file keeps its permissions", { skip: process.platform === "win32" && "no POSIX modes on Windows" }, (t) => {
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);                                            // so the run rewrites keys.json before it fails
  const keys = path.join(s.home, "keys.json");
  fs.chmodSync(keys, 0o600);
  const kit = toolkitOf(s, "koboolean-toolkit");
  kit.integrateGrid = () => { throw new Error("later step failed"); };
  assert.throws(() => kit.install(["terminal-grid", "toolkit-layout", "machine-login"]), /later step failed/);
  assert.equal(fs.statSync(keys).mode & 0o777, 0o600);
});

test("D45 (Windows): a read-only file the run must replace stops it; the file and its attribute stay, and no temporary is left", { skip: process.platform !== "win32" && "read-only files are replaced by rename on POSIX" }, (t) => {
  // Seen on Windows: the run stopped (EPERM, rename over a read-only keys.json) and left keys.json.tmp-<pid>.
  const s = standalone(t);
  assert.equal(s.run("install", "all").status, 0);
  preRebrand(s);                                            // so the run rewrites keys.json
  const keys = path.join(s.home, "keys.json");
  const before = fs.readFileSync(keys);
  fs.chmodSync(keys, 0o444);
  assert.throws(() => toolkitOf(s, "koboolean-toolkit").install(["terminal-grid", "toolkit-layout", "machine-login"]), { code: "EPERM" });
  assert.ok(fs.readFileSync(keys).equals(before));
  assert.equal(fs.statSync(keys).mode & 0o200, 0, "still read-only");
  assert.deepEqual(fs.readdirSync(s.home).filter((name) => name.includes(".tmp-")), []);
  fs.chmodSync(keys, 0o666);
});

test("D56: install.ps1 finds Node.js on PATH, else in Node.js's standard install folder; none usable stops saying where it looked", { skip: process.platform !== "win32" }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tk-ps1-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("../install.ps1", import.meta.url));
  const home = path.join(dir, "home");
  fs.mkdirSync(home);
  const system = path.join(process.env.SystemRoot, "System32");
  // By its full path: the child's Path below lacks WindowsPowerShell\v1.0, and Windows looks the program up there.
  const powershell = path.join(system, "WindowsPowerShell", "v1.0", "powershell.exe");
  // A 64-bit process starts with ProgramFiles copied from ProgramW6432 (an empty one empties it), so both name the folder.
  const run = (searchPath, programFiles, ...extra) => spawnSync(powershell,
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "status", "--home", home, ...extra], { encoding: "utf8",
      env: { SystemRoot: process.env.SystemRoot, PATHEXT: process.env.PATHEXT, TEMP: process.env.TEMP, TMP: process.env.TMP,
        Path: searchPath, ProgramFiles: programFiles, "ProgramFiles(x86)": "", ProgramW6432: programFiles } });
  const none = path.join(dir, "none");
  fs.mkdirSync(none);
  // On PATH.
  let r = run(`${path.dirname(process.execPath)};${system}`, none);
  assert.equal(r.status, 0, r.stderr);
  // Not on PATH, installed in the standard folder (a path with a space).
  const programFiles = path.join(dir, "Program Files");
  fs.mkdirSync(path.join(programFiles, "nodejs"), { recursive: true });
  fs.copyFileSync(process.execPath, path.join(programFiles, "nodejs", "node.exe"));
  r = run(system, programFiles);
  assert.equal(r.status, 0, r.stderr);
  // An older node on PATH is passed over for the standard folder's; with nothing else it stops.
  const old = path.join(dir, "old");
  fs.mkdirSync(old);
  fs.writeFileSync(path.join(old, "node.cmd"), "@echo 16.20.2\r\n");
  r = run(`${old};${system}`, programFiles);
  assert.equal(r.status, 0, r.stderr);
  r = run(`${old};${system}`, none);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Node\.js 18\+ is required\. No usable Node\.js was found on PATH or in the standard install folder/);
  // None at all, in the installer's language.
  r = run(system, none, "--lang", "ko");
  assert.notEqual(r.status, 0);
  // (Windows PowerShell 5.1 writes it in the console's code page: only that it isn't the English one.)
  assert.doesNotMatch(r.stderr, /No usable Node\.js/);
});

test("D54: a cell's own name and color stay with its terminal: moved and swapped with it, gone when it is unassigned", () => {
  const a = ref(1), b = ref(2);
  let state = assign(assign(setPreset(normalize(), "2x2"), 0, a), 1, b);
  state = gridCore.setAppearance(state, 0, { label: "  Lexorma Backend  ", color: "blue" });
  assert.deepEqual([state.cells[0].label, state.cells[0].color], ["Lexorma Backend", "blue"]);
  assert.equal(gridCore.setAppearance(state, 2, { label: "x" }).cells[2], null, "an empty cell has none");
  // Swapped (drag & drop) and moved (picked for another cell): with the terminal.
  const swapped = gridCore.swap(state, 0, 1);
  assert.deepEqual([swapped.cells[1].label, swapped.cells[1].color, swapped.cells[0].label], ["Lexorma Backend", "blue", undefined]);
  const moved = assign(state, 3, a);
  assert.deepEqual([moved.cells[3].label, moved.cells[3].color], ["Lexorma Backend", "blue"]);
  // Another terminal put in its cell doesn't take them; the displaced one keeps its own.
  const replaced = assign(state, 0, ref(3));
  assert.equal(replaced.cells[0].label, undefined);
  // Unassigned or all cleared: gone, so the next terminal there starts plain.
  assert.equal(gridCore.closeCell(state, 0).cells[0], null);
  assert.ok(gridCore.clearCells(state).cells.every((cell) => cell === null));
  // Reset, and states from before D54 or with values out of range.
  const reset = gridCore.setAppearance(state, 0, { label: null, color: null });
  assert.deepEqual(reset.cells[0], { ...a, machine: null });
  assert.deepEqual(normalize({ cells: [a] }).cells[0], { ...a, machine: null });
  const odd = normalize({ cells: [{ ...a, label: "x".repeat(80), color: "#ff0000" }] }).cells[0];
  assert.deepEqual([odd.label.length, odd.color], [gridCore.LABEL_MAX, undefined]);
  // The stored state survives a save and a load.
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(state))), state);
});

test("D58: a cell's name is cut at 60 characters as people see them, never inside one", () => {
  const { cleanLabel, setAppearance, LABEL_MAX } = gridCore;
  const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
  const family = "👨‍👩‍👧";
  const cases = [
    ["a".repeat(59) + "🚀", "a".repeat(59) + "🚀"],
    ["가".repeat(60), "가".repeat(60)],
    ["가".repeat(61), "가".repeat(60)],
    ["😀".repeat(61), "😀".repeat(60)],
    ["e\u0301".repeat(61), "e\u0301".repeat(60)],
    [family.repeat(61), family.repeat(60)],
    ["  이름 🚀  ", "이름 🚀"],
    ["", ""], ["   ", ""],
    ["abc\uD83D", "abc"], ["\uDE80abc", "abc"],   // halves an earlier UTF-16 cut stored
  ];
  for (const [input, expected] of cases) {
    const out = cleanLabel(input);
    assert.equal(out, expected, JSON.stringify(input).slice(0, 40));
    assert.equal(lone.test(out), false);
  }
  // Every way in goes through it: the menu (setAppearance), a stored state (normalize), and only that cell.
  let state = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  state = setAppearance(state, 1, { color: "green", label: "keep" });
  state = setAppearance(state, 0, { label: "a".repeat(59) + "🚀" + "tail" });
  assert.equal(state.cells[0].label, "a".repeat(59) + "🚀");
  assert.deepEqual([state.cells[1].label, state.cells[1].color], ["keep", "green"]);
  const stored = JSON.parse(JSON.stringify(state));
  stored.cells[0].label = "a".repeat(59) + "\uD83D";
  assert.equal(normalize(stored).cells[0].label, "a".repeat(59));
  assert.equal(setAppearance(state, 0, { label: "   " }).cells[0].label, undefined, "blank: back to the space's name");
  assert.equal(LABEL_MAX, 60);
});

test("D52/D53/D54: a cell header shows the project (or its own name) first, Herdr's agent status, and frames a cell that needs the person", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const a = ref(1);
  const withStatus = (status, extra = {}) => ({ panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab, status, program: { name: "Claude Code", agent: true } }], ...extra });
  // A plain shell: the space's name, no status.
  let r = renderTexts(GRID, "header", new Map(), {}, withStatus(null));
  assert.ok(r.texts.includes("S"));
  assert.equal(r.texts.some((text) => /Working|Needs input|Done|Idle|Disconnected|Unknown/.test(text)), false);
  assert.equal(r.texts.some((text) => text.includes("Claude Code") && !text.includes(" — ")), false, "no tab or terminal line beside the project, only in the tooltip");
  // Needs input: said in words even when narrow (D53).
  r = renderTexts(GRID, "header", new Map(), {}, withStatus("blocked"));
  assert.ok(r.texts.includes("Needs input"));
  // Working: a dot (its word as the dot's tooltip); the word shown only in a wide header (UX-04: one element).
  r = renderTexts(GRID, "header", new Map(), {}, withStatus("working"));
  assert.equal(r.calls.some(([name, text]) => name === "child" && text === "Working"), false);
  assert.ok(r.calls.some(([name, text]) => name === "tooltip" && text === "Working"));
  // Its own name, in Korean too; the full place in its tooltip.
  const named = new Map([[gridCore.STATE_KEY, gridCore.setAppearance(assign(setPreset(normalize(), "2x2"), 0, a), 0, { label: "Lexorma Backend" })], [LANGUAGE_KEY, "ko"]]);
  r = renderTexts(GRID, "header", named, {}, withStatus("blocked"));
  assert.ok(r.texts.includes("Lexorma Backend"));
  assert.ok(r.texts.some((text) => text.startsWith("Lexorma Backend — S")));
  assert.ok(r.texts.includes("입력 필요"));
  // Its machine gone (shell not listed, machine unavailable): disconnected, never the last agent status.
  const remote = { ...a, machine: "m3-max" };
  const away = new Map([[gridCore.STATE_KEY, assign(setPreset(normalize(), "2x2"), 0, remote)]]);
  r = renderTexts(GRID, "header", away, {}, { panes: () => [], machines: () => [{ name: "m3-max", layout: "unavailable" }] });
  assert.ok(r.texts.includes("Disconnected"));
  assert.ok(r.texts.includes("m3-max"));
  r = renderTexts(GRID, "header", away, {}, { panes: () => [], machines: () => [{ name: "m3-max", layout: "loading" }] });
  assert.equal(r.texts.includes("Disconnected"), false, "still loading: nothing claimed");
  // D57: Herdr still listing the machine's terminals (Windows) with their last status: disconnected wins,
  // no attention; ready or loading, the terminal's own status.
  const listed = (layout) => ({ ...withStatus("blocked"), spaces: () => [{ id: a.space, name: "S", machine: "m3-max", tabs: [{ id: a.tab, name: "1" }] }],
    machines: () => [{ name: null, layout: "ready" }, { name: "m3-max", layout }] });
  r = renderTexts(GRID, "header", away, {}, listed("unavailable"));
  assert.ok(r.texts.includes("Disconnected"));
  assert.equal(r.texts.includes("Needs input"), false, "no older status or attention while disconnected");
  for (const layout of ["ready", "loading"]) {
    r = renderTexts(GRID, "header", away, {}, listed(layout));
    assert.ok(r.texts.includes("Needs input"), layout);
    assert.equal(r.texts.includes("Disconnected"), false, layout);
  }
  // A local shell is never taken for a remote machine's.
  r = renderTexts(GRID, "header", new Map(), {}, { ...withStatus(null), machines: () => [{ name: "m3-max", layout: "unavailable" }] });
  assert.equal(r.texts.includes("Disconnected"), false);
});

test("D62: a focused cell that needs the person keeps the focus line inside its attention frame", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const a = ref(1);
  const theme = () => ({ accent: "#acc", blocked: "#b10", selected: "#5e1", chrome: "#c4c", border: "#b0b" });
  const look = (status, focus) => renderTexts(GRID, "header", new Map(), {}, {
    theme, focused: () => focus ? { space: a.space, tab: a.tab, pane: null, terminal: a.address } : null,
    panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab, status, program: { name: "Claude Code", agent: true } }] }).calls;
  const has = (calls, name, value) => calls.some(([n, v]) => n === name && v === value);
  let calls = look("blocked", true);
  assert.ok(has(calls, "border_color", "#b10"), "framed for attention");
  assert.ok(has(calls, "bg", "#acc"), "and the focus line drawn");
  calls = look("blocked", false);
  assert.ok(has(calls, "border_color", "#b10"));
  assert.equal(has(calls, "bg", "#acc"), false, "no focus line on a cell without the keyboard");
  calls = look("working", true);
  assert.ok(has(calls, "border_color", "#acc"), "a focused cell otherwise: its accent border line, as before");
  assert.equal(has(calls, "border_color", "#b10"), false);
});

test("D54: the cell menu renames, colors and resets the cell it was opened for", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const store = new Map();
  const live = { checking: () => false };
  let r = renderTexts(GRID, "cell-actions", store, { terminal: "t1" }, live);
  for (const word of ["Rename", "Change color", "Reset appearance", "Blue", "Default"]) assert.ok(r.texts.includes(word), word);
  r.clicks["tg-color-blue"]();
  assert.equal(store.get(gridCore.STATE_KEY).cells[0].color, "blue");
  r = renderTexts(GRID, "cell-actions", store, { terminal: "t1" }, live);
  r.clicks["tg-menu-reset-look"]();
  assert.equal(store.get(gridCore.STATE_KEY).cells[0].color, undefined);
  // Opened for a terminal the cell no longer shows: nothing saved.
  r = renderTexts(GRID, "cell-actions", store, { terminal: "t9" }, live);
  r.clicks["tg-color-red"]();
  assert.equal(store.get(gridCore.STATE_KEY).cells[0].color, undefined);
});

// ---- UX-02..UX-06, UX-08 ---------------------------------------------------------------------

test("UX-06: profiles keep an arrangement apart from the live Grid; delete keeps the Grid; a gone terminal is no change", () => {
  const { addProfile, updateProfile, renameProfile, deleteProfile, applyProfile, profileChanged, normalizeProfiles } = gridCore;
  const live = [{ ...ref(1) }, { ...ref(2) }];
  let state = assign(assign(setPreset(normalize(), "1x2"), 0, ref(1)), 1, ref(2));
  state = { ...gridCore.setAppearance(state, 0, { label: "API", color: "green" }), zoom: 0, back: "main", fonts: { "1x2": 11 }, ratios: { "1x2": { "cell-0": { weight: 0.3 } } } };
  assert.deepEqual(normalizeProfiles(null), { active: null, list: [] }, "no profiles: the Grid works as before");
  assert.deepEqual(normalizeProfiles({ active: "x", list: [{ id: "a" }, { id: "b", name: " " }, 5] }), { active: null, list: [] }, "bad entries dropped");
  let profiles = addProfile(null, "  Development ", state);
  assert.equal(profiles.active, "p1");
  assert.equal(profiles.list[0].name, "Development");
  assert.equal(profiles.list[0].grid.zoom, undefined, "no zoom, no back, no focus in a profile");
  assert.equal(profiles.list[0].grid.back, undefined);
  assert.equal(addProfile(profiles, "   ", state).list.length, 1, "no name: nothing saved");
  assert.equal(profileChanged(normalize(state), profiles.list[0], live), false);
  // Herdr writes sizes back as f32: not a change.
  const f32 = { ...state, ratios: { "1x2": { "cell-0": { weight: Math.fround(0.3) } } } };
  assert.equal(profileChanged(f32, profiles.list[0], live), false);
  // A terminal of the profile gone: the bar empties its cell, which is no change of the person's.
  assert.equal(profileChanged(closeCell(state, 1), profiles.list[0], [live[0]]), false);
  assert.equal(profileChanged(closeCell(state, 1), profiles.list[0], live), true, "unassigned by the person: changed");
  assert.equal(profileChanged(gridCore.setAppearance(state, 0, { color: "red" }), profiles.list[0], live), true, "colors count");
  profiles = addProfile(profiles, "Infra", setPreset(normalize(), "3x3"));
  assert.deepEqual(profiles.list.map((p) => p.id), ["p1", "p2"]);
  // Applying: the arrangement, zoom off, the layout to go back to kept; the gone terminal still referenced.
  const shown = applyProfile({ ...setPreset(normalize(), "3x3"), back: "main" }, profiles.list[0]);
  assert.equal(shown.preset, "1x2");
  assert.equal(shown.zoom, null);
  assert.equal(shown.back, "main");
  assert.equal(shown.fonts["1x2"], 11);
  assert.deepEqual(shown.cells.slice(0, 2).map((c) => [c.address, c.label, c.color]), [["t1", "API", "green"], ["t2", undefined, undefined]]);
  assert.equal(gridCore.reconcile(shown, [live[0]]).cells[1], null, "a gone terminal shows as an empty cell, never another one");
  assert.equal(profiles.list[0].grid.cells[1].address, "t2", "and stays in the profile");
  profiles = updateProfile(profiles, "p1", setPreset(normalize(), "2x2"));
  assert.equal(profiles.list[0].grid.preset, "2x2");
  profiles = renameProfile(profiles, "p1", "Dev");
  assert.equal(profiles.list[0].name, "Dev");
  profiles = deleteProfile(profiles, "p2");
  assert.equal(profiles.active, "p2" === profiles.active ? null : profiles.active);
  profiles = { ...profiles, active: "p1" };
  profiles = deleteProfile(profiles, "p1");
  assert.deepEqual(profiles, { active: null, list: [] }, "the active one deleted: no profile linked");
  // The same terminal in two profiles is fine; one Grid never shows it twice.
  const twice = normalize({ preset: "1x2", cells: [ref(1), ref(1)] });
  assert.equal(twice.cells[1], null);
});

test("UX-06: showing a profile writes its arrangement, sizes and font at once, starts or ends no terminal, and gives the keyboard to a shown cell", async () => {
  const state = assign(setPreset(normalize(), "1x1"), 0, ref(1));
  const grid = gridHarness(state);
  grid.tree = setIntegratedMode(installGrid(original), state, true, 13);
  let saved = assign(assign(setPreset(normalize(), "1x2"), 0, ref(9)), 1, ref(2));   // t9 is gone
  saved = { ...saved, fonts: { "1x2": 17 }, ratios: { "1x2": { "cell-0": { weight: 0.25 }, "cell-1": { weight: 0.75 } } } };
  grid.profiles = gridCore.addProfile(gridCore.addProfile(null, "Dev", saved), "Other", state);
  const bar = grid.bar();
  const cx = { ...asyncCx(grid.clock), timer: { after: (_ms, fn) => fn(cx), every() {} }, spawn: (fn) => fn(cx) };
  await bar.command("profile-p1", cx);
  assert.equal(grid.profiles.active, "p1");
  const cells = [];
  const walk = (node) => { if (node?.content?.terminal) cells.push(node.content.terminal); for (const child of node?.children ?? []) walk(child); };
  walk(grid.tree);
  assert.deepEqual(cells, ["t2"], "only the live terminal; the gone one's cell is empty");
  assert.equal(grid.tree.font_size, 17, "the profile's Grid font");
  const row = gridCore.gridNode(grid.tree).children[0];
  assert.deepEqual(row.children.map((c) => c.size), [{ weight: 0.25 }, { weight: 0.75 }], "its sizes, not the ones on screen");
  assert.deepEqual(grid.focused, ["t2"], "the keyboard goes to a shown cell");
  assert.equal(grid.runs.some(([name]) => /^(pane|tab|space)\.close|terminal\./.test(name)), false, "no terminal touched");
  assert.equal(grid.profiles.list[0].grid.cells[0].address, "t9", "the gone terminal stays in the profile");
  // Off the Grid, nothing.
  grid.tree = installGrid(original);
  grid.writes.length = 0;
  await bar.command("profile-p2", cx);
  assert.equal(grid.writes.length, 0);
});

test("UX-06: the profile popup asks before replacing unsaved changes, saves only when told, and deleting keeps the Grid", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const a = ref(1);
  const state = assign(setPreset(normalize(), "2x2"), 0, a);
  const store = new Map([[gridCore.STATE_KEY, state], [gridCore.PROFILES_KEY, gridCore.addProfile(gridCore.addProfile(null, "Dev", setPreset(normalize(), "1x1")), "Ops", state)]]);
  store.set(gridCore.PROFILES_KEY, { ...store.get(gridCore.PROFILES_KEY), active: "p1" });
  let r = renderTexts(GRID, "profiles", store);
  assert.ok(r.texts.includes("Dev *"), "the active profile marked changed");
  r.writes.length = 0;
  r.buttons["tg-profile-p2"](null, r.cx);
  assert.deepEqual(r.runs, [], "not switched yet: asked first");
  r.view.render(r.cx);
  assert.ok(r.texts.includes("“Dev” has unsaved changes."));
  r.buttons["tg-profile-cancel"](null, r.cx);
  r.view.render(r.cx);
  r.buttons["tg-profile-p2"](null, r.cx);
  r.view.render(r.cx);
  r.buttons["tg-profile-switch"](null, r.cx);
  assert.deepEqual(r.runs, [["terminal-grid.profile-p2"]]);
  assert.deepEqual(r.writes, [], "switch without saving: the profile untouched");
  // Save and switch updates the active profile first.
  r = renderTexts(GRID, "profiles", store);
  r.buttons["tg-profile-p2"](null, r.cx);
  r.view.render(r.cx);
  r.buttons["tg-profile-save-switch"](null, r.cx);
  assert.equal(store.get(gridCore.PROFILES_KEY).list[0].grid.preset, "2x2");
  assert.deepEqual(r.runs, [["terminal-grid.profile-p2"]]);
  // Delete: asked, then only the profile goes.
  r = renderTexts(GRID, "profiles", store);
  r.writes.length = 0;
  r.buttons["tg-profile-delete"](null, r.cx);
  r.view.render(r.cx);
  r.buttons["tg-profile-delete-confirm"](null, r.cx);
  assert.deepEqual(r.writes, [gridCore.PROFILES_KEY]);
  assert.deepEqual(store.get(gridCore.PROFILES_KEY).list.map((p) => p.name), ["Ops"]);
  assert.equal(store.get(gridCore.PROFILES_KEY).active, null);
  assert.equal(store.get(gridCore.STATE_KEY), state, "the Grid on screen stays");
  // Korean.
  r = renderTexts(GRID, "profiles", new Map([[LANGUAGE_KEY, "ko"]]));
  assert.ok(r.texts.includes("그리드 프로필") && r.texts.includes("프로필 저장"));
});

test("UX-02/UX-03: the picker filters by placement with search, counts without its own filter, and sums up in its footer", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const space = (id, name, machine) => ({ id, name, machine, tabs: [{ id: `tab-${id}`, name: "1" }] });
  const pane = (n, id, extra = {}) => ({ terminal: `t${n}`, pane: `p${n}`, tab: `tab-${id}`, program: { name: `agent${n}` }, ...extra });
  // t1 in cell 1, t3 in a hidden slot (outside 1x1): both Assigned.
  let state = assign(setPreset(normalize(), "1x1"), 0, { address: "t1", pane: "p1", tab: "tab-l", space: "l" });
  state = normalize({ ...state, cells: state.cells.map((c, i) => i === 5 ? { address: "t3", pane: "p3", tab: "tab-m", space: "m", machine: "m3" } : c) });
  const { texts, buttons, view, cx } = renderTexts(GRID, "picker", new Map([[gridCore.STATE_KEY, state]]), {}, {
    spaces: () => [space("l", "home", undefined), space("m", "app", "m3")],
    panes: () => [pane(1, "l", { title: "AUTH-2 FINAL" }), pane(2, "l"), pane(3, "m")],
  });
  const names = () => texts.filter((text) => /^agent\d$/.test(text));
  assert.deepEqual(names(), ["agent1", "agent2", "agent3"], "All by default");
  assert.ok(texts.includes("AUTH-2 FINAL"), "the task title on its own line");
  assert.ok(texts.includes("Cell 6 (hidden)"), "a hidden slot says so");
  assert.ok(texts.includes("3 terminals · 1 unassigned"));
  assert.ok(texts.includes("Esc to close"));
  const again = (query = "") => { texts.length = 0; view.search = { value: () => query, focus() {} }; view.render(cx); };
  buttons["tg-pick-filter-unassigned"](null, cx);
  again();
  assert.deepEqual(names(), ["agent2"]);
  assert.ok(texts.includes("1 terminal · 1 unassigned"));
  buttons["tg-pick-filter-assigned"](null, cx);
  again();
  assert.deepEqual(names(), ["agent1", "agent3"], "hidden slots count as assigned");
  assert.equal(texts.includes("home") && texts.includes("app"), true);
  again("m3");
  assert.deepEqual(names(), ["agent3"], "search and filter together");
  assert.equal(texts.includes("home"), false, "a group with no match hides");
  // Counts follow the search, not the chosen filter.
  const chipCounts = texts.filter((text, i) => /^\d+$/.test(text) && ["All", "Unassigned", "Assigned"].includes(texts[i - 1]));
  assert.deepEqual(chipCounts, ["1", "0", "1"]);
  // A fresh picker starts at All.
  const fresh = renderTexts(GRID, "picker", new Map([[gridCore.STATE_KEY, state]]), {}, {
    spaces: () => [space("l", "home", undefined)], panes: () => [pane(1, "l"), pane(2, "l")] });
  assert.deepEqual(fresh.texts.filter((text) => /^agent\d$/.test(text)), ["agent1", "agent2"]);
  const ko = renderTexts(GRID, "picker", new Map([[LANGUAGE_KEY, "ko"]]));
  assert.ok(["전체", "미배치", "배치됨", "Esc로 닫기"].every((word) => ko.texts.includes(word)));
});

test("UX-04: a middle-width header keeps Maximize and Unassign and puts the rest under ⋯; a narrow one keeps ⋯", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const a = ref(1);
  const r = renderTexts(GRID, "header", new Map(), {}, { panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab, status: "working", program: { name: "Claude Code", agent: true } }] });
  const ids = () => Object.keys(r.buttons);
  assert.ok(["tg-zoom-0", "tg-close-0", "tg-cell-actions-0"].every((id) => ids().includes(id)));
  assert.equal(ids().includes("tg-go-0") || ids().includes("tg-swap-0"), false);
  r.view.wideHeader = true; r.view.render(r.cx);
  assert.ok(["tg-go-0", "tg-swap-0", "tg-zoom-0", "tg-close-0", "tg-cell-actions-0"].every((id) => ids().includes(id)));
  assert.ok(r.calls.some(([name, text]) => name === "child" && text === "Working"), "wide: the status in words");
  for (const key of Object.keys(r.buttons)) delete r.buttons[key];
  r.view.wideHeader = false; r.view.compactHeader = true; r.view.render(r.cx);
  assert.deepEqual(ids(), ["tg-cell-actions-0"], "narrow: ⋯ only (every action is in its menu)");
  r.runs.length = 0;
  r.buttons["tg-cell-actions-0"](null, r.cx);
  assert.deepEqual(r.runs, [["openOverlay", "cell-actions"]]);
});

test("D68: a middle-width header too narrow for the words keeps a cell that needs the person to its dot, its name and ⋯", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const a = ref(1);
  const r = renderTexts(GRID, "header", new Map(), {}, { panes: () => [{ terminal: a.address, pane: a.pane, tab: a.tab, status: "blocked", program: { name: "Claude Code", agent: true } }] });
  const words = () => r.calls.some(([name, text]) => name === "child" && text === "Needs input");
  assert.equal(words(), false, "under 240 px: the dot only");
  assert.ok(["tg-zoom-0", "tg-close-0", "tg-cell-actions-0"].every((id) => Object.keys(r.buttons).includes(id)));
  r.calls.length = 0;
  r.view.wordsHeader = true; r.view.render(r.cx);
  assert.equal(words(), true, "240 px and more: the words");
});

test("UX-05: the Grid toolbar sums up its agents by Herdr's status, plain shells left out; a pick moves the keyboard only then", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const [a, b, c, d] = [ref(1), ref(2), ref(3), ref(4)];
  let state = [a, b, c].reduce((s, r, i) => assign(s, i, r), setPreset(normalize(), "2x2"));
  state = normalize({ ...state, cells: state.cells.map((cell, i) => i === 7 ? d : cell) });   // d: hidden slot
  const panes = () => [
    { terminal: a.address, pane: a.pane, tab: a.tab, status: "blocked", program: { name: "Claude Code", agent: true } },
    { terminal: b.address, pane: b.pane, tab: b.tab, status: null, program: { name: "zsh", shell: true } },
    { terminal: c.address, pane: c.pane, tab: c.tab, status: "working", program: { name: "Codex", agent: true } },
    { terminal: d.address, pane: d.pane, tab: d.tab, status: "working", program: { name: "Codex", agent: true } },
  ];
  const spaces = () => [a, b, c, d].map((r) => ({ id: r.space, name: r.space, tabs: [{ id: r.tab, name: "1" }] }));
  const store = new Map([[gridCore.STATE_KEY, state]]);
  const r = renderTexts(GRID, "controls", store, { integrated: false }, { panes, spaces });
  assert.ok(r.texts.includes("Needs input 1") && r.texts.includes("Working 2"), "hidden cells counted, each agent once");
  assert.equal(r.texts.some((text) => /^(Idle|Done|Disconnected) /.test(text)), false, "no empty statuses");
  assert.deepEqual(r.writes, [], "drawing changes nothing");
  r.buttons["tg-status-blocked"](null, r.cx);
  assert.deepEqual(r.writes, ["terminal-grid.focus"], "one cell: it gets the keyboard");
  assert.equal(store.get("terminal-grid.focus").address, "t1");
  r.writes.length = 0;
  r.buttons["tg-status-working"](null, r.cx);
  assert.deepEqual(r.runs.at(-1), ["openOverlay", "status-list"], "more than one: a list");
  assert.deepEqual(r.writes, []);
  const list = renderTexts(GRID, "status-list", store, { status: "working" }, { panes, spaces });
  assert.ok(list.texts.includes("Cell 3") && list.texts.includes("Cell 8 (hidden)"));
  list.writes.length = 0;
  list.buttons["tg-status-item-7"](null, list.cx);
  assert.deepEqual(list.writes, [], "a hidden cell gets no keyboard");
  list.buttons["tg-status-item-2"](null, list.cx);
  assert.deepEqual(list.writes, ["terminal-grid.focus"]);
  // A cell behind a zoomed one: the zoom goes first.
  store.set(gridCore.STATE_KEY, { ...state, zoom: 0 });
  list.writes.length = 0;
  list.buttons["tg-status-item-2"](null, list.cx);
  assert.deepEqual(list.writes, [gridCore.STATE_KEY, "terminal-grid.focus"]);
  assert.equal(store.get(gridCore.STATE_KEY).zoom, null);
});

test("UX-08: the language is a Toolkit setting in the Grid toolbar, reachable with an empty Grid; not in the cell menu", () => {
  const GRID = "../grid-toolkit/mods/terminal-grid/main.js";
  const empty = new Map([[gridCore.STATE_KEY, normalize()]]);
  const tools = renderTexts(GRID, "controls", empty, { integrated: false });
  tools.buttons["tg-settings"](null, tools.cx);
  assert.deepEqual(tools.runs, [["openOverlay", "settings"]]);
  const settings = renderTexts(GRID, "settings", empty);
  assert.ok(settings.texts.includes("Settings") && settings.texts.includes("Language"));
  const menu = renderTexts(GRID, "cell-actions", new Map());
  assert.equal(menu.texts.includes("English") || menu.texts.includes("Language"), false);
});

test("D43/D48: a run that makes the lock between another run's takeover removing the ended lock and making its own gets in alone", (t) => {
  // Why the five-runs test above once counted no takeover: this order. The lock is never held twice,
  // the ended lock is gone, the run that was taking over stops with `locked` and says nothing else.
  const { kit, home } = fixture(t);
  const said = [];
  const make = (name) => new Toolkit({ home, source: kit.source, app: false, platform: "darwin", log: (line) => said.push(`${name}: ${line}`) });
  const a = make("a"), b = make("b");
  const dir = path.join(home, "herdr-grid-toolkit");
  fs.mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, "install.lock");
  fs.writeFileSync(lock, JSON.stringify({ pid: spawnSync(process.execPath, ["-e", ""]).pid, host: os.hostname() }));
  const rm = fs.rmSync;
  let held = null;
  fs.rmSync = (file, ...rest) => {
    const result = rm(file, ...rest);
    if (file === lock && held === null) held = b.lock(lock);   // b starts right after a removed the ended lock
    return result;
  };
  try {
    assert.throws(() => a.lock(lock), /may hold .*install\.lock/, "the run taking over finds the new lock and stops");
  } finally {
    fs.rmSync = rm;
  }
  assert.equal(typeof held, "number", "the other run holds the lock, made as on a free one");
  assert.deepEqual(said, [], "nobody says it took the lock over");
  assert.equal(fs.readFileSync(lock, "utf8"), b.lockOwner(), "the lock is that run's own");
  assert.equal(fs.existsSync(`${lock}.takeover`), false, "no takeover file left");
  b.unlock(held, lock);
  assert.equal(fs.existsSync(lock), false);
});

// ---- UX-10: the external Chat Mod's view in a cell -------------------------------------------------

test("UX-10: a cell's view is saved on its assignment and moves, never carries over to another terminal", () => {
  const { setView, CHAT_VIEW, profileChanged } = gridCore;
  let state = assign(assign(normalize(), 0, ref(1)), 1, ref(2));
  state = setView(state, 0, CHAT_VIEW);
  assert.equal(state.cells[0].view, "chat");
  assert.equal(normalize({ ...state, cells: [{ ...ref(1), view: "other" }] }).cells[0].view, undefined, "only chat is kept");
  assert.equal(setView(state, 2, CHAT_VIEW).cells[2], null, "an empty cell has none");
  // Moved (drag, swap, the picker moving it) it keeps its view; another terminal put in its place has none.
  assert.equal(gridCore.swap(state, 0, 1).cells[1].view, "chat");
  assert.equal(assign(state, 3, ref(1)).cells[3].view, "chat");
  assert.equal(assign(state, 0, ref(5)).cells[0].view, undefined);
  assert.equal(closeCell(state, 0).cells[0], null);
  assert.equal(gridCore.clearCells(state).cells.some(Boolean), false);
  assert.equal(setView(state, 0, null).cells[0].view, undefined);
  // A profile tells a changed view from its own (its terminals live).
  const live = [ref(1), ref(2)].map((r) => ({ ...r, machine: null }));
  const profile = { grid: gridCore.profileGrid(state) };
  assert.equal(profileChanged(state, profile, live), false);
  assert.equal(profileChanged(setView(state, 0, null), profile, live), true);
});

test("UX-10: the layout shows the Chat Mod's view only for the cells the bar names; the rest stay terminal blocks", () => {
  const state = gridCore.setView(assign(assign(normalize(), 0, ref(1)), 1, ref(2)), 1, gridCore.CHAT_VIEW);
  const plain = { children: gridChildren(state) };
  assert.deepEqual(findNode(plain, "tg-term-1").content, { terminal: "t2" }, "a saved chat view alone shows nothing new");
  const shown = { children: gridChildren(state, new Set([1])) };
  assert.deepEqual(findNode(shown, "tg-term-1").content, { mod: "chat", props: { terminal: "t2" } });
  assert.deepEqual(findNode(shown, "tg-term-0").content, { terminal: "t1" });
  assert.equal(findNode(shown, "tg-head-1").content.props.terminal, "t2", "the header stays the Grid's");
});

function chatGrid({ chat = true, panes, terminals } = {}) {
  const grid = gridHarness(gridCore.setView(assign(normalize(), 0, ref(1)), 0, gridCore.CHAT_VIEW));
  const agent = { key: "claude", name: "Claude Code", agent: true };
  grid.chat = chat;
  grid.panes = panes ?? [
    { terminal: "t1", pane: "p1", tab: "tab1", cwd: "/work/a", app: "claude-code", program: agent },
    { terminal: "t2", pane: "p2", tab: "tab2", cwd: "/work/b", app: "claude-code", program: agent },
  ];
  grid.terminals = terminals ?? [{ address: "t1", state: "live" }, { address: "t2", state: "live" }];
  return grid;
}
const termContent = (grid) => findNode(grid.tree, "tg-term-0")?.content;
const agentPane = (over) => ({ terminal: "t2", pane: "p2", tab: "tab2", cwd: "/work/a", app: "claude-code", program: { key: "claude", name: "Claude Code", agent: true }, ...over });

test("UX-10: a cell saved as chat shows the Chat Mod's view when the Grid opens, its terminal otherwise", async () => {
  const shown = chatGrid();
  await shown.bar().command("enter", asyncCx(shown.clock));
  assert.deepEqual(termContent(shown), { mod: "chat", props: { terminal: "t1" } });
  // Terminal instead: no compatible Chat Mod, a plain shell, an ended terminal, a Chat Mod pane in the agent's tab
  // (its own Hide terminal and Close act there), another agent of the same kind in the same folder (the Chat Mod
  // could show that one's conversation), an unknown folder.
  const cases = {
    "no Chat Mod": chatGrid({ chat: false }),
    "plain shell": chatGrid({ panes: [{ terminal: "t1", pane: "p1", tab: "tab1", cwd: "/work/a", program: { key: "shell", name: "zsh", shell: true, agent: false } }] }),
    "ended": chatGrid({ terminals: [{ address: "t1", state: "exited" }] }),
    "chat pane in its tab": chatGrid({ panes: [chatGrid().panes[0], { pane: "pc", mod: "chat", tab: "tab1" }] }),
    // D73: anywhere, since the view's Close chat (an ended agent) closes the focused Chat Mod pane of any tab.
    "chat pane in another tab": chatGrid({ panes: [chatGrid().panes[0], { pane: "pc", mod: "chat", tab: "tab9" }] }),
    "same kind, same folder": chatGrid({ panes: [chatGrid().panes[0], agentPane()] }),
    "no folder": chatGrid({ panes: [{ ...chatGrid().panes[0], cwd: null }] }),
  };
  for (const [name, grid] of Object.entries(cases)) {
    await grid.bar().command("enter", asyncCx(grid.clock));
    assert.deepEqual(termContent(grid), { terminal: "t1" }, name);
    assert.equal(normalize(grid.state ?? gridCore.setView(assign(normalize(), 0, ref(1)), 0, "chat")).cells[0].view, "chat", `${name}: the saved view stays`);
  }
  // Another kind of agent, or the same kind in another folder or on another machine, is no reason.
  for (const other of [agentPane({ app: "codex", program: { key: "codex", agent: true } }), agentPane({ cwd: "/work/b" })]) {
    const grid = chatGrid({ panes: [chatGrid().panes[0], other] });
    await grid.bar().command("enter", asyncCx(grid.clock));
    assert.equal(termContent(grid).mod, "chat");
  }
});

test("UX-10: a terminal shown as itself turns into its chat view only when asked, not when the view becomes possible", async () => {
  const grid = chatGrid({ chat: false });
  const bar = grid.bar();
  const cx = asyncCx(grid.clock);
  await bar.command("enter", cx);
  assert.deepEqual(termContent(grid), { terminal: "t1" });
  grid.chat = true;                                   // the Chat Mod is back (or the other agent left)
  await bar.sync(cx);
  assert.deepEqual(termContent(grid), { terminal: "t1" }, "its view would take the person's typing");
  grid.showChat = { address: "t1", at: grid.clock.now };   // the header's Show as chat
  await bar.sync(cx);
  assert.deepEqual(termContent(grid), { mod: "chat", props: { terminal: "t1" } });
  await bar.sync(cx);
  assert.equal(grid.showChat, null, "the request is spent once shown");
  grid.chat = false;                                  // gone again: back to the terminal at once
  await bar.sync(cx);
  assert.deepEqual(termContent(grid), { terminal: "t1" });
});

test("UX-10: the Chat Mod is recognised by its published manifests, not by a Mod named chat", async () => {
  const look = async (files) => {
    const shares = {};
    const Grid = loadMod("../grid-toolkit/mods/terminal-grid/main.js", {
      ...gridCore, ...gridIntegration,
      View: class {}, props: () => ({ role: "bar" }), checking: () => false, appHome: () => "/home",
      readTextFile: async (file) => files[file.replace("/home/mods/", "")] ?? null,
      shared: (key) => shares[key] ?? null, setShared: (key, value) => { shares[key] = value; },
      nextCommand: () => new Promise(() => {}),
    });
    const tasks = [];
    const cx = { timer: { after: () => {}, every: () => {} }, spawn: (callback) => tasks.push(callback(cx)) };
    new Grid().init(null, cx);
    await tasks[0];   // the first look; the command loop never ends
    return shares["terminal-grid.chat"];
  };
  const chat = '{ "place": "none", "title": "Chat", "focusable": true, "overlay": { "kind": "dialog", "width": 760, "height": 0.85 } }';
  const file = '{ "place": "none" }';
  assert.equal(await look({ "chat/mod.json": chat, "chat-file/mod.json": file }), true);
  assert.equal(await look({ "chat/mod.json": chat }), false, "without its companion");
  assert.equal(await look({ "chat/mod.json": '{ "place": "bottom", "title": "Chat" }', "chat-file/mod.json": file }), false, "another Mod named chat");
  assert.equal(await look({ "chat/mod.json": "not json", "chat-file/mod.json": file }), false);
  assert.equal(await look({}), false);
});

test("D74: picking the agent a chat cell shows keeps the Grid like a terminal cell; its header holds the keyboard", async () => {
  const grid = chatGrid();
  grid.state = assign(gridCore.setView(assign(normalize(), 0, ref(1)), 0, gridCore.CHAT_VIEW), 1, ref(2));
  const bar = grid.bar();
  const cx = asyncCx(grid.clock);
  await bar.command("enter", cx);
  assert.equal(termContent(grid).mod, "chat");
  grid.focus = { space: "s2", tab: "tab2", pane: null, terminal: "t2" };   // typing in the terminal cell
  bar.followSelection(cx);
  grid.shares.length = 0; grid.runs.length = 0;
  grid.focus = { space: "s1", tab: "tab1", pane: "p1", terminal: "t1" };   // the sidebar: the chat cell's agent
  bar.followSelection(cx);
  assert.ok(!bar.leaving, "the Grid stays");
  assert.ok(grid.shares.includes("terminal-grid.focus-chat"), "the chat cell's header is asked to hold the keyboard");
  assert.equal(grid.runs.some(([name, args]) => name === "pane.focus" && args?.terminal === "t1"), false, "never the hidden pane");
  bar.followSelection(cx);   // the same frame again: nothing more
  assert.equal(grid.shares.filter((key) => key === "terminal-grid.focus-chat").length, 1);
  grid.focus = { space: "s9", tab: "tab9", pane: "p9", terminal: "t9" };   // an agent the Grid doesn't show
  bar.followSelection(cx);
  assert.ok(bar.leaving > 0, "leaves, as before");
});

test("D74: the picked agent's own chat cell wins over a terminal cell of its space (seen on Windows)", async () => {
  // The chat cell's agent (t1, tab1) shares its space with a terminal cell in another tab (t3, tab3). Picking the
  // agent once gave the keyboard to that terminal cell (matched by space before any chat cell was looked at).
  const grid = chatGrid({ panes: [
    ...chatGrid().panes,
    { terminal: "t3", pane: "p3", tab: "tab3", cwd: "/work/a", program: { key: "shell", name: "zsh", shell: true, agent: false } },
  ], terminals: [{ address: "t1", state: "live" }, { address: "t2", state: "live" }, { address: "t3", state: "live" }] });
  grid.spaces = [{ id: "s1", tabs: [{ id: "tab1" }, { id: "tab3" }] }, { id: "s2", tabs: [{ id: "tab2" }] }];
  const canary = { address: "t3", pane: "p3", space: "s1", tab: "tab3" };
  grid.state = assign(assign(gridCore.setView(assign(normalize(), 0, ref(1)), 0, gridCore.CHAT_VIEW), 1, canary), 2, ref(2));
  const bar = grid.bar();
  const cx = asyncCx(grid.clock);
  await bar.command("enter", cx);
  assert.equal(termContent(grid).mod, "chat");
  grid.focus = { space: "s2", tab: "tab2", pane: null, terminal: "t2" };   // typing in a cell of another space
  bar.followSelection(cx);
  grid.shares.length = 0; grid.runs.length = 0;
  grid.focus = { space: "s1", tab: "tab1", pane: "p1", terminal: "t1" };   // the sidebar: the chat cell's agent
  bar.followSelection(cx);
  assert.ok(!bar.leaving, "the Grid stays");
  assert.ok(grid.shares.includes("terminal-grid.focus-chat"), "its chat cell's header holds the keyboard");
  assert.equal(grid.runs.some(([name, args]) => name === "pane.focus" && args?.terminal === "t3"), false, "not the other terminal cell");
  // Its tab or space alone still goes to a terminal cell first, as for D34.
  grid.focus = { space: "s2", tab: "tab2", pane: null, terminal: "t2" };
  bar.followSelection(cx);
  grid.runs.length = 0;
  grid.focus = { space: "s1", tab: "tab3", pane: "p9", terminal: "t9" };   // another terminal of the canary's tab
  bar.followSelection(cx);
  assert.ok(grid.runs.some(([name, args]) => name === "pane.focus" && args?.terminal === "t3"), "the tab's terminal cell");
});

// ---- UX-11: Herdr's Gallery ------------------------------------------------------------------------------

const GALLERY = new URL("../grid-toolkit/", import.meta.url);

test("UX-11: the Gallery folder is a Herdr home whose generated files match their sources", () => {
  // Apart from line endings: a Windows checkout has CRLF (Git's core.autocrlf), the repository LF.
  const lf = (text) => text.replaceAll("\r\n", "\n");
  for (const [rel, text] of Object.entries(galleryFiles())) {
    assert.equal(lf(fs.readFileSync(new URL(`../${rel}`, import.meta.url), "utf8")), lf(text), `${rel} is stale: run npm run gallery`);
  }
  for (const rel of ["RECIPE.md", "preview.png", "layouts/grid-toolkit.json", "mods/terminal-grid/main.js", "mods/terminal-grid/i18n/index.js",
    "mods/machine-login/main.js", "mods/machine-login/i18n/index.js"]) assert.ok(fs.existsSync(new URL(rel, GALLERY)), rel);
  // The layout needs only its own two Mods and Herdr's shipped ones; Machine Login sits above Spaces.
  const tree = galleryLayout();
  assert.ok(modReferences({ x: tree }, "terminal-grid").length > 0);
  assert.equal(modReferences({ x: tree }, "machine-login").length, 1);
  assert.equal(findNode(tree, "toolkit-spaces")?.children?.[0]?.content?.mod, "machine-login");
  assert.ok(gridIntegration.isIntegrated(tree));
});

/** A home where the Gallery's steps ran: the layout and both Mod folders copied as they are. */
function galleryHome(t) {
  const s = standalone(t);
  fs.cpSync(new URL("mods/", GALLERY), path.join(s.home, "mods"), { recursive: true });
  fs.copyFileSync(new URL("layouts/grid-toolkit.json", GALLERY), path.join(s.home, "layouts", "grid-toolkit.json"));
  return s;
}

test("UX-11: the installer takes over a Toolkit added from the Gallery, and uninstalls it whole", (t) => {
  const s = galleryHome(t);
  // The keys the Grid bar set on its first start there (as the installer would).
  const keys = s.read("keys.json");
  const mine = gridIntegration.gridKeys(keys, "layout:grid-toolkit", gridIntegration.toggleKey(process.platform === "darwin"));
  fs.writeFileSync(path.join(s.home, "keys.json"), JSON.stringify({ ...keys, "layout:grid-toolkit": mine }));
  const r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /added from Herdr's Gallery/);
  const m = s.manifest();
  assert.equal(m.features["toolkit-layout"].adopted, "gallery");
  assert.deepEqual(m.features["terminal-grid"].originals, {}, "files as this release ships them are the Toolkit's, nothing to put back");
  assert.deepEqual(m.features["machine-login"].originals, {});
  assert.deepEqual(m.features["machine-login"].slots, ["grid-toolkit"]);
  assert.equal(m.features["toolkit-layout"].keys.length, Object.keys(mine).length, "the bar's keys are the Toolkit's");
  // Idempotent from here on, like any install.
  const backups = m.backups.length, layout = s.snapshot();
  assert.equal(s.run("install", "all").status, 0);
  assert.equal(s.manifest().backups.length, backups);
  assert.deepEqual(s.snapshot(), layout);
  assert.equal(s.run("uninstall", "all").status, 0);
  assert.ok(!s.has("layouts/grid-toolkit.json") && !s.has("mods/terminal-grid/main.js") && !s.has("mods/machine-login/main.js"));
  assert.equal(s.read("keys.json")["layout:grid-toolkit"], undefined);
});

test("UX-11: Gallery Mod files with other line endings than the installer's source are the Toolkit's (seen on Windows)", (t) => {
  // Herdr's Gallery copies the files from GitHub with LF; Git for Windows checks the installer's source out
  // with CRLF (core.autocrlf). Turned the other way here, so this runs on every system.
  const s = galleryHome(t);
  const flip = (text) => text.includes("\r\n") ? text.replaceAll("\r\n", "\n") : text.replaceAll("\n", "\r\n");
  const flipped = [];
  for (const mod of ["terminal-grid", "machine-login"]) {
    const dir = path.join(s.home, "mods", mod);
    for (const rel of fs.readdirSync(dir, { recursive: true })) {
      const file = path.join(dir, rel);
      if (!fs.statSync(file).isFile()) continue;
      const text = fs.readFileSync(file, "utf8");
      if (text.includes("\n")) { fs.writeFileSync(file, flip(text)); flipped.push(rel); }
    }
  }
  assert.ok(flipped.includes("main.js"));
  let r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  const m = s.manifest();
  assert.deepEqual(m.features["terminal-grid"].originals, {}, "nothing of the person's to put back");
  assert.deepEqual(m.features["machine-login"].originals, {});
  // The first run backed up before rewriting them (the manifest lists a backup from the next run on).
  const folders = () => fs.readdirSync(path.join(s.home, "herdr-grid-toolkit", "backups")).length;
  const backups = folders(), layout = s.snapshot();
  r = s.run("install", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.equal(folders(), backups, "no new backup");
  assert.deepEqual(s.snapshot(), layout);
  r = s.run("uninstall", "all");
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!s.has("mods/terminal-grid/main.js") && !s.has("mods/machine-login/main.js"), "uninstall removes the Mods whole");
});

test("UX-11: a Gallery layout the person changed stays theirs; Mod files that differ are kept to put back", (t) => {
  const s = galleryHome(t);
  const file = path.join(s.home, "layouts", "grid-toolkit.json");
  const edited = JSON.parse(fs.readFileSync(file, "utf8"));
  edited.children.push({ id: "mine", type: "block", content: { mod: "files" } });
  fs.writeFileSync(file, JSON.stringify(edited));
  const r = s.run("install", "all");
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /wasn't made by the Toolkit/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")), edited);
  // Without the layout, an older or edited copy of a Mod file is backed up and recorded, as before.
  fs.rmSync(file);
  fs.appendFileSync(path.join(s.home, "mods", "terminal-grid", "core.js"), "\n// an earlier copy\n");
  assert.equal(s.run("install", "all").status, 0);
  assert.deepEqual(Object.keys(s.manifest().features["terminal-grid"].originals), ["core.js"]);
});

test("UX-11: in a layout added from the Gallery the Grid bar sets its keys once, as the installer would", async () => {
  const start = async (files, shares = {}) => {
    const writes = [];
    const Grid = loadMod("../grid-toolkit/mods/terminal-grid/main.js", {
      ...gridCore, ...gridIntegration, JSON, Object, Array,
      View: class {}, props: () => ({ role: "bar" }), checking: () => false, appHome: () => "/home", appWindow: () => ({ platform: "macos" }),
      readTextFile: async (file) => files[file] ?? null,
      writeTextFile: async (file, text, expected) => { assert.equal(expected, files[file] ?? null); files[file] = text; writes.push(file); },
      shared: (key) => key === "layout" ? "grid-toolkit" : shares[key] ?? null, setShared: (key, value) => { shares[key] = value; },
      nextCommand: () => new Promise(() => {}),
    });
    const tasks = [];
    const cx = { timer: { after: () => {}, every: () => {} }, spawn: (callback) => tasks.push(callback(cx)) };
    new Grid().init(null, cx);
    await Promise.all(tasks.slice(0, 2));
    return { writes, shares, keys: writes.length ? JSON.parse(files["/home/keys.json"]) : null };
  };
  const files = { "/home/keys.json": JSON.stringify({ global: { "cmd-alt-left": "pane.go:left", "cmd-w": "tab.close", "cmd-k": "app.help" }, "layout:grid-toolkit": { "cmd-w": "tab.close" } }) };
  const first = await start(files);
  assert.deepEqual(first.keys["layout:grid-toolkit"], { "cmd-w": "tab.close", "cmd-alt-g": "terminal-grid.toggle", "cmd-alt-left": "terminal-grid.direction-left-pane" },
    "a key already set in the section stays the person's");
  assert.deepEqual(first.keys.global, { "cmd-alt-left": "pane.go:left", "cmd-w": "tab.close", "cmd-k": "app.help" });
  // Once per layout: taken out again, they stay out.
  delete first.keys["layout:grid-toolkit"]["cmd-alt-g"];
  files["/home/keys.json"] = JSON.stringify(first.keys);
  assert.deepEqual((await start(files, first.shares)).writes, []);
  // The installer sets keys itself: with this layout in its manifest the bar writes nothing; a manifest
  // left by `uninstall all` (no features) manages nothing.
  const managed = JSON.stringify({ features: { "toolkit-layout": { keys: [] } } });
  assert.deepEqual((await start({ ...files, "/home/herdr-grid-toolkit/manifest.json": managed })).writes, []);
  assert.deepEqual((await start({ ...files, "/home/herdr-grid-toolkit/manifest.json": '{"features":{}}' })).writes, ["/home/keys.json"]);
  // keys.json that isn't JSON is the person's to fix.
  assert.deepEqual((await start({ "/home/keys.json": "{ nope" })).writes, []);
});

test("D75: Git blocks that come after the row was measured get their room at once, and give it back when they go", async () => {
  const before = installGrid(gridIntegration.toolkitBase(), "grid-toolkit");
  const after = gridIntegration.addGitPanels(installGrid(gridIntegration.toolkitBase(), "grid-toolkit"), gitSourceOf(WINDOWS("git-tools.pre-dock.json"))).tree;
  assert.ok(findNode(after, "tg-git-log-button"), "the Git button has its own block");
  // As a first measure without them left the blocks: 0 px.
  for (const id of ["tg-git-buttons", "tg-git-log-button"]) findNode(after, id).size = { px: 0 };
  let tree = before;
  const runs = [], store = { "workspace.panels": ["files", "changes"] };
  const element = new Proxy({}, { get: () => () => element });
  // Every Mod re-renders on a shared-state write: the meter's copy then sees the ask.
  let meter = null, meterCx = null;
  // Each copy in a module of its own: on Windows copies started later did not share the meter's module.
  const copy = (role) => new (loadMod("../grid-toolkit/mods/terminal-grid/main.js", {
    ...gridCore, ...gridIntegration, Date, JSON, Math, Map, Set, Number, String, Array, Object, Boolean, Promise, Error,
    View: class {}, Button: { new: () => element }, div: () => element, svg: () => element, h_flex: () => element, v_flex: () => element,
    props: () => role, theme: () => ({}), checking: () => false, layout: () => tree,
    shared: (key) => store[key] ?? null, setShared: (key, value) => { store[key] = value; meter?.render(meterCx); },
    settings: () => ({ zoom: 1 }), appWindow: () => ({ platform: "macos", buttons: false }), appHome: () => "/h",
    readTextFile: (file) => Promise.resolve(file === "/h/mods/git-tools/mod.json" ? "{}" : null),
    run: (name, args) => runs.push([name, args]),
  }))();
  const cx = () => { const tasks = []; return { tasks, notify() {}, timer: { every() {}, after: (_ms, fn) => fn() }, spawn: (fn) => tasks.push(fn({ notify() {} })) }; };
  const metering = copy({ role: "measure", axis: "row" });
  meterCx = cx();
  metering.init({}, meterCx);
  metering.measureRow(1400);
  meter = metering;
  assert.equal(store["terminal-grid.top-room"], "hidden", "no Git blocks when the row was first measured");
  // `update all` puts herdr-git's blocks in; the meter's size doesn't change, the Git button's copy starts.
  tree = after;
  const git = copy({ role: "git", part: "log" }), started = cx();
  git.init({}, started);
  await Promise.all(started.tasks);
  assert.equal(store["terminal-grid.top-room"], "labels", "measured again with the Git blocks in");
  assert.ok(runs.some(([name, args]) => name === "layout.resize" && args.id === "tg-git-log-button" && args.px > 0), "the Git button gets its room back");
  // Taken out again: its copy goes and the row is measured without it.
  tree = before;
  await git.close();
  assert.equal(store["terminal-grid.top-room"], "hidden");
  // A meter that has not measured yet measures nothing for an ask: its own first size does.
  meter = copy({ role: "measure", axis: "row" });
  meterCx = cx();
  meter.init({}, meterCx);
  tree = after;
  const later = copy({ role: "git", part: "log" }), next = cx();
  later.init({}, next);
  await Promise.all(next.tasks);
  assert.equal(store["terminal-grid.top-room"], "hidden", "nothing measured before the meter knows its width");
  meter.measureRow(1400);
  assert.equal(store["terminal-grid.top-room"], "labels");
});

test("D77: entering the Grid with a chat cell's agent selected gives the keyboard to that cell's header, not another cell", async () => {
  const grid = chatGrid();
  grid.state = assign(gridCore.setView(assign(normalize(), 0, ref(1)), 0, gridCore.CHAT_VIEW), 1, ref(2));
  const bar = grid.bar();
  const cx = asyncCx(grid.clock);
  grid.focus = { space: "s1", tab: "tab1", pane: "p1", terminal: "t1" };   // the chat cell's agent is selected
  await bar.command("enter", cx);
  assert.equal(termContent(grid).mod, "chat");
  grid.shares.length = 0; grid.runs.length = 0;
  bar.followSelection(cx);   // the Grid's first frame
  assert.ok(grid.shares.includes("terminal-grid.focus-chat"), "the chat cell's header holds the keyboard");
  assert.equal(grid.runs.some(([name, args]) => name === "pane.focus"), false, "no other cell's terminal takes it, and never the hidden pane");
  // With a terminal cell's own agent selected, that cell takes it, as before (D60).
  const other = chatGrid();
  other.state = assign(gridCore.setView(assign(normalize(), 0, ref(1)), 0, gridCore.CHAT_VIEW), 1, ref(2));
  const bar2 = other.bar();
  other.focus = { space: "s2", tab: "tab2", pane: "p2", terminal: "t2" };
  await bar2.command("enter", asyncCx(other.clock));
  other.runs.length = 0;
  bar2.followSelection(asyncCx(other.clock));
  assert.ok(other.runs.some(([name, args]) => name === "pane.focus" && args?.terminal === "t2"));
});
