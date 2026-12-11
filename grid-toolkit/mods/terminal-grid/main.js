// Cross-Space Terminal Grid. One mod, several roles (props().role):
//   bar          the long-lived copy. The only one that changes the layout: it rebuilds the grid
//                node with layout.set whenever the saved state and the shown tree differ, drops
//                shells that are gone, and runs the terminal-grid.* key commands.
//   controls     the Grid toolbar shown in place of the tab bar (git-tools integration).
//   header       one per shown shell: where it lives, what runs in it, go / replace / zoom / close.
//   empty        a cell without a shell: opens the picker.
//   picker       a popup listing every shell of every space and tab, grouped by machine, then space.
//   presets      the rows-and-columns popup.  settings  the toolbar's settings popup (language).
//   profiles     the toolbar's Grid Profiles popup (UX-06).  status-list  the cells of one agent status (UX-05).
//   cell-actions a narrow header's menu.  measure  reports the grid's size for the font.
//   clear-cells  the Grid toolbar eraser's question before Clear All Cells (D24).
//
// The grid only *views* shells: a cell is Herdr's own terminal block ({ "terminal": address })
// attached to a terminal that stays in its space, tab and pane. Nothing here starts, moves,
// parks or ends a terminal; "close" removes the view. Pane commands (split, close, zoom,
// swap) are never run on a cell: the grid has its own, delivered as terminal-grid.<command>.

import { View, div, svg, image } from "gpui-kit";
import { Button, Input, InputState, h_flex, v_flex } from "gpui-base";
import {
  appHome, exec, notify, props, readTextFile, writeTextFile, run, theme, shared, setShared, layout, panes, spaces, machines, focused, terminals,
  openOverlay, closeOverlay, nextCommand, settings, checking, window as appWindow,
} from "herdr";
import {
  BAR_ID, LAYOUT, MOD, STATE_KEY, ROOT_ID, MAX_AXIS, FONT_MIN, FONT_MAX, parseSize, gridFont, gridSizes, findNode, dims, normalize, same, setPreset, slotOf, assign,
  closeCell, clearCells, hasAssigned, setAppearance, CELL_COLORS, removeEmpty, restoreCell, visibleRows, visibleSlot, toggleZoom, swap, fill, neighbor, neighborShell, reconcile, missing, applyGrid, signature, cellAt, gridNode,
  PROFILES_KEY, normalizeProfiles, addProfile, updateProfile, renameProfile, deleteProfile, applyProfile, profileChanged,
  CHAT_MOD, CHAT_VIEW, setView,
} from "./core.js";

import { GIT_BUTTONS, GIT_LOG_BUTTON, GIT_WIDGET, ROW_METER, TOP_SIZES, topRoom, gridActive, isIntegrated, applyIntegratedGrid, setIntegratedMode, leftGridFont, gridKeys, toggleKey, TOOLKIT_LAYOUT } from "./integration.js";
import { createI18n, EARLIER_LANGUAGE_KEY, LANGUAGE_KEY, LEGACY_LANGUAGE_KEY } from "./i18n/index.js";

// One Toolkit-wide language (Herdr shared state, so every copy and Machine Login redraw at once).
const i18n = createI18n({
  read: () => shared(LANGUAGE_KEY),
  write: (code) => setShared(LANGUAGE_KEY, code),
  // The key under the product's earlier name first, then Terminal Grid's own earliest one.
  legacy: () => shared(EARLIER_LANGUAGE_KEY) ?? shared(LEGACY_LANGUAGE_KEY),
});
const tx = i18n.t;

const BASE_KEY = "terminal-grid.base-font";
let viewport;
let pendingViewport;
let drag = null;
const shapeKey = state => JSON.stringify([state.preset, state.removed, state.zoom, state.cells]);
// Cell geometry while a header is dragged. The terminal under a header is Herdr's own block: a
// Mod can't draw on it or receive its presses, but every header and empty cell sees window moves
// and releases, over terminals too, with its own box. From those boxes the whole cell (header and
// terminal) is the drop area, and nothing is ever put over a terminal. Visual only: hovering
// writes no state, no layout and no file.
const boxes = new Map();
let gridBottom = null;

function cancelDrag(cx) {
  boxes.clear();
  gridBottom = null;
  if (!drag) return;
  const ref = drag.ref;
  const moved = drag.moved;
  drag = null;
  if (moved && onGrid()) requestFocus(ref.address);
  cx?.notify();
}
const FOCUS_KEY = "terminal-grid.focus";
/** D35: asks the Grid's first empty cell to take the keyboard, so no terminal hidden behind the Grid has it. */
const EMPTY_FOCUS_KEY = "terminal-grid.focus-empty";
// D61: the open cell menu's overlay id, so the bar can close it once the Grid is left (its copy may run
// with module state of its own: Windows).
const MENU_KEY = "terminal-grid.cell-menu";
/** D19: how the Git buttons show in the top row ("labels" | "icons" | "hidden"), set by the row meter. */
const ROOM_KEY = "terminal-grid.top-room";
/** D75: the meter measures only when its size changes, but Git blocks that come (`update all` after herdr-git)
 *  or go don't change it: their copies ask it to measure again (`remeasureRow`), or the room stays as it
 *  was without them ("hidden") and the Git button stays at 0 px until the window is resized. The ask goes
 *  through shared state (a count, so two asks in one millisecond still differ), which re-renders the meter's
 *  copy: on Windows copies started later ran in a module of their own, so a module-level handle to the
 *  meter was never there for them. */
const REMEASURE_KEY = "terminal-grid.row-remeasure";
const remeasureRow = () => setShared(REMEASURE_KEY, (Number(shared(REMEASURE_KEY)) || 0) + 1);
const ICON = (name) => `mods/${MOD}/icons/${name}.svg`;


/** UX-10: whether a compatible external Chat Mod is installed (true/false), set by the bar. */
const CHAT_KEY = "terminal-grid.chat";
/** UX-10: asks the header of a cell that just turned into its chat view to hold the keyboard (as D35's empty
 *  cell does), so it stays off the cell's hidden pane. The person clicks the chat's message box to type. */
const CHAT_FOCUS_KEY = "terminal-grid.focus-chat";
/** UX-10: the person asked a cell to show its chat view (the header's Show as chat): { address, at }. */
const CHAT_SHOW_KEY = "terminal-grid.show-chat";
/** UX-11: the layouts whose Grid keys the bar has set (a layout added from Herdr's Gallery), each once. */
const KEYS_SET_KEY = "terminal-grid.keys-set";

const load = () => normalize(shared(STATE_KEY));
function save(next) {
  const clean = normalize(next);
  if (!same(clean, load())) setShared(STATE_KEY, clean);
  return clean;
}

/** Every shell Herdr shows in a pane, in space, tab, pane order, with where it lives. */
function shells() {
  const tabs = new Map();
  for (const space of spaces()) for (const tab of space.tabs) tabs.set(tab.id, { space, tab });
  const out = [];
  for (const pane of panes()) {
    if (!pane.terminal) continue;
    const home = tabs.get(pane.tab);
    if (!home) continue;
    out.push({
      address: pane.terminal, pane: pane.pane, tab: pane.tab, space: home.space.id,
      machine: home.space.machine ?? null, spaceName: home.space.name, tabName: home.tab.name,
      title: pane.name || pane.title || "", program: pane.program ?? null, status: pane.status ?? null,
      index: home.space.index, cwd: pane.cwd ?? null, app: pane.app ?? null,
    });
  }
  return out;
}

/** A machine whose shells can't be listed yet: its saved cells wait, they are not dropped. */
function waiting(machine) {
  const entry = machines().find((item) => (item.name ?? null) === (machine ?? null));
  return !entry || entry.layout !== "ready";
}

const standalone = () => shared("layout") === LAYOUT && layout()?.id === ROOT_ID;
// Any layout carrying the Grid (herdr-git's git-tools, the Toolkit's own), judged by its nodes.
const integrated = () => isIntegrated(layout());
const onGrid = () => standalone() || (integrated() && gridActive(layout()));

// The layout write in flight. Module scope is shared by every copy and outlives them, but
// closing a copy cancels its pending calls, and a cancelled task's promise stays pending for
// ever (gpui-kit `Task`). A write that only cleared itself in `finally` could then hold every
// later write, mode switch and key command for good: in git-tools, cmd-w, cmd-shift-w,
// cmd-alt-arrows and cmd-alt-g all run through this mod's command loop. So a write has an
// owner, its owner's close() releases it, and it expires on its own after WRITE_STALE.
const WRITE_TIMEOUT = 5000;
const WRITE_STALE = WRITE_TIMEOUT + 2000;
/** D34: how long a space/tab change the bar made itself (following a cell) is not read as a pick. */
const FOLLOW_MS = 2000;
let layoutWrite = null;

function writing() {
  if (layoutWrite && Date.now() - layoutWrite.started >= WRITE_STALE) layoutWrite = null;
  return layoutWrite;
}

/** Waits for the write in flight, never longer than that write can live. */
async function writeSettled(cx) {
  while (writing()) await cx.sleep(20);
}

// Herdr 0.1.18 limits nested JS host arguments to 16 levels. The CLI
// accepts the same layout command as JSON and returns its actual result.
function writeLayout(tree, owner) {
  const write = { owner, started: Date.now() };
  layoutWrite = write;
  return (async () => {
    try {
      const payload = JSON.stringify({ layout: tree });
      // Windows process arguments are capped at 32,767 UTF-16 units, including
      // quoting. Personal layouts are watched and writeTextFile checks staleness.
      if (appWindow()?.platform === "windows" && payload.length > 24_000) {
        const path = `${appHome()}/layouts/${shared("layout")}.json`;
        const original = await readTextFile(path);
        if (original === null) throw new Error(tx("grid.error.readLayout"));
        await writeTextFile(path, JSON.stringify(tree, null, 2) + "\n", original);
        return true;
      }
      const result = await exec("herdr-app", ["do", "layout.set", payload], { timeout: WRITE_TIMEOUT });
      // A failed command may print nothing: report its own error, not a JSON parse error.
      if (result.code !== 0) throw new Error(result.stderr || result.stdout || `exit ${result.code}`);
      const response = JSON.parse(result.stdout);
      if (!response.ok) throw new Error(response.error);
      return true;
    } catch (error) {
      notify({ title: tx("grid.error.apply"), body: String(error), level: "error" });
      return false;
    } finally {
      if (layoutWrite === write) layoutWrite = null;
    }
  })();
}

/** `reveal` (leaving only, D34): the shell to show once normal tabs are back: its space, tab and pane. */
async function toggleMode(cx, owner, active = !onGrid(), reveal = null) {
  await writeSettled(cx);
  if (!integrated() || active === onGrid()) return;
  cancelDrag();
  const state = reconcile(load(), shells());
  const base = Number(settings()?.font_size) || 14;
  if (active) setShared(BASE_KEY, base);
  const tree = setIntegratedMode(layout(), state, active, active ? gridFont(state, base, viewport) : undefined, chatCells(state, shells()));
  if (!tree) return;
  setShared(FOCUS_KEY, null);
  // D60: no cell is picked here. The bar's first frame in Grid mode gives the keyboard to the cell of
  // what is selected then (secureKeyboard), so a pick made meanwhile is not overwritten.
  const written = await writeLayout(tree, owner);
  if (written && !active && reveal) {
    run("space.select", { id: reveal.space });
    run("tab.select", { id: reveal.tab });
    run("pane.focus", { pane: reveal.pane });
  }
  return written;
}

/** "Language  English | 한국어": the Toolkit-wide choice, shown in each language's own name. */
function languageRow(t) {
  const current = i18n.language();
  return h_flex().h(22).flex_none().px(3).gap(4).items_center().text_size(11)
    .child(div().flex_1().text_color(t.dim).child(tx("settings.language")))
    .children(Object.entries(i18n.languages).map(([code, name]) => Button.new(`tg-lang-${code}`).h(20).px(6).rounded(4)
      .flex().items_center().cursor_pointer().bg(code === current ? t.selected : "#00000000")
      .text_color(code === current ? t.foreground : t.muted).hover((s) => s.bg(t.hover))
      .accessibility_label(name)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); i18n.setLanguage(code); })
      .child(name)));
}

function programIcon(program, size, color) {
  if (!program?.icon) return null;
  return program.tint ? svg(program.icon).size(size).flex_none().text_color(color) : image(program.icon).w(size).h(size).flex_none();
}

function shellName(shell) {
  const program = shell.program;
  return shell.title || ((program?.agent || program?.shell) && program.name) || program?.name || tx("grid.terminal");
}

function iconButton(t, id, icon, tip, action, active = false, size = 24) {
  return Button.new(id).size(size).flex().items_center().justify_center().rounded(6).flex_none().cursor_pointer()
    .bg(active ? t.selected : "#00000000").text_color(active ? t.foreground : t.muted)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(tip).accessibility_label(tip)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => { cx.stop_propagation(); action(cx); })
    .child(svg(icon.endsWith(".svg") ? icon : ICON(icon)).size(14));
}

function statusMark(t, status) {
  if (status === "working") return div().size(7).flex_none().rounded(4).bg(t.working).loop("opacity", { from: 0.35, to: 1, period: 1200 });
  if (status === "blocked") return div().flex_none().px(6).h(17).flex().items_center().rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child(tx("grid.status.needsYou"));
  if (status === "done") return div().size(7).flex_none().rounded(4).bg(t.done);
  return null;
}

// D54: a cell's own color, a mark at its header's left edge (the terminal's colors never change).
const CELL_COLOR = { blue: "#3b82f6", green: "#22c55e", purple: "#a855f7", orange: "#f97316", red: "#ef4444", gray: "#9ca3af" };

/** D52: what a cell's terminal is doing, from Herdr only: its pane's agent status (`panes()`: working,
 *  blocked, done, idle; null for a program that reports none, a plain shell), or, while its shell isn't
 *  listed, unknown. D57: its machine reported unavailable (`machines()`) is disconnected first, whether
 *  Herdr still lists the machine's terminals (seen on Windows) or not (macOS): no older agent status
 *  stays. Loading claims nothing. Herdr reports no error state. */
function cellStatus(ref, shell) {
  const machine = (shell ? shell.machine : ref.machine) ?? null;
  const entry = machines().find((item) => (item.name ?? null) === machine);
  if (entry?.layout === "unavailable") return "disconnected";
  return shell ? shell.status ?? null : "unknown";
}

function statusColor(t, status) {
  return { working: t.working, blocked: t.blocked, done: t.done, idle: t.idle }[status] ?? t.dim;
}

/** D53: a status that asks for the person (Herdr's blocked: input or approval). */
const needsAttention = (status) => status === "blocked";

/** A status as one dot: disconnected is a ring, so it never reads as another status's color. */
function statusDot(t, status) {
  return div().size(8).flex_none().rounded(4)
    .when(status === "disconnected", (el) => el.border_1().border_color(t.dim))
    .when(status !== "disconnected", (el) => el.bg(statusColor(t, status)))
    .when(status === "working", (el) => el.loop("opacity", { from: 0.35, to: 1, period: 1200 }));
}

/** UX-05: the order of the Grid toolbar's status summary; the first one asks for the person. */
const SUMMARY = ["blocked", "working", "done", "idle", "disconnected"];

/** UX-05: the agents the Grid holds, each once (hidden cells and cells behind a zoomed one too), with
 *  Herdr's own status (`cellStatus`, D57 first). Plain shells (no status) and unknown ones are left out;
 *  a disconnected machine's terminal counts while it isn't known to be a plain shell. */
function gridAgents(state = load()) {
  const all = shells();
  const out = [];
  state.cells.forEach((ref, slot) => {
    if (!ref) return;
    const shell = all.find((item) => item.address === ref.address && item.pane === ref.pane);
    const status = cellStatus(ref, shell);
    if (!SUMMARY.includes(status) || (status === "disconnected" && shell && !shell.program?.agent)) return;
    out.push({ slot, ref, shell, status });
  });
  return out;
}

/** UX-05: the person picked a cell from the summary: a cell behind a zoomed one brings the Grid back
 *  first (zoom off), then the bar gives it the keyboard once its block shows. A hidden cell (outside the
 *  rows and columns) gets nothing: false. */
function jumpToCell(item) {
  const state = load();
  if (!visibleSlot(state, item.slot)) return false;
  if (state.zoom !== null && state.zoom !== item.slot) save({ ...state, zoom: null });
  requestFocus(item.ref.address);
  return true;
}

/** UX-10: the external Chat Mod (naruse/herdr-chat) by its published manifests: a focusable `chat` view
 *  that also opens as a dialog (its New chat form), with its companion `chat-file`. A Mod named `chat`
 *  alone (another project's) doesn't count. Its source is never read. */
/** UX-11: a layout added from Herdr's Gallery has no installer to set the Grid's keys (the installer sets
 *  them itself, and its manifest says it is there). The bar adds them once per layout, as the installer
 *  would (`gridKeys`), to that layout's own section of keys.json, never over a key already set there.
 *  A layout the person took them out of again stays without them. keys.json that isn't JSON is left. */
async function setGalleryKeys() {
  const name = shared("layout"), done = shared(KEYS_SET_KEY) ?? [];
  if (typeof name !== "string" || !Array.isArray(done) || done.includes(name)) return;
  const home = appHome();
  // The installer manages this layout when its manifest has the layout's feature (a manifest stays after
  // `uninstall all`, with no features): `toolkit-layout` for the Toolkit's own, else the layout's name.
  const manifest = await readTextFile(`${home}/herdr-grid-toolkit/manifest.json`).catch(() => null);
  if (manifest !== null) {
    let features;
    try { features = JSON.parse(manifest)?.features; } catch { return; }   // the installer's to sort out
    if (features?.[name === TOOLKIT_LAYOUT ? "toolkit-layout" : name]) return;
  }
  const file = `${home}/keys.json`;
  const original = await readTextFile(file).catch(() => null);
  let keys;
  try { keys = original === null ? {} : JSON.parse(original); } catch { return; }
  if (!keys || typeof keys !== "object" || Array.isArray(keys)) return;
  const section = `layout:${name}`, own = keys[section] ?? {};
  const add = Object.entries(gridKeys(keys, section, toggleKey(appWindow()?.platform === "macos"))).filter(([key]) => own[key] === undefined);
  if (add.length) await writeTextFile(file, JSON.stringify({ ...keys, [section]: { ...own, ...Object.fromEntries(add) } }, null, 2) + "\n", original);
  setShared(KEYS_SET_KEY, [...done, name]);
}

async function chatModReady() {
  const manifest = async (mod) => {
    try { return JSON.parse(await readTextFile(`${appHome()}/mods/${mod}/mod.json`) ?? "null"); } catch { return null; }
  };
  const chat = await manifest(CHAT_MOD);
  return Boolean(chat?.focusable === true && chat.overlay?.kind === "dialog" && await manifest("chat-file"));
}

/** UX-10: whether a cell may show its terminal through the Chat Mod's view now. What the view supports
 *  (agents, machines, systems) is the Chat Mod's; the Grid only keeps to what it sees through Herdr:
 *  - an agent (Herdr's program table), its terminal live (`terminals()`), its folder known;
 *  - no Chat Mod pane open anywhere (D73): in a cell the view has no pane of its own, so its Close chat
 *    (offered once the agent's terminal ended, before the bar shows the terminal again) closes the focused
 *    Chat Mod pane of any tab, or that tab when the pane is alone in it; in the agent's tab, that pane's
 *    Hide terminal and Close act there too;
 *  - no other agent of the same kind (Herdr's `app` report, else its program) in the same folder on
 *    the same machine: the Chat Mod falls back to a folder's newest session log when it can't find the
 *    log a process writes, so it could show another agent's conversation (seen with Codex 0.174).
 *  Otherwise the cell shows its terminal; its saved view stays. */
function chatSafe(shell, list) {
  if (shared(CHAT_KEY) !== true || !shell?.program?.agent || !shell.cwd) return false;
  if (terminals().find((item) => item.address === shell.address)?.state !== "live") return false;
  if (panes().some((pane) => pane.mod === CHAT_MOD)) return false;
  const kind = shell.app ?? shell.program.key;
  return !list.some((other) => other.address !== shell.address && other.program?.agent
    && (other.app ?? other.program.key) === kind && (other.machine ?? null) === (shell.machine ?? null) && other.cwd === shell.cwd);
}

/** UX-10: the slots shown through the Chat Mod's view: view "chat" and safe (`chatSafe`), unless `held`. */
function chatCells(state, list, held = () => false) {
  const out = new Set();
  state.cells.forEach((ref, slot) => {
    if (ref?.view !== CHAT_VIEW || held(slot, ref)) return;
    if (chatSafe(list.find((item) => item.address === ref.address && item.pane === ref.pane), list)) out.add(slot);
  });
  return out;
}

/** D74: the live shells the Grid shows as chat views now (on screen, like gridShells). */
function gridChats() {
  const state = load(), tree = layout(), all = shells();
  return state.cells.slice(0, dims(state.preset).count).filter(Boolean)
    .map((ref) => all.find((item) => item.address === ref.address))
    .filter((item) => item && chatBlockShown(tree, item.address));
}

/** UX-10: whether a slot shows the Chat Mod's view in this tree. */
const chatShown = (tree, slot) => findNode(tree, `tg-term-${slot}`)?.content?.mod === CHAT_MOD;

/** UX-10: whether a terminal's chat view is on screen (not hidden, not behind a zoomed cell). */
function chatBlockShown(tree, address) {
  const walk = (node) => {
    if (!node || node.hidden) return false;
    if (node.content?.mod === CHAT_MOD && node.content.props?.terminal === address) return true;
    if (node.type === "stack") return walk(node.children?.find((child) => child.id === node.active));
    return (node.children ?? []).some(walk);
  };
  return walk(tree);
}

function cellName(ref, shell) {
  return ref.label || shell?.spaceName || ref.machine || tx("grid.terminal");
}

function machineChip(t, machine) {
  return h_flex().flex_none().gap(4).items_center().px(5).h(17).rounded(4)
    .bg(machine ? t.accent + "22" : t.raised).text_size(10.5).text_color(machine ? t.accent : t.dim)
    .when(Boolean(machine), (el) => el.child(svg(ICON("server")).size(10)))
    .child(machine ?? tx("grid.picker.thisComputer"));
}

function openPicker(cell) {
  openOverlay({ mod: MOD, kind: "dialog", width: 480, height: 520, props: { role: "picker", cell } });
}

/** Asks for the keyboard to go to a shell's cell. The bar does it once that cell's block is
 *  really on screen: pane.focus on a terminal without a visible block would focus its pane in
 *  its own space instead, behind the grid. */
function requestFocus(address) {
  if (address) setShared(FOCUS_KEY, { address, at: Date.now() });
}

function blockShown(tree, address) {
  const walk = (node) => {
    if (!node || node.hidden) return false;
    if (node.content?.terminal === address) return true;
    if (node.type === "stack") return walk(node.children?.find((child) => child.id === node.active));
    return (node.children ?? []).some(walk);
  };
  return walk(tree);
}

function focusCell(state, slot) {
  const ref = state.cells[slot];
  if (ref) requestFocus(ref.address);
}

function focusedSlot(state) {
  const at = focused()?.terminal;
  if (!at || focused()?.pane) return -1;
  const slot = slotOf(state, at);
  return slot >= 0 && slot < dims(state.preset).count ? slot : -1;
}

/** D34: the live shells the Grid shows now (cells on screen: not hidden, not behind a zoomed cell). */
function gridShells() {
  const state = load(), tree = layout(), all = shells();
  return state.cells.slice(0, dims(state.preset).count).filter(Boolean)
    .map((ref) => all.find((item) => item.address === ref.address))
    .filter((item) => item && blockShown(tree, item.address));
}

/** D35: an empty-cell keyboard request is spent once taken and void once a cell shows a terminal or
 *  the Grid is left: dropped from the shared state, so no later empty cell (a new block after ×) takes it. */
/** D61: a cell menu left open belongs to the Grid: it goes when the Grid does (button, command, a pick,
 *  a layout set from outside), unsaved. The bar only clears the key: setShared redraws every Mod, and
 *  the menu, off the Grid, closes itself by its own id (an id kept from an earlier start never closes
 *  someone else's overlay). */
function closeCellMenu() {
  if (shared(MENU_KEY)) setShared(MENU_KEY, null);
}

function dropEmptyAsk() {
  if (shared(EMPTY_FOCUS_KEY)) setShared(EMPTY_FOCUS_KEY, null);
}

/** D35: the first empty cell on screen (its Mod block), or -1. */
function firstEmptyCell(tree) {
  let first = -1;
  const walk = (node) => {
    if (!node || node.hidden) return;
    if (node.content?.mod === MOD && node.content.props?.role === "empty") {
      const cell = node.content.props.cell ?? 0;
      if (first < 0 || cell < first) first = cell;
    }
    if (node.type === "stack") return walk(node.children?.find((child) => child.id === node.active));
    for (const child of node.children ?? []) walk(child);
  };
  walk(tree);
  return first;
}

/** Herdr's tab bar shows its own Changes button (`workspace.panels`), which opens the same panel. */
function herdrShowsChanges() {
  return (shared("workspace.panels") ?? ["files", "changes"]).includes("changes");
}

function backTarget() {
  return load().back || props()?.back || "main";
}

export default class TerminalGrid extends View {
  init(_props, cx) {
    this.role = props()?.role ?? "picker";
    if (this.role === "picker") {
      this.search = InputState.new({ placeholder: tx("grid.picker.search") });
      this.search.on("change", (_event, cx) => cx.notify());
      if (props()?.overlay && !checking()) this.search.focus();
    }
    if (this.role === "header") this.dragFocus = cx.focus_handle();
    if (this.role === "cell-actions" && !checking()) {
      // D54: the cell's own name, edited in its menu (Enter saves, Esc closes).
      this.nameInput = InputState.new({ placeholder: tx("grid.cell.renameHint"), value: load().cells[props()?.cell]?.label ?? "" });
      this.nameInput.on("submit", () => this.saveLook({ label: this.nameInput.value().trim() }));
    }
    if (this.role === "empty") this.keyboard = cx.focus_handle();
    if (this.role === "profiles" && !checking()) {
      this.profileName = InputState.new({ placeholder: tx("grid.profile.nameHint") });
      this.profileName.on("submit", (_e, cx) => { this.submitProfileName(); cx.notify(); });
    }
    this.applied = null;
    this.tries = 0;
    this.gone = {};
    if (this.role === "git" && !checking()) {
      // herdr-git's Mod, still installed? (D17) Its panels hide themselves without it; the buttons
      // follow, checked when the block starts and once a minute, not on every render.
      const look = (cx) => cx.spawn(async (cx) => {
        const found = await readTextFile(`${appHome()}/mods/git-tools/mod.json`).catch(() => null);
        if ((found !== null) !== this.gitMod) {
          this.gitMod = found !== null;
          // Back from 0 px: room for the buttons first, then fitGit measures them. D38: a block that draws
          // nothing gets none, and one left wide (its first measure came before herdr-git was known) closes.
          const px = findNode(layout(), this.gitBlock())?.size?.px;
          const draws = this.gitMod && this.drawsGit();
          if (draws && !px) run("layout.resize", { id: this.gitBlock(), px: this.gitBlock() === GIT_BUTTONS ? 150 : 60 });
          else if (!draws) this.fitGit(0);
          remeasureRow();   // D75: the row's room with these blocks (or without them) known
          cx.notify();
        }
        // herdr-git's branch widget (D21) shows only while its Mod is there (authored hidden); the Changes
        // block's copy sees to it.
        const widget = this.gitBlock() === GIT_BUTTONS ? findNode(layout(), GIT_WIDGET) : null;
        if (widget && Boolean(widget.hidden) === this.gitMod) run(this.gitMod ? "layout.show" : "layout.hide", { id: GIT_WIDGET });
      });
      this.gitMod = null;   // not known yet: nothing is fitted before the first look
      look(cx);
      cx.timer.every(60_000, look);
      return;
    }
    if (this.role !== "bar" || checking()) return;
    // UX-10: the external Chat Mod, still there and still the one the Grid knows? Checked when the bar starts and
    // once a minute (like herdr-git, D17), never on a render; every copy reads the answer from shared state.
    const lookChat = (cx) => cx.spawn(async () => {
      const ready = await chatModReady();
      if (shared(CHAT_KEY) !== ready) setShared(CHAT_KEY, ready);
    });
    lookChat(cx);
    cx.timer.every(60_000, lookChat);
    cx.spawn(async () => { try { await setGalleryKeys(); } catch { /* changed meanwhile: the next start tries again */ } });
    // The language chosen under the product's earlier name moves to the current key once (the bar is one
    // copy; every other copy reads the earlier key meanwhile, so all show the same language).
    cx.timer.after(1, () => i18n.adopt());
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        try { await this.command(command, cx); } catch (error) { console.log(`terminal-grid: ${command}: ${error}`); }
        cx.notify();
      }
    });
    // The grid's measured size settles 180 ms after the last resize before the font follows it.
    cx.timer.every(180, cx => {
      if (!pendingViewport || Date.now() - pendingViewport.at < 180) return;
      if (pendingViewport.width && pendingViewport.height) viewport = pendingViewport;
      pendingViewport = null;
      cx.notify();
    });
    // Shells that vanish are dropped only after they stay gone for a moment, so a list that
    // is still filling in after a start or a reconnect never empties the grid.
    cx.timer.every(2000, (cx) => { if (Object.keys(this.gone).length) this.queueSync(cx); });
    // Entering the grid: give the keyboard to a cell, so typing can't reach a hidden pane.
    cx.timer.after(250, () => {
      const state = load();
      if (!onGrid() || focusedSlot(state) >= 0) return;
      const { count } = dims(state.preset);
      const first = state.zoom ?? state.cells.findIndex((ref, i) => ref && i < count);
      if (first >= 0) focusCell(state, first);
    });
  }

  /** This copy is going (layout switch, window close): what it holds must not outlive it. */
  async close() {
    if (layoutWrite?.owner === this) layoutWrite = null;
    if (drag?.owner === this) drag = null;
    // D75: a Git block going (herdr-git's integration taken out) gives its room back.
    if (this.role === "git" && !checking()) remeasureRow();
    // D61: a menu closed any way (Esc, a click beside it, Save) takes its id out of the shared key.
    if (this.role === "cell-actions" && props()?.overlay && shared(MENU_KEY) === props().overlay) setShared(MENU_KEY, null);
  }

  // ---- bar: commands -------------------------------------------------------------------

  command(command, cx) {
    if (command === "toggle") return this.switchMode(cx);
    if (command === "enter") return toggleMode(cx, this, true);
    if (command === "leave") return toggleMode(cx, this, false, this.gridShell());
    if (command === "even-cells") return this.evenCells(cx);
    if (command === "clear-cells") { save(clearCells(load())); return; }   // scripting; the popup asks first
    if (command.startsWith("source-") && onGrid()) return this.goToSource(command.slice(7), cx);
    if (command === "sizes") { if (integrated() || onGrid()) this.openSizes(); return; }
    if (command.startsWith("profile-")) return this.showProfile(command.slice(8), cx);
    if (command === "safe-tab-close" || command === "safe-pane-close") {
      if (!onGrid()) {
        run(command === "safe-tab-close" ? "tab.close" : "pane.close");
        return;
      }
      command = "close";
    }
    const direction = /^direction-(left|right|up|down)(-pane)?$/.exec(command);
    if (direction) {
      if (!onGrid()) {
        if (direction[2]) run("pane.go", { direction: direction[1] });
        return;
      }
      command = `go-${direction[1]}`;
    }
    if (!onGrid()) return;
    const state = load();
    const at = focusedSlot(state);
    if (command === "restore-cell") { save(restoreCell(state)); return; }
    const remove = /^remove-empty-([1-9]\d*)$/.exec(command);
    if (remove) { save(removeEmpty(state, Number(remove[1]) - 1)); return; }
    const exchange = /^swap-([1-9]\d*)-([1-9]\d*)$/.exec(command);
    if (exchange && state.zoom === null) {
      const [from, to] = exchange.slice(1).map(n => Number(n) - 1);
      const live = reconcile(state, shells());
      if (live.cells[from] && (!state.cells[to] || live.cells[to])) save(swap(state, from, to));
      return;
    }
    // Scripting: terminal-grid.show-<cell>-<address>, .close-<cell>, .zoom-<cell> (cells from 1).
    const numbered = /^(show|close|zoom)-([1-9]\d*)(?:-(.+))?$/.exec(command);
    if (numbered) {
      const slot = Number(numbered[2]) - 1;
      if (numbered[1] === "show") {
        const shell = shells().find((item) => item.address === numbered[3]);
        if (shell && visibleSlot(state, slot)) { save(assign(state, slot, shell)); requestFocus(shell.address); }
      } else if (numbered[1] === "close") save(closeCell(state, slot));
      else save(toggleZoom(state, slot));
      return;
    }
    if (command.startsWith("go-")) {
      if (state.zoom !== null) return;
      const direction = command.slice(3);
      // Nothing focused yet: start from the first cell still shown (slot 0 may be removed).
      const from = at >= 0 ? at : visibleRows(state).flat()[0];
      const to = at < 0 && state.cells[from] ? from : neighborShell(state, from, direction);
      if (to !== null) focusCell(state, to);
    } else if (command.startsWith("swap-")) {
      if (at < 0 || state.zoom !== null) return;
      const to = neighbor(state, at, command.slice(5));
      if (to !== null) save(swap(state, at, to));
    } else if (command === "zoom") {
      const slot = at >= 0 ? at : state.zoom;
      if (slot !== null && slot >= 0) { save(toggleZoom(state, slot)); focusCell(state, slot); }
    } else if (command === "close") {
      if (at >= 0) save(closeCell(state, at));
    } else if (command === "pick") {
      // D39: with no empty cell, the first cell shown (slot 0 may be removed); never a removed one.
      const empty = state.cells.findIndex((ref, i) => !ref && visibleSlot(state, i));
      const target = at >= 0 ? at : empty >= 0 ? empty : visibleRows(state).flat()[0];
      if (target !== undefined) openPicker(target);
    } else if (command === "fill") {
      save(fill(state, shells()));
    } else if (command === "back") {
      run("layout.switch", { name: backTarget() });
    } else if (command.startsWith("preset-") && parseSize(command.slice(7))) {
      save(setPreset(state, command.slice(7)));
    }
    // "noop" and anything unknown: nothing, on purpose.
  }

  // ---- bar: keep the layout equal to the state ----------------------------------------

  queueSync(cx) {
    if (checking() || this.syncQueued || writing() || !onGrid()) return;
    this.syncQueued = true;
    // Rendering can describe another frame while the IPC command is pending.
    // Start the command from a task with a live Mod context outside render.
    cx.timer.after(1, cx => {
      this.syncQueued = false;
      cx.spawn(cx => this.sync(cx));
    });
  }

  async sync(cx) {
    if (drag && (!appWindow()?.active || !onGrid() || shapeKey(load()) !== drag.shape)) drag = null;
    if (checking() || writing() || !onGrid()) return;
    let state = load();
    const list = shells();
    const lost = missing(state, list, waiting);
    const now = Date.now();
    for (const slot of Object.keys(this.gone)) if (!lost.includes(Number(slot))) delete this.gone[slot];
    for (const slot of lost) this.gone[slot] ??= now;
    const settled = lost.filter((slot) => now - this.gone[slot] >= 3000);
    if (settled.length) {
      const kept = reconcile(state, list, waiting);
      const next = normalize(state);
      for (const slot of settled) { next.cells[slot] = kept.cells[slot]; delete this.gone[slot]; }
      state = save(next);
    }
    const tree = layout();
    const isIntegratedGrid = integrated();
    const displayed = reconcile(state, list);
    const font = gridFont(state, Number(shared(BASE_KEY)) || Number(settings()?.font_size) || 14, viewport);
    // UX-10: a terminal shown as itself in its cell turns into its chat view only when the person asks for it
    // (the header's Show as chat), never because the view became possible again: the Chat Mod's view takes the
    // keyboard as it opens, which would pull the person's typing out of the cell they are in.
    const asked = shared(CHAT_SHOW_KEY);
    const fresh = asked && Date.now() - asked.at < 5000 ? asked.address : null;
    const chat = chatCells(displayed, list, (slot, ref) => ref.address !== fresh && findNode(tree, `tg-term-${slot}`)?.content?.terminal === ref.address);
    if (asked && (!fresh || chat.has(slotOf(displayed, fresh)))) setShared(CHAT_SHOW_KEY, null);
    const want = isIntegratedGrid ? applyIntegratedGrid(tree, displayed, font, chat) : applyGrid(tree, displayed, chat);
    if (!want) return;
    const sig = signature(want);
    if (sig === signature(tree)) {
      this.applied = null; this.tries = 0;
      if (state.zoom === null) {
        const sizes = { ...state.ratios[state.preset], ...gridSizes(tree, state.preset) };
        if (Object.keys(sizes).length && !same(state.ratios[state.preset], sizes)) {
          save({ ...state, ratios: { ...state.ratios, [state.preset]: sizes } });
        }
      }
      const ask = shared(FOCUS_KEY);
      if (ask?.address) {
        setShared(FOCUS_KEY, null);
        if (Date.now() - ask.at < 5000 && blockShown(tree, ask.address)) run("pane.focus", { terminal: ask.address });
      }
      return;
    }
    // Bounded: if the app keeps showing something else, stop asking instead of looping.
    if (this.applied === sig && this.tries >= 3) return;
    this.tries = this.applied === sig ? this.tries + 1 : 1;
    this.applied = sig;
    await writeLayout(want, this);
    cx.notify();
  }

  presets() {
    const t = theme();
    const { rows, cols } = dims(load().preset);
    const target = this.targetSize ?? { rows, cols };
    return v_flex().w_full().h(250).p(7).gap(5).bg(t.popover ?? t.chrome)
      .child(div().px(3).text_size(12).text_color(t.foreground).child(tx("grid.size.label", { rows: target.rows, cols: target.cols })))
      .child(v_flex().id("tg-size-scroll").h(188).flex_none().gap(2).overflow_y_scrollbar()
        .children(Array.from({ length: MAX_AXIS }, (_, r) => h_flex().gap(2).flex_none()
          .children(Array.from({ length: MAX_AXIS }, (_, c) => {
            const row = r + 1, col = c + 1;
            const lit = row <= target.rows && col <= target.cols;
            const select = (_e, cx) => {
              if (this.targetSize?.rows === row && this.targetSize?.cols === col) return;
              this.targetSize = { rows: row, cols: col };
              cx.notify();
            };
            return div().id(`tg-size-${row}x${col}`).size(17).flex_none().rounded(3).cursor_pointer()
              .bg(lit ? t.selected : t.background).border(1).border_color(lit ? t.accent : t.border)
              .accessibility_label(tx("grid.size.cellLabel", { rows: row, cols: col }))
              .on_hover((hovered, cx) => { if (hovered) select(null, cx); })
              .on_mouse_move(select)
              .on_click(() => {
                if (!onGrid() && !integrated()) return closeOverlay(props().overlay);
                save(setPreset(load(), `${row}x${col}`));
                closeOverlay(props().overlay);
                if (!onGrid()) run("terminal-grid.enter");
              });
          })))));
  }

  /** The Grid toolbar's settings popup: Toolkit-wide choices (the language, shared with Machine Login). */
  settingsPopup() {
    const t = theme();
    return v_flex().w_full().h_full().p(7).gap(5).bg(t.popover ?? t.chrome)
      .child(div().px(3).text_size(12).text_color(t.foreground).child(tx("settings.title")))
      .child(languageRow(t));
  }

  openSettings() {
    openOverlay({ mod: MOD, kind: "popup", width: 212, height: 64, props: { role: "settings" } });
  }

  /** UX-06 (bar only): a saved profile shown. The Grid's state takes its arrangement and the layout is
   *  written at once with its sizes (`sync` compares no sizes, so it would keep the ones on screen and
   *  save them over the profile's). Terminals are never started, moved or ended: a cell whose terminal
   *  is gone stays empty (reconcile). The keyboard goes to the first cell shown with a live terminal;
   *  with none, D35 (secureKeyboard) gives it to an empty cell. */
  async showProfile(id, cx) {
    await writeSettled(cx);
    if (!onGrid()) return;
    const profiles = normalizeProfiles(shared(PROFILES_KEY));
    const profile = profiles.list.find((item) => item.id === id);
    if (!profile) return;
    const state = save(applyProfile(load(), profile));
    if (profiles.active !== id) setShared(PROFILES_KEY, { ...profiles, active: id });
    const list = shells();
    const shown = reconcile(state, list);
    // A preset with no sizes saved: even cells, not the ones on screen.
    const sized = { ...shown, ratios: { ...shown.ratios, [shown.preset]: shown.ratios[shown.preset] ?? {} } };
    const font = gridFont(state, Number(shared(BASE_KEY)) || Number(settings()?.font_size) || 14, viewport);
    const chat = chatCells(shown, list);
    const tree = integrated() ? applyIntegratedGrid(layout(), sized, font, chat) : applyGrid(layout(), sized, chat);
    if (tree) await writeLayout(tree, this);
    const first = visibleRows(shown).flat().map((slot) => shown.cells[slot]).find(Boolean);
    if (first) requestFocus(first.address);
    cx.notify();
  }

  openProfiles() {
    openOverlay({ mod: MOD, kind: "popup", width: 260, height: 300, props: { role: "profiles" } });
  }

  /** UX-05: one cell with that status: it gets the keyboard; more (or a hidden one): a list to pick from. */
  openStatus(status, list) {
    if (list.length === 1 && jumpToCell(list[0])) return;
    openOverlay({ mod: MOD, kind: "popup", width: 280, height: Math.min(320, 48 + list.length * 30), props: { role: "status-list", status } });
  }

  /** UX-05: the Grid toolbar's summary, only the statuses some agent has; Needs you in words. */
  statusSummary(t) {
    const agents = gridAgents();
    return SUMMARY.map((status) => [status, agents.filter((item) => item.status === status)]).filter(([, list]) => list.length)
      .map(([status, list]) => {
        const urgent = needsAttention(status);
        const tip = `${tx(`grid.status.${status}`)} ${list.length}`;
        return Button.new(`tg-status-${status}`).h_flex().h(22).px(6).gap(4).items_center().rounded(5).flex_none().cursor_pointer()
          .bg(urgent ? t.blocked + "26" : "#00000000").hover((el) => el.bg(t.hover))
          .text_size(11).text_color(urgent ? t.blocked : t.muted).when(urgent, (el) => el.font_semibold())
          .tooltip(tip).accessibility_label(tip)
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { cx.stop_propagation(); if (onGrid()) this.openStatus(status, list); })
          .child(statusDot(t, status))
          .when(urgent, (el) => el.child(tx("grid.status.needsYou")))
          .child(String(list.length));
      });
  }

  statusList() {
    const t = theme();
    const status = props().status;
    const state = load();
    const list = gridAgents(state).filter((item) => item.status === status);
    return v_flex().w_full().h_full().p(5).gap(2).bg(t.popover ?? t.chrome).text_size(12)
      .child(h_flex().flex_none().px(6).h(24).gap(6).items_center().child(statusDot(t, status))
        .child(div().font_semibold().text_color(t.foreground).child(tx(`grid.status.${status}`))))
      .child(v_flex().id("tg-status-scroll").flex_1().min_h(0).gap(1).overflow_y_scrollbar()
        .when(!list.length, (el) => el.child(div().px(6).text_color(t.dim).child(tx("grid.summary.none"))))
        .children(list.map((item) => {
          const hidden = !visibleSlot(state, item.slot);
          const name = cellName(item.ref, item.shell);
          return Button.new(`tg-status-item-${item.slot}`).h_flex().w_full().h(28).px(6).gap(6).items_center().rounded(5).flex_none()
            .hover((el) => el.bg(t.hover)).disabled(hidden).when(hidden, (el) => el.opacity(0.55))
            .tooltip(hidden ? tx("grid.summary.hidden") : name).accessibility_label(name)
            .on_click(() => { if (!hidden && onGrid()) jumpToCell(item); closeOverlay(props().overlay); })
            .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(name))
            .child(machineChip(t, item.ref.machine))
            .child(div().flex_none().text_size(10.5).text_color(t.dim)
              .child(hidden ? tx("grid.picker.hiddenCell", { cell: item.slot + 1 }) : tx("grid.picker.cell", { cell: item.slot + 1 })));
        })));
  }

  // ---- UX-06: Grid Profiles popup ------------------------------------------------------------

  /** The name typed for a new profile or a rename, saved; back to the list. */
  submitProfileName() {
    const name = this.profileName?.value() ?? "";
    const profiles = normalizeProfiles(shared(PROFILES_KEY));
    if (this.profileMode === "new") {
      const next = addProfile(profiles, name, load());
      if (next.list.length === profiles.list.length) return;   // no name: nothing saved
      setShared(PROFILES_KEY, next);
    } else if (this.profileMode === "rename" && profiles.active) {
      setShared(PROFILES_KEY, renameProfile(profiles, profiles.active, name));
    }
    this.profileMode = null;
  }

  /** A profile picked: shown at once, or first asked about the Grid's unsaved changes. */
  pickProfile(id, unsaved) {
    if (!onGrid()) return closeOverlay(props().overlay);
    if (unsaved) { this.profileMode = "switch"; this.switchTo = id; return; }
    closeOverlay(props().overlay);
    run(`terminal-grid.profile-${id}`);
  }

  profilesPopup() {
    const t = theme();
    const profiles = normalizeProfiles(shared(PROFILES_KEY));
    const active = profiles.list.find((item) => item.id === profiles.active) ?? null;
    const state = load();
    const changed = profileChanged(state, active, shells(), waiting);
    // Unsaved: the active profile changed, or a Grid that no profile holds (switching would replace it).
    const unsaved = active ? changed : hasAssigned(state) && !profiles.list.some((item) => !profileChanged(state, item, shells(), waiting));
    const close = () => closeOverlay(props().overlay);
    const mode = this.profileMode ?? null;
    const button = (id, label, onClick, strong = false, disabled = false) => Button.new(id).h(24).px(8).rounded(4).flex_none()
      .flex().items_center().text_size(11.5).cursor_pointer().disabled(disabled).when(disabled, (el) => el.opacity(0.45))
      .bg(strong ? t.selected : "#00000000").text_color(strong ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover)).accessibility_label(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); if (!disabled) onClick(cx); cx.notify(); })
      .child(label);
    const item = (id, icon, label, onClick, disabled = false) => Button.new(id).h_flex().w_full().h(26).px(7).gap(8).items_center()
      .rounded(5).flex_none().text_size(12).text_color(disabled ? t.dim : t.foreground).disabled(disabled)
      .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)))
      .on_click((_e, cx) => { if (!disabled) onClick(cx); cx.notify(); })
      .child(div().w(14).flex_none().text_color(t.muted).child(icon)).child(div().flex_1().min_w(0).truncate().child(label));
    const root = v_flex().w_full().h_full().p(6).gap(3).bg(t.popover ?? t.chrome).text_size(12).text_color(t.foreground);
    const question = (text, note) => root
      .child(div().px(3).pt(2).text_size(12).child(text))
      .when(Boolean(note), (el) => el.child(div().px(3).text_size(11).text_color(t.dim).child(note)));
    if (mode === "new" || mode === "rename") {
      return root.child(div().px(3).pt(2).text_size(12).font_semibold().child(tx(mode === "new" ? "grid.profile.save" : "grid.profile.rename")))
        .child(h_flex().h(28).px(2).items_center().child(h_flex().flex_1().h(24).px(6).items_center().rounded(5).border(1)
          .border_color(t.input).bg(t.background).when(Boolean(this.profileName), (el) => el.child(Input.new(this.profileName).flex_1().h_full().text_size(12).text_color(t.foreground)))))
        .child(h_flex().gap(5).pt(2).justify_end()
          .child(button("tg-profile-cancel", tx("grid.clear.cancel"), () => { this.profileMode = null; }))
          .child(button("tg-profile-name-save", tx("grid.cell.save"), () => this.submitProfileName(), true)));
    }
    if (mode === "delete" && active) {
      return question(tx("grid.profile.deleteAsk", { name: active.name }), tx("grid.profile.deleteKeeps"))
        .child(h_flex().gap(5).pt(4).justify_end()
          .child(button("tg-profile-cancel", tx("grid.clear.cancel"), () => { this.profileMode = null; }))
          .child(button("tg-profile-delete-confirm", tx("grid.profile.delete"), () => {
            setShared(PROFILES_KEY, deleteProfile(profiles, active.id));
            this.profileMode = null;
          }, true)));
    }
    if (mode === "switch") {
      const to = this.switchTo;
      return question(active ? tx("grid.profile.unsaved", { name: active.name }) : tx("grid.profile.unsavedGrid"), tx("grid.profile.unsavedNote"))
        .child(v_flex().gap(3).pt(4).items_end()
          .when(Boolean(active), (el) => el.child(button("tg-profile-save-switch", tx("grid.profile.saveSwitch"), () => {
            setShared(PROFILES_KEY, updateProfile(profiles, active.id, load()));
            close();
            if (onGrid()) run(`terminal-grid.profile-${to}`);
          }, true)))
          .child(button("tg-profile-switch", tx("grid.profile.switchOnly"), () => { close(); if (onGrid()) run(`terminal-grid.profile-${to}`); }))
          .child(button("tg-profile-cancel", tx("grid.clear.cancel"), () => { this.profileMode = null; })));
    }
    const start = (next, value = "") => () => { this.profileMode = next; this.profileName?.set_value(value); this.profileName?.focus(); };
    return root
      .child(div().px(3).pt(2).pb(2).text_size(11).text_color(t.dim).child(tx("grid.profile.title")))
      .child(v_flex().id("tg-profile-list").flex_1().min_h(0).gap(1).overflow_y_scrollbar()
        .when(!profiles.list.length, (el) => el.child(div().px(7).py(4).text_size(11.5).text_color(t.dim).child(tx("grid.profile.none"))))
        .children(profiles.list.map((profile) => {
          const on = profile.id === profiles.active;
          return Button.new(`tg-profile-${profile.id}`).h_flex().w_full().h(26).px(7).gap(8).items_center().rounded(5).flex_none()
            .cursor_pointer().bg(on ? t.selected : "#00000000").hover((s) => s.bg(on ? t.selected : t.hover))
            .accessibility_label(profile.name)
            .on_click((_e, cx) => { this.pickProfile(profile.id, unsaved); cx.notify(); })
            .child(div().w(14).flex_none().text_color(t.accent).child(on ? "✓" : ""))
            .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(on && changed ? `${profile.name} *` : profile.name));
        })))
      .child(div().h(1).flex_none().bg(t.border))
      .child(item("tg-profile-new", "+", tx("grid.profile.save"), start("new")))
      .child(item("tg-profile-update", "↻", tx("grid.profile.update"), () => {
        setShared(PROFILES_KEY, updateProfile(profiles, active.id, load()));
      }, !active || !changed))
      .child(item("tg-profile-rename", "✎", tx("grid.profile.rename"), start("rename", active?.name ?? ""), !active))
      .child(item("tg-profile-delete", "×", tx("grid.profile.delete"), () => { this.profileMode = "delete"; }, !active));
  }

  /** D24: Clear All Cells, from the Grid toolbar's eraser: asks once more before anything changes.
   *  Clear unassigns every cell (`clearCells`); the Grid's shape stays, terminals keep running. */
  clearConfirm() {
    const t = theme();
    const button = (id, label, onClick, strong = false) => Button.new(id).h(22).px(8).rounded(4).flex_none()
      .flex().items_center().text_size(11.5).cursor_pointer()
      .bg(strong ? t.selected : "#00000000").text_color(strong ? t.foreground : t.muted)
      .hover((s) => s.bg(t.hover)).accessibility_label(label)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(label);
    // Question and note wrap (Korean takes two lines at this width); the buttons keep their own row.
    return v_flex().w_full().h_full().p(9).gap(4).justify_center().bg(t.popover ?? t.chrome)
      .child(div().w_full().text_size(12).text_color(t.foreground).child(tx("grid.clear.ask")))
      .child(div().w_full().text_size(11).text_color(t.dim).child(tx("grid.clear.keeps")))
      .child(h_flex().gap(5).pt(2).items_center().justify_end()
        .child(button("tg-clear-cancel", tx("grid.clear.cancel"), () => closeOverlay(props().overlay)))
        .child(button("tg-clear-confirm", tx("grid.clear.confirm"), () => {
          save(clearCells(load()));
          closeOverlay(props().overlay);
        }, true)));
  }

  openClear() {
    if (!hasAssigned(load())) return;
    openOverlay({ mod: MOD, kind: "popup", width: 250, height: 104, props: { role: "clear-cells" } });
  }

  openSizes() {
    openOverlay({ mod: MOD, kind: "popup", width: 212, height: 226, props: { role: "presets" } });
  }

  /** The Grid button, its shortcut and `terminal-grid.toggle` (D23): in Grid mode back to normal; a Grid
   *  saved before (rows and columns, cells, sizes: Herdr shared state) comes back at once; with none
   *  yet, the rows-and-columns picker opens. Sizes change later from the Grid toolbar's picker. */
  async switchMode(cx) {
    await writeSettled(cx);   // judged on the layout as it will be, not on one a write is still changing
    if (onGrid()) return toggleMode(cx, this, false, this.gridShell());
    if (!integrated() || shared(STATE_KEY) != null) return toggleMode(cx, this, true);
    this.openSizes();
  }

  /** D19: the top row's width (window px) decides what the Toolkit's blocks there show (`topRoom`), so
   *  Herdr's tab bar or the Grid toolbar keeps the window buttons whole. Acts only when that changes:
   *  the mode buttons' block resized (0 px or its width), the Git buttons told through shared state. */
  measureRow(width) {
    if (checking() || width <= 0) return;
    this.rowWidth = width;
    const tree = layout();
    const zoom = Number(settings()?.zoom) || 1;
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const gitBlock = findNode(tree, GIT_BUTTONS);
    // Herdr's tab bar shows Changes itself when it is on: then only the Git button is the Toolkit's.
    const git = gitBlock ? (enabled.includes("changes") ? 1 : 2) : 0;
    const widget = findNode(tree, GIT_WIDGET);
    // D27: herdr-git sizes the widget's block to what it shows itself (its fit(): a few px with no
    // repository). That width is its own: the Toolkit only narrows or hides the block for room, and gives
    // it back. A width the Toolkit didn't set is herdr-git's latest.
    const shownWidget = Boolean(widget && !widget.hidden);
    const widgetNow = widget?.size?.px ?? TOP_SIZES.widget;
    if (shownWidget && widgetNow !== this.widgetSet) this.widgetNatural = widgetNow;
    const room = topRoom(width / zoom, { buttons: Boolean(appWindow()?.buttons), panels: enabled.length, git, widget: shownWidget && (this.widgetNatural ?? widgetNow) });
    const bar = findNode(tree, BAR_ID);
    if (bar && (bar.size?.px ?? TOP_SIZES.bar) !== room.bar) run("layout.resize", { id: BAR_ID, px: room.bar });
    if (room.widget !== undefined && widgetNow !== room.widget) { run("layout.resize", { id: GIT_WIDGET, px: room.widget }); this.widgetSet = room.widget; }
    // Back from 0 px: room first, then each block fits what it shows. With the Git button in a block of its
    // own (D26), the Git buttons' block holds Changes only, which isn't there while Herdr's tab bar has it.
    const logBlock = findNode(tree, GIT_LOG_BUTTON);
    const one = room.git === "labels" ? TOP_SIZES.label : TOP_SIZES.icon;
    const own = logBlock ? (git === 2 ? one + TOP_SIZES.pad : 0) : room.gitPx;
    if (gitBlock && room.git !== "hidden" && own && !gitBlock.size?.px) run("layout.resize", { id: GIT_BUTTONS, px: own });
    if (logBlock && room.git !== "hidden" && !logBlock.size?.px) run("layout.resize", { id: GIT_LOG_BUTTON, px: one + TOP_SIZES.pad });
    if (shared(ROOM_KEY) !== room.git) setShared(ROOM_KEY, room.git);
  }

  measure(size) {
    const zoom = Number(settings()?.zoom) || 1;
    const axis = props().axis;
    const value = Math.round(size[axis] / zoom);
    const measured = pendingViewport ?? viewport;
    if (value <= 1 || measured?.[axis] === value) return;
    pendingViewport = { ...measured, [axis]: value, at: Date.now() };
  }

  async evenCells(cx) {
    await writeSettled(cx);
    if (!onGrid()) return;
    const state = load();
    const tree = layout();
    const sizes = gridSizes(tree, state.preset);
    if (!Object.keys(sizes).length) return;
    const grid = gridNode(tree);
    for (const row of grid.children) {
      if (!row.id.startsWith(`tg-${state.preset}-row-`)) continue;
      row.size = { weight: 1 };
      for (const cell of row.children) cell.size = { weight: 1 };
    }
    save({ ...state, ratios: { ...state.ratios, [state.preset]: {} } });
    await writeLayout(tree, this);
  }

  async goToSource(address, cx) {
    const shell = shells().find(item => item.address === address);
    if (!shell) return;
    if (shell.space) run("space.select", { id: shell.space });
    if (shell.tab) run("tab.select", { id: shell.tab });
    if (integrated()) await toggleMode(cx, this, false);
    else run("layout.switch", { name: backTarget() });
    run("pane.focus", { pane: shell.pane });
  }

  // Adapted from Herdr App v0.1.18 defaults/mods/tabs/main.js (Apache-2.0).
  // This version renders panel controls in the Grid toolbar.
  panelButtons(t) {
    const tree = layout();
    const panel = findNode(tree, "panel"), body = findNode(tree, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const w = appWindow();
    const buttons = [
      ["files", "Files", "mods/files/file.svg"],
      ["changes", "Changes", "mods/changes/changes.svg"],
    ].filter(([id]) => enabled.includes(id)).map(([id, label, path]) => {
      const on = panel && !panel.hidden && body?.active === id;
      return Button.new(`tg-panel-${id}`).h_flex().h(26).px(8).gap(5).flex_none().items_center().rounded(6)
        .text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover(el => el.bg(t.hover))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => {
          if (on) run("layout.hide", { id: "panel" });
          else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
        }).child(svg(path).size(14)).child(label);
    });
    if (w?.buttons) buttons.push(
      iconButton(t, "tg-window-min", "mods/tabs/win-min.svg", tx("grid.window.minimize"), () => run("window.minimize")),
      iconButton(t, "tg-window-max", `mods/tabs/${w.maximized ? "win-restore" : "win-max"}.svg`, tx("grid.window.maximize"), () => run("window.maximize")),
      iconButton(t, "tg-window-close", "mods/tabs/win-close.svg", tx("grid.window.close"), () => run("window.close")),
    );
    return buttons;
  }

  /** D9: a space, tab or agent picked outside the Grid (sidebar, tab bar) leaves the Grid, so what was
   *  picked shows. Herdr gives Mods no click event for those, so the signal is the selected space or
   *  tab changing to a tab's pane. A Grid cell taking focus (no pane: a terminal block) is not one,
   *  nor is anything else in the window: sizes, folds, menus, statuses.
   *  D9-1: picking the agent already shown keeps the space and tab but moves the keyboard from a Grid
   *  cell to that agent's pane, so that leaves too, while the cell's terminal is still there (one that
   *  closed isn't a pick). Re-picking the space already shown moves nothing at all: no signal.
   *  A moment without focus (focused() null) is skipped, never compared (D16).
   *  D23: only a change seen while the Grid shows counts. The bar renders when Herdr redraws it, so the
   *  selection it last saw may be from before the Grid was entered (another space picked meanwhile with
   *  no frame between: a locked screen, a hidden window, a command): the first look in Grid mode only
   *  takes the selection as it is.
   *  D34: the Grid and Herdr's selection agree. A cell taking the keyboard shows its shell's space and
   *  tab (the Spaces sidebar marks it), the keyboard staying in the cell. A pick of something the Grid
   *  shows keeps the Grid and gives that cell the keyboard: the picked terminal's cell, else (the space
   *  or tab changed) a cell of the picked tab, else of the picked space. Only a pick the Grid doesn't
   *  show leaves (D9, D9-1). The bar's own changes are no pick: while one settles (`follow`, at most
   *  FOLLOW_MS) the keyboard landing on a pane is sent back to the cell. */
  followSelection(cx) {
    const now = focused();
    if (!now) return;
    // A D9 leave is being written (the Grid still on screen): frames meanwhile (an agent's status redraws
    // every Mod) must not read the pick as a lost keyboard and pull it back to a cell. Owned by this copy.
    if (this.leaving > Date.now()) return;
    const selection = `${now.space}\n${now.tab}`;
    const before = this.selection, cell = this.cellFocus, seenOnGrid = this.selectionOnGrid;
    // D72: where Herdr's keyboard is, to tell it arriving somewhere from it staying there.
    const at = `${now.pane}\n${now.terminal}\n${now.shown}`;
    const arrived = at !== this.focusAt;
    this.focusAt = at;
    this.selection = selection;
    this.selectionOnGrid = onGrid();
    this.cellFocus = !now.pane && now.terminal ? now.terminal : null;
    if (!onGrid()) {
      this.follow = null; this.emptyAsked = null; this.chatHold = null; dropEmptyAsk(); closeCellMenu();
      if (shared(CHAT_FOCUS_KEY)) setShared(CHAT_FOCUS_KEY, null);
      return;
    }
    if (!now.pane) this.emptyAsked = null;
    if (this.cellFocus) { this.lastCell = this.cellFocus; this.chatHold = null; dropEmptyAsk(); if (shared(CHAT_FOCUS_KEY)) setShared(CHAT_FOCUS_KEY, null); }
    const follow = this.follow;
    if (follow) {
      const settled = !now.pane && now.terminal === follow.terminal && now.space === follow.space && now.tab === follow.tab;
      const elsewhere = !now.pane && now.terminal && now.terminal !== follow.terminal;   // another cell picked meanwhile
      // D60: a space that is neither where this started nor where it goes was picked by the person meanwhile.
      const picked = now.space !== follow.space && now.space !== follow.from;
      if (!settled && !elsewhere && !picked && Date.now() < follow.until) {
        if (now.pane) run("pane.focus", { terminal: follow.terminal });
        return;
      }
      this.follow = null;
      if (settled) return;
    }
    if (this.cellFocus) {
      const shell = shells().find((item) => item.address === now.terminal);
      if (shell && (shell.space !== now.space || shell.tab !== now.tab)) this.showCell(shell, now);
      return;
    }
    if (!now.pane) return;
    if (before === undefined || !seenOnGrid) { this.secureKeyboard(now, true); return; }
    // D24: a cell the Grid itself emptied (Clear, ×) loses its block, and Herdr moves the keyboard to a
    // pane: that is no pick. D9-1 counts only while the cell still shows that terminal on screen (D37: a
    // smaller size or another cell zoomed hides it, and that is no pick either).
    const shown = cell && gridShells().some((shell) => shell.address === cell);
    if (before === selection && !shown) {
      // UX-10: the keyboard's cell turned into its chat view. Herdr puts the keyboard on the cell's hidden pane,
      // and the view takes it into its own message box as it opens (the Chat Mod's): moving it to another cell
      // could take it out of that box. Held while Herdr names that pane and the chat view stays on screen.
      if (cell && chatBlockShown(layout(), cell)) { this.holdChat(now, cell); return; }
      const hold = this.chatHold;
      if (hold?.pane === now.pane && chatBlockShown(layout(), hold.address)) {
        // D72: the keyboard came back to that pane from elsewhere (the chat's Peek → Go to): the header holds it
        // again, once per arrival; a click into the chat's box changes nothing Herdr reports, so it is never taken.
        if (arrived) this.holdChat(now, hold.address);
        return;
      }
      this.chatHold = null;
      this.secureKeyboard(now);
      return;
    }
    const inGrid = gridShells();
    const changed = before !== selection;
    // D74: a pick of what a chat cell shows keeps the Grid as for a terminal cell, in the same order for both kinds:
    // the picked terminal's cell, else (the space or tab changed) a cell of its tab, else of its space; at each step
    // a terminal cell before a chat cell. Each step looks at chat cells too: a chat cell's own agent picked went
    // to a terminal cell of its space first (seen on Windows). Herdr's selection already shows a chat cell's agent;
    // the keyboard, which Herdr put on its pane behind the Grid, goes to that cell's header (no public way into
    // the chat's box): click the box to type.
    const chats = gridChats();
    const steps = [(item) => item.address === now.terminal];
    if (changed) steps.push((item) => item.tab === now.tab, (item) => item.space === now.space);
    for (const step of steps) {
      const target = inGrid.find(step);
      if (target) { this.showCell(target, now); return; }
      const chat = chats.find(step);
      if (chat) { this.holdChat(now, chat.address); return; }
    }
    this.leaving = Date.now() + WRITE_STALE;
    cx.timer.after(1, cx => cx.spawn(async cx => { try { await toggleMode(cx, this, false); } finally { this.leaving = 0; } }));
  }

  /** UX-10/D74: the keyboard Herdr left on a pane behind the Grid stays there (no other cell takes it), and the
   *  chat cell's header is asked to hold it, so typing reaches no hidden terminal. */
  holdChat(now, address) {
    this.chatHold = { pane: now.pane, address };
    setShared(CHAT_FOCUS_KEY, { address, at: Date.now() });
  }

  /** D35: in Grid mode a tab's pane is behind the Grid, so a keyboard left on one (a cell the Grid
   *  emptied, a cell whose terminal ended, a Grid entered with nothing to focus) would type into a
   *  terminal nobody sees. It goes to a cell still showing a terminal, else to the first empty cell
   *  (a Mod element: keys reach no terminal), asked once per pane that took it. Not for picks:
   *  D9/D34 decide those before this. */
  secureKeyboard(now, entering = false) {
    const cells = gridShells();
    // D60: on entering (the button, a layout switched back), the cell of what is selected: its terminal,
    // else its tab, else its space. A keyboard the Grid itself lost (D24, D37) keeps the last cell or the first.
    // D77: chat cells count at each step too, as for picks (D74): entering with a chat cell's agent selected
    // gave the keyboard to another cell's terminal (seen on macOS: an agent beside it); now its header holds it.
    if (entering) {
      const chats = gridChats();
      for (const step of [(item) => item.address === now.terminal, (item) => item.tab === now.tab, (item) => item.space === now.space]) {
        const target = cells.find(step);
        if (target) { dropEmptyAsk(); this.showCell(target, now); return; }
        const chat = chats.find(step);
        if (chat) { this.holdChat(now, chat.address); return; }
      }
    }
    if (cells.length) { dropEmptyAsk(); this.showCell(cells.find((item) => item.address === this.lastCell) ?? cells[0], now); return; }
    if (this.emptyAsked === now.pane) return;
    this.emptyAsked = now.pane;
    setShared(EMPTY_FOCUS_KEY, { at: Date.now() });
  }

  /** D55: normal mode shown with the Grid's font left in the layout (switched without toggleMode): the
   *  normal font back, once (leftGridFont drops the marks; WRITE_STALE keeps a write in flight from
   *  being asked again). Only while no layout write of the Grid's is pending. */
  restoreFont(cx) {
    if (checking() || writing() || this.fontFix > Date.now() || !leftGridFont(layout())) return;
    this.fontFix = Date.now() + WRITE_STALE;
    cx.timer.after(1, (cx) => cx.spawn(async () => {
      const next = writing() ? null : leftGridFont(layout());
      if (next) await writeLayout(next, this);
    }));
  }

  /** D34: shows a cell's shell in Herdr's selection (space, tab) and gives the cell the keyboard. */
  showCell(shell, now) {
    this.follow = { terminal: shell.address, space: shell.space, tab: shell.tab, from: now.space, until: Date.now() + FOLLOW_MS };
    if (shell.space !== now.space) run("space.select", { id: shell.space });
    if (shell.tab !== now.tab) run("tab.select", { id: shell.tab });
    run("pane.focus", { terminal: shell.address });
  }

  /** D34: the shell the Grid has selected (the keyboard's cell, else the last one that had it), shown
   *  when the Grid is left with its button, shortcut or command. */
  gridShell() {
    const now = focused();
    const address = now && !now.pane && now.terminal ? now.terminal : this.lastCell;
    return gridShells().find((item) => item.address === address) ?? null;
  }

  bar(cx) {
    const t = theme();
    if (this.role === "bar") { this.queueSync(cx); this.followSelection(cx); this.restoreFont(cx); }
    if (props()?.integrated) {
      const grid = onGrid();
      return h_flex().size_full().items_center().justify_center().gap(2).bg(t.chrome)
        .border_b(1).border_color(t.border)
        .child(iconButton(t, "tg-normal-mode", "mods/workspace-chrome/terminal.svg",
          tx("grid.mode.normal"), () => { if (onGrid()) run("terminal-grid.leave"); }, !grid, 26))
        .child(iconButton(t, "tg-grid-mode", "grid",
          tx("grid.mode.switch"), () => run("terminal-grid.toggle"), grid, 26));
    }
    const standalone = this.role === "bar";
    const state = load();
    const font = Number(layout()?.font_size) || Number(settings()?.font_size) || 14;
    const adjust = change => {
      const current = load();
      const fonts = { ...current.fonts };
      if (change === 0) delete fonts[current.preset];
      else fonts[current.preset] = Math.max(FONT_MIN, Math.min(FONT_MAX, (fonts[current.preset] ?? font) + change));
      save({ ...current, fonts });
    };
    const control = (id, text, label, action, disabled = false) => Button.new(id).size(24).flex_none()
      .rounded(5).text_color(disabled ? t.dim : t.muted).hover(el => el.bg(t.hover))
      .tooltip(label).accessibility_label(label).disabled(disabled).on_click(action).child(text);
    const w = appWindow();
    const side = findNode(layout(), "sidebar");
    const inset = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen
      ? Math.max(5, 78 / (Number(settings()?.zoom) || 1) - (standalone || side?.hidden ? 0 : side?.size?.px ?? 0)) : 5;
    // D19: the Grid's own tools give way first (they shrink and are cut off), never Files/Changes or
    // the window buttons after them, which stay whole at the right end in any window width.
    return h_flex().id("tg-bar-root").size_full().items_center().gap(3).pl(inset).pr(5).bg(t.chrome)
      .border_b(1).border_color(t.border)
      .child(h_flex().id("tg-bar-tools").flex_1().min_w(0).overflow_hidden().items_center().gap(3)
      .child(Button.new("tg-presets").h_flex().items_center().h(24).px(6).gap(5).rounded(5)
        .text_size(11.5).text_color(t.muted).hover(el => el.bg(t.hover))
        .tooltip(tx("grid.mode.grid")).accessibility_label(tx("grid.size.choose"))
        .child(svg(ICON("grid")).size(14)).child(state.removed.length ? tx("grid.size.cells", { count: visibleRows(state).flat().length }) : state.preset.replace("x", "×"))
        .child(svg("mods/workspace-chrome/chevron-down.svg").size(10))
        .on_click(() => this.openSizes()))
      .child(this.profileButton(t, state))
      .children(this.statusSummary(t))
      .when(!standalone, el => el
        .child(control("tg-font-minus", "−", tx("grid.font.decrease"), () => adjust(-1), font <= FONT_MIN))
        .child(div().text_size(11).text_color(t.muted).child(`${font}px`))
        .child(control("tg-font-plus", "+", tx("grid.font.increase"), () => adjust(1), font >= FONT_MAX))
        .child(control("tg-font-reset", "↺", tx("grid.font.reset"), () => adjust(0), !state.fonts[state.preset])))
      .child(iconButton(t, "tg-fill", "fill", tx("grid.cell.fill"), () => save(fill(load(), shells()))))
      .when(state.removed.length > 0, el => el.child(iconButton(t, "tg-restore-cell", "plus",
        tx("grid.cell.add"), () => save(restoreCell(load())))))
      .child(iconButton(t, "tg-even-cells", "grid", tx("grid.cell.even"), () => run("terminal-grid.even-cells")))
      // D24: next to the other cell tools; nothing to clear, nothing to press.
      .child(iconButton(t, "tg-clear-cells", "eraser", tx(hasAssigned(state) ? "grid.clear.all" : "grid.clear.none"), () => this.openClear())
        .disabled(!hasAssigned(state)).when(!hasAssigned(state), (el) => el.opacity(0.4)))
      .child(iconButton(t, "tg-settings", "settings", tx("settings.title"), () => this.openSettings()))
      )
      .child(h_flex().id("tg-bar-fixed").flex_none().items_center().gap(3)
        .when(!standalone, el => el.children(this.panelButtons(t)))
        .when(standalone, el => el.child(iconButton(t, "tg-back", "back", tx("grid.back"),
          () => run("layout.switch", { name: backTarget() })))));
  }

  /** UX-06: the Grid toolbar's profile menu: the active profile's name (`*`: changed since saved). */
  profileButton(t, state) {
    const profiles = normalizeProfiles(shared(PROFILES_KEY));
    const active = profiles.list.find((item) => item.id === profiles.active);
    const label = active ? `${active.name}${profileChanged(state, active, shells(), waiting) ? " *" : ""}` : tx("grid.profile.title");
    return Button.new("tg-profiles").h_flex().items_center().h(24).px(6).gap(5).rounded(5).flex_shrink_0().max_w(160)
      .text_size(11.5).text_color(active ? t.foreground : t.muted).hover(el => el.bg(t.hover))
      .tooltip(tx("grid.profile.title")).accessibility_label(tx("grid.profile.title"))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); this.openProfiles(); })
      .child(svg(ICON("profiles")).size(14).flex_none()).child(div().min_w(0).truncate().child(label))
      .child(svg("mods/workspace-chrome/chevron-down.svg").size(10).flex_none());
  }

  /** D17/D18: herdr-git's Changes (its Commit panel) and Git (its Log panel) buttons, in the Toolkit's top
   *  row left of the Grid's mode buttons (older layouts: the bottom row), so they are there in both modes.
   *  They run herdr-git's own steps on its own nodes (`panel` with panel-body's `changes`; `git-log`).
   *  They look like the tab bar's Files/Changes buttons. The block is as wide as the buttons it shows
   *  (`fitGit`), none when it shows none, so no gap is left. Changes is left out when Herdr's tab bar
   *  shows its Changes button (workspace.panels), which opens the same panel. */
  gitButtons() {
    const t = theme();
    const tree = layout();
    const panel = findNode(tree, "panel"), body = findNode(tree, "panel-body"), log = findNode(tree, "git-log");
    const herdrChanges = herdrShowsChanges();
    // A narrow window (D19, the row meter's call): icons only (the tooltips keep the names), then none,
    // so Herdr's tab bar beside them keeps room for its tabs and, on Windows, its window buttons.
    const room = shared(ROOM_KEY) ?? "labels";
    const compact = room === "icons";
    const shown = this.gitMod && log && room !== "hidden";
    const button = (id, icon, label, tip, on, action) => Button.new(id).h_flex().h(26).px(compact ? 6 : 8).gap(5).flex_none().items_center()
      .rounded(6).text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
      .hover(el => el.bg(t.hover)).tooltip(tip).accessibility_label(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(action).child(svg(icon).size(14)).when(!compact, el => el.child(label));
    const changesOn = Boolean(panel && !panel.hidden && body?.active === "changes");
    // D26: the Git button's own block draws Git; the Git buttons' block draws Changes, and Git too in a
    // layout that doesn't have that block yet (before its next update).
    const drawLog = this.gitBlock() === GIT_LOG_BUTTON || !findNode(tree, GIT_LOG_BUTTON);
    const drawChanges = this.gitBlock() === GIT_BUTTONS;
    const buttons = h_flex().id("tg-git-buttons-row").flex_none().items_center().gap(3)
      .on_size_change((size) => this.fitGit(size.width));
    return h_flex().id("tg-git-root").size_full().overflow_hidden().items_center().justify_end().px(3).bg(t.chrome)
      .border_b(1).border_color(t.border)
      .child(buttons
      .when(shown && !herdrChanges && drawChanges, el => el.child(button("tg-git-changes", "mods/changes/changes.svg", tx("grid.git.changes"), tx("grid.git.changesTip"), changesOn, () => {
        if (changesOn) run("layout.hide", { id: "panel" });
        else { run("layout.select", { stack: "panel-body", child: "changes" }); run("layout.show", { id: "panel" }); }
      })))
      .when(shown && drawLog, el => el.child(button("tg-git-log", "mods/workspace-chrome/git-branch.svg", tx("grid.git.log"), tx("grid.git.logTip"),
        !log.hidden, () => run("layout.toggle", { id: "git-log" })))));
  }

  /** The Git buttons' block as wide as what it shows (`width`: window px), through Herdr's own
   *  `layout.resize`, only when that differs: 0 px with nothing to show. */
  fitGit(width) {
    if (checking() || this.gitMod === null) return;
    const zoom = Number(settings()?.zoom) || 1;
    const px = width > 0 ? Math.ceil(width / zoom) + 6 : 0;
    const now = findNode(layout(), this.gitBlock())?.size?.px;
    if (now === undefined || Math.abs(now - px) <= 1) return;
    run("layout.resize", { id: this.gitBlock(), px });
  }

  /** D38: whether this Git block draws a button with herdr-git there (room aside): Git, or Changes while
   *  Herdr's tab bar doesn't show its own. */
  drawsGit() {
    return this.gitBlock() === GIT_LOG_BUTTON || !findNode(layout(), GIT_LOG_BUTTON) || !herdrShowsChanges();
  }

  /** D26: which block this Git copy is: the Git button's own (`part: "log"`), else the Git buttons' block. */
  gitBlock() { return props()?.part === "log" ? GIT_LOG_BUTTON : GIT_BUTTONS; }

  // ---- header ---------------------------------------------------------------------------

  cellActions(cell, ref, zoomed) {
    // UX-10: Chat or Terminal by what the cell shows: back to the terminal from its chat view, or the chat view
    // while the cell can show it (also for a cell whose saved view is chat but shows its terminal: a fallback).
    const chat = chatShown(layout(), cell) && findNode(layout(), `tg-term-${cell}`)?.content?.props?.terminal === ref.address;
    const list = shells();
    const offer = chat || chatSafe(list.find((item) => item.address === ref.address && item.pane === ref.pane), list);
    return [
      ["go", "go", tx("grid.cell.go"), () => run(`terminal-grid.source-${ref.address}`)],
      ["swap", "swap", tx("grid.cell.replace"), () => openPicker(cell)],
      ...(offer ? [["view", chat ? "terminal" : "chat", tx(chat ? "grid.cell.showTerminal" : "grid.cell.showChat"), () => {
        const now = load();
        if (now.cells[cell]?.address !== ref.address) return;
        save(setView(now, cell, chat ? null : CHAT_VIEW));
        if (chat) requestFocus(ref.address);   // back to the terminal: the keyboard follows once its block shows
        else setShared(CHAT_SHOW_KEY, { address: ref.address, at: Date.now() });
      }]] : []),
      ["zoom", zoomed ? "unzoom" : "zoom", zoomed ? tx("grid.cell.restore") : tx("grid.cell.maximize"), () => {
        save(toggleZoom(load(), cell));
        requestFocus(ref.address);
      }],
      ["close", "close", tx("grid.cell.unassign"), () => save(closeCell(load(), cell))],
    ];
  }

  /** D54: the cell's name or color saved (only while it still shows the same terminal), menu closed. */
  saveLook(look) {
    const cell = props().cell;
    const state = load();
    if (onGrid() && state.cells[cell]?.address === props().terminal) save(setAppearance(state, cell, look));
    closeOverlay(props().overlay);
  }

  cellMenu() {
    const t = theme();
    const cell = props().cell;
    const state = load();
    const ref = state.cells[cell];
    const actions = ref ? this.cellActions(cell, ref, state.zoom === cell) : [];
    const item = (id, icon, label, action) => Button.new(`tg-menu-${id}`).h_flex().h(27).justify_start()
      .px(7).gap(8).items_center().rounded(5).text_size(12).text_color(t.foreground)
      .hover(el => el.bg(t.hover)).child(icon ? svg(ICON(icon)).size(14) : div().w(14)).child(label).on_click(action);
    const swatch = (color) => Button.new(`tg-color-${color ?? "default"}`).size(20).flex_none().rounded(10)
      .border_2().border_color(ref?.color === color || (!ref?.color && !color) ? t.foreground : "#00000000")
      .bg(color ? CELL_COLOR[color] : t.raised).hover(el => el.opacity(0.85))
      .tooltip(tx(`grid.color.${color ?? "default"}`)).accessibility_label(tx(`grid.color.${color ?? "default"}`))
      .on_click(() => this.saveLook({ color: color ?? null }));
    return v_flex().w_full().p(4).gap(1).bg(t.popover ?? t.chrome)
      .children(actions.map(([id, icon, label, action]) => item(id, icon, label,
        () => { closeOverlay(props().overlay); if (onGrid()) void action(); })))
      .when(Boolean(ref && this.nameInput), (el) => el
        .child(div().h(1).my(3).bg(t.border))
        .child(div().px(7).pt(2).text_size(11).text_color(t.dim).child(tx("grid.cell.rename")))
        .child(h_flex().h(28).px(4).gap(4).items_center()
          .child(h_flex().flex_1().h(24).px(6).items_center().rounded(5).border(1).border_color(t.input).bg(t.background)
            .child(Input.new(this.nameInput).flex_1().h_full().text_size(12).text_color(t.foreground)))
          .child(Button.new("tg-rename-save").h(24).px(8).flex().items_center().rounded(5).bg(t.raised).text_size(11.5)
            .text_color(t.foreground).hover(el => el.bg(t.hover)).child(tx("grid.cell.save"))
            .on_click(() => this.saveLook({ label: this.nameInput.value() }))))   // D58: cleanLabel cuts it
        .child(div().px(7).pt(4).text_size(11).text_color(t.dim).child(tx("grid.cell.color")))
        .child(h_flex().h(28).px(7).gap(6).items_center().children([null, ...CELL_COLORS].map(swatch)))
        .child(item("reset-look", null, tx("grid.cell.resetLook"), () => this.saveLook({ label: null, color: null }))));
  }

  dropTarget(element, cell, kind) {
    return element
      .on_window_mouse_move((e, cx) => {
        if (!drag) { if (this.lit) { this.lit = false; cx.notify(); } return; }
        if (e.pressed_button !== "left" || !onGrid() || !appWindow()?.active) {
          cancelDrag(cx);
          return;
        }
        if (e.bounds) boxes.set(cell, { x: e.bounds.x, y: e.bounds.y, width: e.bounds.width, height: e.bounds.height, kind });
        const { x, y } = drag.start;
        if (!drag.moved && Math.hypot(x - e.position.x, y - e.position.y) >= 6) {
          drag.moved = true;
          drag.focus.focus();
          cx.notify();
        }
        if (!drag.moved) return;
        const hit = cellAt(boxes, e.position, gridBottom);
        const target = hit !== null && hit !== drag.from ? hit : null;
        drag.target = target;
        // Every copy sees the same move: each redraws itself only when its own highlight changes.
        const lit = drag.target === cell;
        if (lit !== this.lit) { this.lit = lit; cx.notify(); }
      })
      .on_window_mouse_up("left", (e, cx) => {
        const pending = drag;
        if (!pending) return;
        const hit = pending.moved ? cellAt(boxes, e.position, gridBottom) : null;
        if (pending.moved && hit === cell && pending.from !== cell && appWindow()?.active && onGrid()) {
          const state = load();
          const live = reconcile(state, shells());
          const valid = shapeKey(state) === pending.shape &&
            visibleSlot(state, cell) && live.cells[pending.from] &&
            (!state.cells[cell] || live.cells[cell]);
          this.lit = false;
          cancelDrag(cx);
          if (valid) save(swap(state, pending.from, cell));
        } else if (pending.from === cell) {
          // Released outside every cell (or on itself): cancel once the target, if any, had its turn.
          cx.timer.after(1, cx => { if (drag === pending) cancelDrag(cx); });
        }
      });
  }

  /** Small "what a drop here does" label: exchange with a shell, or move into an empty cell. */
  dropHint(t, swapping) {
    return h_flex().flex_none().h(18).px(6).gap(4).items_center().rounded(4).bg(t.accent).text_color(t.accent_foreground ?? t.background)
      .text_size(10.5).font_semibold()
      .child(svg(ICON(swapping ? "swap" : "go")).size(11)).child(tx(swapping ? "grid.drag.swap" : "grid.drag.move"));
  }

  /** D54: the cell's menu (its actions, its name and color) at the pointer. */
  openCellMenu(cell, ref) {
    const rows = this.cellActions(cell, ref, false).length;
    setShared(MENU_KEY, openOverlay({ mod: MOD, kind: "popup", width: 236, height: 160 + rows * 27, props: { role: "cell-actions", cell, terminal: ref.address } }));
  }

  header(cx) {
    const t = theme();
    const cell = props()?.cell;
    const state = load();
    const ref = state.cells[cell];
    if (!ref) return div().size_full().bg(t.background);
    // UX-10: the bar's request for this cell's header to hold the keyboard (its terminal became a chat view), once.
    const ask = shared(CHAT_FOCUS_KEY);
    if (ask?.address === ref.address && ask.at !== this.chatAsked) {
      this.chatAsked = ask.at;
      setShared(CHAT_FOCUS_KEY, null);
      if (onGrid()) cx.timer.after(1, () => { if (!this.dragFocus.is_focused()) this.dragFocus.focus(); });
    }
    const shell = shells().find((item) => item.address === ref.address && item.pane === ref.pane);
    const active = focused()?.terminal === ref.address && !focused()?.pane;
    const zoomed = state.zoom === cell;
    // Width tiers (UX-04), what stays as a cell narrows: the name, the status, ⋯ (every action, the name and
    // color). Under 155 px only those; under 300 px also the tab and terminal (cut first), Maximize and
    // Unassign; wider, the program, the machine, the status in words, Go and Replace too.
    const compact = this.compactHeader ?? false;
    const wide = this.wideHeader ?? false;
    const roomForWords = this.wordsHeader ?? false;   // D68
    const status = cellStatus(ref, shell);   // D52
    const attention = needsAttention(status); // D53
    const pic = shell && wide ? programIcon(shell.program, 14, t.dim) : null;
    // D54: the project (the space's name, or the cell's own name) is what the header is for.
    const name = cellName(ref, shell);
    const where = shell ? [shell.spaceName, shell.tabName, shellName(shell), shell.machine].filter(Boolean).join(" · ") : (ref.machine ?? "");
    const tip = ref.label && where ? `${ref.label} — ${where}` : name === where || !where ? name : `${name} — ${where}`;
    // An agent's name adds nothing under its project (its icon and status show it); a shell's title is its folder.
    const sub = shell ? [shell.tabName, !shell.program?.agent && shellName(shell)].filter(Boolean).join(" · ") : "";
    const target = Boolean(drag?.moved && drag.target === cell);
    const source = Boolean(drag?.moved && drag.from === cell);
    // One status element (UX-04: the dot and its words were shown apart): words for one that needs the
    // person (D53) or a lost connection, and for any when wide; under 155 px the dot alone. D68: the words
    // with Maximize, Unassign and ⋯ need 240 px; narrower (seen on Windows at 185 px) they pushed the name
    // out and cut ⋯ off, so there the dot stays and the frame, tint and tooltip say it.
    const known = Boolean(status && status !== "unknown");
    const words = known && !compact && (wide || (roomForWords && (attention || status === "disconnected")));
    const statusEl = known ? h_flex().flex_none().gap(5).items_center()
      .when(words, (el) => el.h(18).px(attention ? 6 : 0).rounded(5).bg(attention ? t.blocked + "26" : "#00000000"))
      .tooltip(tx(`grid.status.${status}`))
      .child(statusDot(t, status))
      .when(words, (el) => el.child(div().text_size(11).when(attention, (x) => x.font_semibold()).text_color(statusColor(t, status))
        .child(tx(`grid.status.${status}`)))) : null;
    const shown = this.cellActions(cell, ref, zoomed).filter(([id]) => wide || (!compact && (id === "zoom" || id === "close")));
    return this.dropTarget(h_flex().id(`tg-head-${cell}`).size_full().min_w(0).pr(compact ? 3 : 5).gap(6).items_center().overflow_hidden()
      .bg(target ? t.accent + "33" : source ? t.raised : active ? t.selected : attention ? t.blocked + "14" : t.chrome)
      // D53: a cell that needs the person is framed in the status color; focus keeps its own accent line.
      .when(attention && !target, (el) => el.border_1().border_color(t.blocked))
      .when(!attention || target, (el) => el.border_b(target ? 2 : 1).border_color(target || active ? t.accent : t.border))
      // D62: the frame took the accent line's place; a focused cell that needs the person keeps it inside.
      .when(attention && active && !target, (el) => el.relative()
        .child(div().absolute().left(0).right(0).bottom(0).h(2).bg(t.accent)))
      .track_focus(this.dragFocus)
      .on_key_down((e, cx) => {
        if (e.key === "escape" && drag?.from === cell) { cancelDrag(cx); cx.stop_propagation(); }
      })
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); if (onGrid()) this.openCellMenu(cell, ref); })
      .on_size_change((size, cx) => {
        const zoom = Number(settings()?.zoom) || 1;
        const narrow = size.width / zoom < 155;
        const roomy = size.width / zoom >= 300;
        const words = size.width / zoom >= 240;
        if (narrow !== this.compactHeader || roomy !== this.wideHeader || words !== this.wordsHeader) {
          this.compactHeader = narrow; this.wideHeader = roomy; this.wordsHeader = words; cx.notify();
        }
      })
      .child(div().w(3).h_full().flex_none().bg(ref.color ? CELL_COLOR[ref.color] : "#00000000"))
      .when(Boolean(pic), el => el.child(pic))
      .child(h_flex().id(`tg-head-title-${cell}`).flex_1().min_w(0).gap(7).items_center().overflow_hidden().tooltip(tip)
        .child(div().flex_shrink_0().max_w_full().min_w(0).truncate().text_size(14).font_semibold().text_color(t.foreground).child(name))
        .when(wide && Boolean(shell?.machine), (el) => el.child(machineChip(t, shell.machine)))
        .when(!compact && Boolean(sub), (el) => el.child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(sub)))
        .when(!zoomed, el => el.when(drag?.moved && drag.from === cell, el => el.cursor_grabbing())
          .when(!drag?.moved, el => el.cursor_grab())
          .on_mouse_down("left", (e) => {
            const current = load();
            if (!onGrid() || current.zoom !== null || !same(current.cells[cell], ref)) return;
            boxes.clear();
            drag = { from: cell, ref, start: e.position, focus: this.dragFocus, owner: this, shape: shapeKey(current), moved: false, target: null };
          }))
        .on_click(() => { if (!drag?.moved) requestFocus(ref.address); }))
      .when(Boolean(statusEl), el => el.child(statusEl))
      .when(target, el => el.child(this.dropHint(t, true)))
      .children(shown.map(([id, icon, label, action]) => iconButton(t, `tg-${id}-${cell}`, icon, label, action, id === "zoom" && zoomed)))
      .child(Button.new(`tg-cell-actions-${cell}`).size(21).flex_none().rounded(5)
        .text_color(t.muted).hover(x => x.bg(t.hover)).child("⋯")
        .tooltip(tx("grid.cell.actions")).accessibility_label(tx("grid.cell.actions"))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_event, cx) => {
          cx.stop_propagation();
          if (onGrid()) this.openCellMenu(cell, ref);
        })), cell, "head");
  }

  // ---- empty cell -------------------------------------------------------------------------

  empty(cx) {
    const t = theme();
    const cell = props()?.cell ?? 0;
    const state = load();
    // D35: the bar asked for a safe keyboard holder (no cell shows a terminal): the first empty cell takes
    // it and spends it. A request no longer valid (a cell shows a terminal, the Grid left) is dropped untaken.
    const ask = shared(EMPTY_FOCUS_KEY);
    if (ask?.at && ask.at !== this.asked && firstEmptyCell(layout()) === cell) {
      this.asked = ask.at;
      const valid = onGrid() && !gridShells().length;
      dropEmptyAsk();
      if (valid) cx.timer.after(1, () => { if (this.keyboard && !this.keyboard.is_focused()) this.keyboard.focus(); });
    }
    const last = visibleRows(state).flat().length <= 1;
    const target = Boolean(drag?.moved && drag.target === cell);
    return this.dropTarget(v_flex().id(`tg-empty-root-${cell}`).size_full().when(Boolean(this.keyboard), el => el.track_focus(this.keyboard))
      .bg(target ? t.accent + "22" : t.background).border_1().border_color(target ? t.accent : "#00000000")
      .child(h_flex().h(26).flex_none().justify_end()
        .child(Button.new(`tg-remove-${cell}`).size(24).disabled(last).text_color(last ? t.dim : t.muted)
          .tooltip(tx("grid.cell.remove")).accessibility_label(tx("grid.cell.remove")).child(svg(ICON("close")).size(14))
          .on_click((_e, cx) => {
            cancelDrag(cx);
            const current = load();
            if (onGrid()) save(removeEmpty(current, cell));
          })))
      .child(h_flex().flex_1().min_h(0).items_center().justify_center()
        .when(target, el => el.child(this.dropHint(t, false)))
        .when(!target, el => el.child(iconButton(t, `tg-add-${cell}`, "plus", tx("grid.cell.select", { cell: cell + 1 }), () => openPicker(cell), false, 28)))), cell, "empty");
  }

  // ---- picker -----------------------------------------------------------------------------

  picker() {
    const t = theme();
    const close = () => closeOverlay(props().overlay);
    const state = load();
    const { count } = dims(state.preset);
    const asked = props()?.cell;
    const firstEmpty = state.cells.findIndex((ref, i) => !ref && visibleSlot(state, i));
    const cell = Number.isInteger(asked) ? asked : firstEmpty >= 0 ? firstEmpty : visibleRows(state).flat()[0];
    const query = this.search.value().trim().toLowerCase().split(/\s+/).filter(Boolean);
    const local = tx("grid.picker.thisComputer");
    const matched = shells().filter(shell => {
      const label = [shell.machine ?? local, shell.spaceName, shell.tabName, shellName(shell), shell.program?.name].join(" ").toLowerCase();
      return query.every(term => label.includes(term));
    });
    // UX-02: on the Grid = in any slot of its state (hidden and zoomed-away cells too), by terminal
    // address (each machine's terminals have their own). The filter lives in this popup copy only.
    const assigned = (shell) => slotOf(state, shell.address) >= 0;
    const counts = { all: matched.length, unassigned: matched.filter((shell) => !assigned(shell)).length, assigned: matched.filter(assigned).length };
    this.filter ??= "all";
    const list = matched.filter((shell) => this.filter === "all" || (this.filter === "assigned") === assigned(shell));
    // Machine (Herdr's space.machine, null = this computer) → space → terminal, in Herdr's order;
    // this computer first, then remote machines by name. Same-named spaces stay under their own machine.
    const groups = [];
    for (const shell of list) {
      let group = groups.find((item) => item.machine === shell.machine);
      if (!group) groups.push(group = { machine: shell.machine, spaces: [], count: 0 });
      let space = group.spaces.find((item) => item.space === shell.space);
      if (!space) group.spaces.push(space = { space: shell.space, name: shell.spaceName, rows: [] });
      space.rows.push(shell);
      group.count++;
    }
    groups.sort((a, b) => (a.machine !== null) - (b.machine !== null) || String(a.machine ?? "").localeCompare(String(b.machine ?? "")));
    // Folding lives in this popup copy only; a search shows every match unfolded and leaves the folds as they were.
    this.collapsed ??= new Set();
    const folded = (group) => query.length === 0 && this.collapsed.has(group.machine);
    const choose = (shell) => {
      if (!onGrid() || !visibleSlot(load(), cell)) return close();
      save(assign(load(), cell, shell));
      requestFocus(shell.address);
      close();
    };
    // UX-03: the program first (with its tab), what it works on (its title) on a second line only when it has one.
    const row = (shell) => {
      const at = slotOf(state, shell.address);
      const here = at === cell;
      const placed = at >= 0 && at < count;
      const pic = programIcon(shell.program, 15, t.muted);
      const program = shell.program?.name ?? "shell";
      const detail = shell.title && shell.title !== program ? shell.title : "";
      const badge = at < 0 ? null : here ? tx("grid.picker.thisCell") : placed ? tx("grid.picker.cell", { cell: at + 1 }) : tx("grid.picker.hiddenCell", { cell: at + 1 });
      return h_flex().id(`tg-pick-${shell.address}`).w_full().flex_none().gap(8).pl(40).pr(10).h(detail ? 42 : 32).items_center().rounded(6)
        .cursor_pointer().bg(here ? t.selected : "#00000000").hover((s) => s.bg(here ? t.selected : t.hover))
        .accessibility_label(`${shell.spaceName} ${shellName(shell)}`)
        .when(at >= 0 && !here, (el) => el.tooltip(tx("grid.picker.moves")))
        .on_click(() => choose(shell))
        .child(div().w(16).flex_none().flex().items_center().justify_center().child(pic ?? div().size(6).rounded(3).bg(t.dim)))
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(h_flex().min_w(0).gap(6).items_center()
            .child(div().flex_shrink_0().max_w(170).truncate().text_color(t.foreground).child(program))
            .when(Boolean(shell.tabName), (el) => el.child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(shell.tabName))))
          .when(Boolean(detail), (el) => el.child(div().min_w(0).truncate().text_size(11).text_color(t.muted).child(detail))))
        .when(Boolean(statusMark(t, shell.status)), (el) => el.child(statusMark(t, shell.status)))
        .when(Boolean(badge), (el) => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5)
          .bg(here ? t.accent : t.raised).text_size(10.5).font_semibold()
          .text_color(here ? t.accent_foreground : t.muted).child(badge)));
    };
    const chip = (key) => Button.new(`tg-pick-filter-${key}`).h_flex().h(24).px(8).gap(5).items_center().rounded(5).flex_none().cursor_pointer()
      .bg(this.filter === key ? t.selected : "#00000000").text_color(this.filter === key ? t.foreground : t.muted)
      .hover((s) => s.bg(this.filter === key ? t.selected : t.hover)).text_size(11.5)
      .accessibility_label(tx(`grid.picker.filter.${key}`))
      .on_click((_e, cx) => { this.filter = key; this.search.focus(); cx.notify(); })   // typing goes on into the search
      .child(tx(`grid.picker.filter.${key}`)).child(div().text_size(10.5).text_color(t.dim).child(String(counts[key])));
    const shownCount = list.length, shownFree = list.filter((shell) => !assigned(shell)).length;
    return v_flex().id("tg-picker").size_full().bg(t.popover ?? t.chrome).text_size(12).text_color(t.foreground)
      .child(h_flex().flex_none().px(14).h(44).items_center().justify_between().border_b(1).border_color(t.border)
        .child(div().font_semibold().text_size(13.5).child(tx("grid.cell.select", { cell: cell + 1 })))
        .child(h_flex().gap(4).items_center()
          .when(Boolean(state.cells[cell]), (el) => el.child(div().id("tg-pick-clear").px(8).h(24).flex().items_center().rounded(5)
            .cursor_pointer().text_size(11.5).text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
            .on_click(() => { if (onGrid()) save(closeCell(load(), cell)); close(); }).child(tx("grid.picker.clear"))))
          .child(iconButton(t, "tg-pick-close", "close", tx("common.close"), close))))
      .child(h_flex().h(32).flex_none().mx(10).mt(8).px(8).gap(7).items_center()
        .rounded(6).border(1).border_color(t.input).bg(t.background)
        .child(svg("mods/workspace-chrome/search.svg").size(14).text_color(t.dim))
        .child(Input.new(this.search).flex_1().h_full().text_size(12).text_color(t.foreground)))
      .child(h_flex().flex_none().mx(10).mt(6).gap(3).items_center().children(["all", "unassigned", "assigned"].map(chip)))
      .child(v_flex().id("tg-pick-list").flex_1().min_h(0).p(8).gap(2).overflow_y_scrollbar()
        .when(!onGrid(), (el) => el.child(div().p(10).text_color(t.working).child(tx("grid.picker.notGrid"))))
        .when(groups.length === 0, (el) => el.child(div().p(10).text_color(t.dim).child(tx("grid.picker.empty"))))
        .children(groups.flatMap((group) => [
          // While searching every matching group shows unfolded: the header doesn't fold, so it doesn't look clickable.
          Button.new(`tg-pick-machine-${group.machine ?? ""}`).w_full().flex_none().gap(7).px(8).h(30).mt(4).flex().items_center().rounded(6)
            .bg(t.raised).disabled(query.length > 0).when(query.length === 0, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)))
            .accessibility_label(group.machine ?? local)
            .on_click((_e, cx) => {
              if (query.length) return;
              if (this.collapsed.has(group.machine)) this.collapsed.delete(group.machine); else this.collapsed.add(group.machine);
              cx.notify();
            })
            .child(svg(`mods/workspace-chrome/chevron-${folded(group) ? "right" : "down"}.svg`).size(12).flex_none().text_color(t.dim)
              .when(query.length > 0, (el) => el.opacity(0.35)))
            .child(svg(group.machine === null ? "mods/workspace-chrome/monitor.svg" : ICON("server")).size(13).flex_none().text_color(group.machine === null ? t.muted : t.accent))
            .child(div().flex_1().min_w(0).truncate().font_semibold().text_color(t.foreground).child(group.machine ?? local))
            .child(div().flex_none().text_size(11).text_color(t.dim).child(String(group.count))),
          ...(folded(group) ? [] : group.spaces.flatMap((space) => [
            h_flex().id(`tg-pick-space-${group.machine ?? ""}-${space.space}`).w_full().gap(6).pl(26).pr(10).pt(6).pb(2).items_center()
              .child(svg("mods/workspace-chrome/folder.svg").size(12).flex_none().text_color(t.dim))
              .child(div().flex_1().min_w(0).truncate().text_size(12).font_bold().text_color(t.muted).child(space.name)),
            ...space.rows.map(row),
          ])),
        ])))
      // UX-03: a footer of its own, outside the scrolled list: what is listed now (search and filter applied).
      .child(h_flex().flex_none().h(30).px(14).items_center().justify_between().border_t(1).border_color(t.border)
        .text_size(11).text_color(t.dim)
        .child(tx("grid.picker.footer", { count: shownCount, free: shownFree }))
        .child(tx("grid.picker.escClose")));
  }

  render(cx) {
    if (this.role === "git") return this.gitButtons();
    if (this.role === "bar" || this.role === "controls") return this.bar(cx);
    if (this.role === "measure" && props()?.axis === "row") {
      // D75: a Git copy asked for a new measure (blocks came or went); the width is this copy's last one.
      const ask = shared(REMEASURE_KEY);
      if (ask && ask !== this.remeasured) {
        this.remeasured = ask;
        if (this.rowWidth) cx.timer.after(1, () => this.measureRow(this.rowWidth));
      }
      return div().id(ROW_METER).size_full().on_size_change((size) => this.measureRow(size.width));
    }
    if (this.role === "measure") return div().id("tg-grid-meter").size_full().on_size_change((size) => this.measure(size))
      // The width meter sits right under the grid content: its top is the grid's lower edge.
      .when(props().axis === "width", el => el.on_window_mouse_move(e => { if (drag && e.bounds) gridBottom = e.bounds.y; }));
    if (this.role === "presets") return this.presets();
    if (this.role === "settings") return this.settingsPopup();
    if (this.role === "profiles") return this.profilesPopup();
    if (this.role === "status-list") return this.statusList();
    if (this.role === "clear-cells") return this.clearConfirm();
    if (this.role === "cell-actions") {
      if (!onGrid() && !this.closing) {   // D61
        this.closing = true;
        cx.timer.after(1, () => closeOverlay(props().overlay));
      }
      return this.cellMenu();
    }
    if (this.role === "header") return this.header(cx);
    if (this.role === "empty") return this.empty(cx);
    return this.picker();
  }
}
