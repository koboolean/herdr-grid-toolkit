import { MOD, GRID_ID, GRID_CONTENT_ID, BAR_ID, findNode, gridChildren, applyGrid, ROOT_ID, clone } from "./core.js";

/** Errors the installer shows: English text plus a code it translates (installer.error.<code>). */
function integrationError(code, message, params = {}) {
  return Object.assign(new Error(message), { code, params });
}

export const GIT_LAYOUT = "git-tools";
/** The Toolkit's own layout, built from Herdr's current `main` (no herdr-git needed). */
export const TOOLKIT_LAYOUT = "grid-toolkit";
/** The Toolkit layout's id under the product's earlier name (Herdr Koboolean Toolkit): only to move it. */
export const EARLIER_TOOLKIT_LAYOUT = "koboolean-toolkit";
export const STACK_ID = "tg-git-terminal-mode";
/** The Toolkit's bottom row in a sheet layout (Herdr 0.1.20 `main` has no status row). */
export const STATUS_ROW_ID = "toolkit-status";
const TAB_STACK = "tg-tab-mode";
/** The Toolkit layout's top row (D18): Herdr's tab bar and the Toolkit's buttons. */
export const TOP_ROW_ID = "toolkit-top";
/** Where the Toolkit's buttons go in that row: right of the tab bar where the system draws the window
 *  buttons (macOS, as in git-tools), else left of it, because Herdr's tab bar draws minimize/maximize/
 *  close at its own right end and takes no buttons after them (Herdr 0.1.20). The only OS difference
 *  in the layout; the installer picks it once, for the computer it runs on. */
export const buttonSide = (platform) => platform === "darwin" ? "right" : "left";
/** A 0 px tall block under the top row, as wide as it: tells the Grid Mod the row's width (D19). */
export const ROW_METER = "tg-top-meter";
/** Widths in the top row (px): the mode buttons' block, a Git button with and without its label, and
 *  herdr-git's branch widget (D21) full and narrowed (it cuts the branch name short itself). */
export const TOP_SIZES = { bar: 60, label: 78, icon: 32, pad: 6, widget: 240, widgetSmall: 140 };

/** D19: what the Toolkit's top-row blocks may show in a row `row` px wide, so that Herdr's tab bar (or
 *  the Grid toolbar in its place) keeps `+`, Files/Changes (`panels` shown) and, when the system draws
 *  none (`buttons`), the window's minimize/maximize/close whole: the Toolkit gives way first, Git labels,
 *  then the Git buttons, then the mode buttons. `git`: how many Git buttons there are. `widget`: the width
 *  herdr-git's branch widget asks for (true: TOP_SIZES.widget; D27: a few px with no repository). */
export function topRoom(row, { buttons = true, panels = 0, git = 0, widget = false } = {}) {
  const keep = (buttons ? 135 : 45) + panels * 80;
  const avail = row - keep;
  const bar = avail >= TOP_SIZES.bar ? TOP_SIZES.bar : 0;
  const left = avail - bar;
  const labels = git * TOP_SIZES.label + TOP_SIZES.pad, icons = git * TOP_SIZES.icon + TOP_SIZES.pad;
  // D21, what gives way as the row narrows: Git labels, the branch widget's width, the branch widget,
  // the Git buttons (then the mode buttons, above). Each step leaves 160 px for the tabs.
  const full = widget === true ? TOP_SIZES.widget : Number(widget) || 0;
  const small = Math.min(TOP_SIZES.widgetSmall, full);
  const steps = !git ? [["hidden", 0]] : full
    ? [["labels", full], ["icons", full], ["icons", small], ["icons", 0]]
    : [["labels", 0], ["icons", 0]];
  const fits = ([face, px]) => face === "hidden" || (face === "icons" && !px ? left >= icons : left - (face === "labels" ? labels : icons) - px >= 160);
  const [shown, widgetPx] = steps.find(fits) ?? ["hidden", 0];
  return { bar, git: shown, gitPx: shown === "labels" ? labels : shown === "icons" ? icons : 0, ...(full ? { widget: widgetPx } : {}) };
}

/** The row meter under the Toolkit's top row; false when there is no top row or it has one. Changes `tree`. */
export function addRowMeter(tree) {
  const work = [...nodes(tree)].find(({ node }) => node.children?.some((child) => child.id === TOP_ROW_ID))?.node;
  if (!work || work.type !== "column" || findNode(tree, ROW_METER)) return false;
  work.children.splice(work.children.findIndex((child) => child.id === TOP_ROW_ID) + 1, 0,
    { id: ROW_METER, type: "block", size: { px: 0 }, resizable: false, content: { mod: MOD, props: { role: "measure", axis: "row" } } });
  return true;
}
const TOOLBAR = "tg-grid-toolbar";
const METER = "tg-grid-height";
/** UX-09: the row the Toolkit puts a layout's own heading in (Herdr's Chat example: `thread-title` above
 *  the tab's terminals), with the mode buttons beside it. Such a layout has no tab bar. */
export const HEAD_ROW = "toolkit-head";
/** UX-09-A: that row's height in Grid mode, the Grid Toolkit top row's (`toolkit-top`). */
export const HEAD_GRID_PX = 42;

/** UX-09-A: in Grid mode the heading's row is as tall as the Grid toolbar is elsewhere; the height the
 *  layout gave it (Chat: 65 px) is kept in the toolbar's props (`normalHead`) and put back with normal
 *  mode, like the font (`normalFont`), also when the stack was switched without the Grid's own leave
 *  (`leftGridFont`) and when the Grid is taken out. Only that row of that layout's file changes. */
function configureHead(tree, active) {
  const row = findNode(tree, HEAD_ROW);
  const props = findNode(row, TOOLBAR)?.content?.props;
  if (!row || !props) return;
  if (active) {
    if (!Object.hasOwn(props, "normalHead")) props.normalHead = row.size ?? null;
    row.size = { px: HEAD_GRID_PX };
  } else if (Object.hasOwn(props, "normalHead")) {
    if (props.normalHead) row.size = props.normalHead; else delete row.size;
    delete props.normalHead;
  }
}

/** The heading of a layout with no tab bar: the Mod block of a fixed height right above the one
 *  active-tab block, in the same column (Chat's `thread-title` over `terminals`), also once the Grid is
 *  in (then inside `toolkit-head`). Null when the layout has none. */
export function threadHead(tree) {
  const row = findNode(tree, HEAD_ROW);
  if (row) return row.children?.find((child) => child.id === TAB_STACK)?.children?.find((child) => child.id !== TOOLBAR) ?? null;
  const slot = only(tree, (node) => node.type === "block" && node.content?.tab === "active");
  if (slot?.parent?.type !== "column") return null;
  const head = slot.parent.children[slot.parent.children.indexOf(slot.node) - 1];
  return head?.type === "block" && head.id && head.size?.px > 0 && head.content?.mod ? head : null;
}

/** The Grid Toolkit layout before the Grid, Machine Login and herdr-git go in (D18):
 *  one design on every OS, the one macOS git-tools shows, made of Herdr's shipped Mods (workspace-chrome,
 *  spaces, agents, tabs, pane, files, changes, workspace-status) as Herdr 0.1.18's `main` placed them.
 *  Only the window's own controls differ by OS, and those Mods draw them (traffic lights on macOS, the
 *  tab bar's minimize/maximize/close elsewhere). The top row holds the tab bar; the Toolkit's buttons
 *  go beside it (`buttonSide`). Nothing here comes from herdr-git. */
export function toolkitBase() {
  return {
    id: "root", type: "row", title: "Grid Toolkit",
    titlebar: "none", traffic_lights: [12, 16], background: "canvas", terminal_padding: [14, 12],
    divider: { width: 1, color: "border" },
    children: [
      { id: "sidebar", type: "column", size: { px: 268 }, min: 44, max: 480, background: "chrome", resizable: false, children: [
        { id: "brand", type: "block", size: { px: 46 }, window_drag: true, content: { mod: "workspace-chrome" } },
        { id: "sidebar-lists", type: "column", children: [
          { id: "spaces", type: "block", size: { weight: 1 }, content: { mod: "spaces" } },
          { id: "agents", type: "block", size: { weight: 1 }, content: { mod: "agents" } },
        ] },
        { id: "sidebar-footer", type: "block", size: { px: 69 }, content: { mod: "workspace-chrome", props: { footer: true } } },
      ] },
      { id: "work", type: "column", resizable: false, children: [
        { id: TOP_ROW_ID, type: "row", size: { px: 42 }, resizable: false, children: [
          { id: "tabs", type: "block", window_drag: true, content: { mod: "tabs" } },
        ] },
        { id: "work-body", type: "row", padding: 8, gap: 8, children: [
          { id: "main", type: "block", content: { tab: "active", pane: {
            gap: 8, radius: 10, background: "background", lone: true,
            border: { width: 1, color: "border" }, focus: { width: 1, color: "accent" },
            header: { content: { mod: "pane" }, height: 30, position: "top", reveal: "always" },
          } } },
          { id: "panel", type: "column", hidden: true, size: { px: 368 }, min: 280, max: 900, children: [
            { id: "panel-body", type: "stack", active: "files", children: [
              { id: "files", type: "block", content: { mod: "files" } },
              { id: "changes", type: "block", content: { mod: "changes" } },
            ] },
          ] },
        ] },
        { id: "status-row", type: "row", size: { px: 28 }, resizable: false, children: [
          { id: "status", type: "block", size: { weight: 1 }, content: { mod: "workspace-status" } },
        ] },
      ] },
    ],
  };
}

/** True for a Toolkit layout of the D18 design (its top row is there). */
export const toolkitDesign = (tree) => findNode(tree, TOP_ROW_ID)?.type === "row";

/** The tab bar block and the node holding it: herdr-git's `git-tabs` row (Herdr 0.1.18 `main`), or the
 *  one `sheet-tabs` block (Herdr 0.1.20 `main`). Null when there is neither. */
function tabBar(tree) {
  const legacy = legacyTabs(tree);
  if (legacy) return { holder: legacy, isTabs: (node) => node.id === "tabs" };
  const hit = only(tree, (node) => node.id === TAB_STACK) ?? only(tree, (node) => node.content?.mod === "sheet-tabs");
  return hit?.parent ? { holder: hit.parent, isTabs: (node) => node.content?.mod === "sheet-tabs" } : null;
}

/** Sheet layouts integrated before the Grid toolbar moved to the top row carried it inline, heading
 *  the Grid: take it out (the Grid becomes a row again) and hand back its props. */
function takeInlineToolbar(tree) {
  const grid = findNode(tree, GRID_ID);
  const toolbar = grid?.children?.find(child => child.id === TOOLBAR);
  const body = grid?.children?.find(child => child.id === "tg-grid-body");
  if (!toolbar || !body) return null;
  grid.type = "row";
  grid.children = body.children;
  return toolbar.content?.props ?? {};
}

/** In Grid mode the tab bar gives its place to the Grid toolbar (stack `tg-tab-mode`), in both layout
 *  shapes: normal tabs and the Grid toolbar never show together. The toolbar draws the window buttons
 *  where the system doesn't (`window().buttons`) and drags the window like the tab bar. */
function configureToolbar(tree, active) {
  const inline = takeInlineToolbar(tree);
  const bar = tabBar(tree);
  if (!bar) return;
  let stack = bar.holder.children.find(child => child.id === TAB_STACK);
  if (!stack) {
    const index = bar.holder.children.findIndex(bar.isTabs);
    if (index < 0) return;
    const original = bar.holder.children[index];
    const { inline: _inline, ...kept } = inline ?? {};
    stack = { id: TAB_STACK, type: "stack",
      ...(original.size && { size: original.size }), children: [
        original,
        { id: TOOLBAR, type: "block", window_drag: true, content: { mod: MOD, props: { ...kept, role: "controls" } } },
      ] };
    bar.holder.children[index] = stack;
  }
  // Only the blocks inside drag the window. A window_drag stack around window_drag blocks made a
  // title-bar double-click maximize twice (once per node), so the window snapped back.
  delete stack.window_drag;
  stack.active = active ? TOOLBAR : stack.children.find(child => child.id !== TOOLBAR)?.id;
  configureHead(tree, active);
}

/** Migrate layouts written before the fix above: no window_drag on the tab stack. */
export function unnestWindowDrag(tree) {
  const stack = findNode(tree, TAB_STACK);
  if (stack?.type !== "stack" || !Object.hasOwn(stack, "window_drag")) return false;
  delete stack.window_drag;
  return true;
}

function configureGrid(tree) {
  const grid = findNode(tree, GRID_ID);
  if (!grid || findNode(grid, GRID_CONTENT_ID)) return;
  delete grid.font_size;
  const measured = [
    { id: "tg-grid-measured", type: "column", resizable: false, children: [
      { id: GRID_CONTENT_ID, type: "column", gap: 0, divider: { width: 1, color: "border", hover: "accent" },
        children: grid.children.filter(child => child.id !== "tg-grid-controls") },
      { id: "tg-grid-width", type: "block", size: { px: 1 }, content: { mod: MOD, props: { role: "measure", axis: "width" } } },
    ] },
    { id: METER, type: "block", size: { px: 1 }, content: { mod: MOD, props: { role: "measure", axis: "height" } } },
  ];
  grid.resizable = false;
  // The Grid toolbar is in the top row (configureToolbar), in every layout shape.
  grid.type = "row";
  grid.children = measured;
}

/** The Toolkit's top row (D18) or herdr-git's `git-tabs` row holding Herdr's `tabs` block (layouts
 *  built from Herdr 0.1.18's `main` on macOS), else null: then the layout is a sheet one and nothing goes in the tab bar. */
function legacyTabs(tree) {
  const row = findNode(tree, TOP_ROW_ID) ?? findNode(tree, "git-tabs");
  return row?.type === "row" && row.children?.some((child) => child.id === "tabs" || child.id === TAB_STACK) ? row : null;
}

/** Every node of `tree` with its parent, depth first. */
function* nodes(node, parent = null) {
  if (!node || typeof node !== "object") return;
  yield { node, parent };
  for (const child of node.children ?? []) yield* nodes(child, node);
}

/** The only node `test` accepts, with its parent; null when there is none or more than one
 *  (an ambiguous layout is refused, never guessed at). */
function only(tree, test) {
  const hits = [...nodes(tree)].filter(({ node }) => test(node));
  return hits.length === 1 ? hits[0] : null;
}

/** The column holding Herdr's tab bar in a sheet layout (`work`), where the Toolkit's bottom row goes. */
function statusHome(tree) {
  const hit = only(tree, (node) => node.content?.mod === "sheet-tabs");
  return hit?.parent?.type === "column" ? hit.parent : null;
}

// ---- herdr-git, optional (D17) ------------------------------------------------------------------------
// herdr-git's panels in the Toolkit layout: its own nodes, taken from its own git-tools layout (the
// installer passes them), under its own ids (`git-work`, `git-log`, panel-body's `changes`/`files`),
// so its Mod finds them as in git-tools. They stay authored hidden: Herdr keeps a hidden block whose
// Mod is missing hidden, so the layout survives herdr-git being removed. The buttons are the Toolkit's
// block in its bottom row, left of the Grid's mode buttons: the same place in both modes.
export const GIT_BUTTONS = "tg-git-buttons";
/** herdr-git's branch widget (D21): its own public view in a block of its own, as git-tools has it.
 *  Authored hidden, so the layout survives herdr-git being removed; the Git buttons' copy shows it
 *  while herdr-git's Mod is there. */
export const GIT_WIDGET = "git-vcs-widget";
function gitWidget(source, top) {
  const content = source?.widget?.content?.mod === "git-tools" ? clone(source.widget.content) : { mod: "git-tools", props: { view: "vcs-widget" } };
  // D28: herdr-git (since its sheet-layout support) draws the widget in the bottom 35 px of its block, as its
  // own 46 px row wants. In the Toolkit's 42 px top row that sat about 4 px below the other buttons, so the
  // block keeps 4 px above and below (in the row's own color): its 34 px then center the widget either way.
  return { id: GIT_WIDGET, type: "block", size: { px: TOP_SIZES.widget }, hidden: true,
    ...(top && { window_drag: true, padding: [4, 0], background: "chrome" }), content };
}

/** D26: the Git button (herdr-git's Log panel) in a block of its own, right of the branch widget, so the
 *  Git controls read Changes, branch, Git with nothing between: the Git buttons' block then draws Changes. */
export const GIT_LOG_BUTTON = "tg-git-log-button";
const gitLogButton = (top) => ({ id: GIT_LOG_BUTTON, type: "block", size: { px: 60 }, ...(top && { window_drag: true }),
  content: { mod: MOD, props: { role: "git", part: "log" } } });

/** `tree` with herdr-git's controls in their order, `tg-git-buttons` (Changes), the branch widget, the Git
 *  button, or null when they are in it already or there are no Git buttons. Layouts that got herdr-git's
 *  panels before the widget existed (D21) get it; ones with the widget before Changes (D21, D26) are put
 *  in order, the widget's own block and state kept. Changes `tree`'s copy. */
export function arrangeGitControls(tree, source) {
  const hit = only(tree, (node) => node.id === GIT_BUTTONS);
  if (!hit?.parent?.children) return null;
  const order = hit.parent.children.map((child) => child.id);
  const at = order.indexOf(GIT_BUTTONS);
  if (order[at + 1] === GIT_WIDGET && order[at + 2] === GIT_LOG_BUTTON) return null;
  const next = clone(tree);
  const row = only(next, (node) => node.id === GIT_BUTTONS).parent;
  const top = row.id === TOP_ROW_ID;
  const widget = row.children.find((child) => child.id === GIT_WIDGET) ?? gitWidget(source, top);
  const log = row.children.find((child) => child.id === GIT_LOG_BUTTON) ?? gitLogButton(top);
  row.children = row.children.filter((child) => child.id !== GIT_WIDGET && child.id !== GIT_LOG_BUTTON);
  row.children.splice(row.children.findIndex((child) => child.id === GIT_BUTTONS) + 1, 0, widget, log);
  return next;
}
const GIT_WRAP = "git-work";
const GIT_LOG = "git-log";

/** `tree` with herdr-git's panels and the Toolkit's Git buttons: { tree, original } (original: the
 *  `changes`/`files` contents to put back), or null when it has them or no place for them. */
export function addGitPanels(tree, source) {
  if (findNode(tree, "git-tabs") || findNode(tree, GIT_LOG) || findNode(tree, GIT_BUTTONS) || findNode(tree, GIT_WRAP)) return null;
  const next = clone(tree);
  const body = only(next, (node) => node.id === "work-body");
  const stack = findNode(next, "panel-body");
  const changes = stack?.children?.find((child) => child.id === "changes");
  const files = stack?.children?.find((child) => child.id === "files");
  // D18 layouts: the top row, left of the Grid's mode buttons. Older sheet Toolkit layouts: the bottom row.
  const row = findNode(next, TOP_ROW_ID) ?? findNode(next, STATUS_ROW_ID);
  if (!body?.parent || !changes || !files || !row?.children) return null;
  const original = { changes: changes.content ?? null, files: files.content ?? null };
  body.parent.children[body.parent.children.indexOf(body.node)] =
    { id: GIT_WRAP, type: "column", children: [body.node, { ...clone(source.log), hidden: true }] };
  changes.content = clone(source.changes);
  files.content = clone(source.files);
  const at = row.children.findIndex((child) => child.id === BAR_ID);
  const top = row.id === TOP_ROW_ID;
  row.children.splice(at < 0 ? row.children.length : at, 0,
    { id: GIT_BUTTONS, type: "block", size: { px: 150 }, ...(top && { window_drag: true }),
      content: { mod: MOD, props: { role: "git" } } },
    gitWidget(source, top), gitLogButton(top));
  return { tree: next, original };
}

/** `tree` without what addGitPanels added (`original`: the contents it recorded), or null when it has
 *  none. A panel content changed since (not herdr-git's) is left as it is. */
export function removeGitPanels(tree, original) {
  const next = clone(tree);
  const wrap = only(next, (node) => node.id === GIT_WRAP);
  const buttons = Boolean(findNode(next, GIT_BUTTONS));
  if (!wrap && !buttons) return null;
  const body = wrap?.node.children?.find((child) => child.id === "work-body");
  if (body) wrap.parent.children[wrap.parent.children.indexOf(wrap.node)] = body;
  for (const child of findNode(next, "panel-body")?.children ?? []) {
    if (["changes", "files"].includes(child.id) && child.content?.mod === "git-tools" && original?.[child.id]) child.content = original[child.id];
  }
  const top = findNode(next, TOP_ROW_ID);
  const ours = [GIT_BUTTONS, GIT_WIDGET, GIT_LOG_BUTTON];
  if (top?.children?.some((child) => child.id === GIT_BUTTONS)) top.children = top.children.filter((child) => !ours.includes(child.id));
  else if (buttons) for (const id of ours) removeFromStatusRow(next, id);
  return next;
}

export const hasGitPanels = (tree) => Boolean(findNode(tree, GIT_BUTTONS));

/** Adds `block` to the Toolkit's bottom row, making the row (above Herdr's `work-bottom` margin)
 *  when it isn't there. False when the layout has no place for it. Changes `tree`. */
function addToStatusRow(tree, block) {
  let row = findNode(tree, STATUS_ROW_ID);
  if (!row) {
    const home = statusHome(tree);
    if (!home) return false;
    row = { id: STATUS_ROW_ID, type: "row", size: { px: 28 }, resizable: false, children: [] };
    const at = home.children.findIndex((child) => child.id === "work-bottom");
    home.children.splice(at < 0 ? home.children.length : at, 0, row);
  }
  row.children.push(block);
  return true;
}

/** Takes the block `id` out of the Toolkit's bottom row, and the row once nothing is left in it.
 *  False when it wasn't there. Changes `tree`. */
export function removeFromStatusRow(tree, id) {
  const hit = only(tree, (node) => node.id === STATUS_ROW_ID);
  const row = hit?.node;
  if (!row?.children?.some((child) => child.id === id)) return false;
  row.children = row.children.filter((child) => child.id !== id);
  if (!row.children.length) hit.parent.children = hit.parent.children.filter((child) => child !== row);
  return true;
}

/** Puts back the layout font saved on entering the grid (null: the layout had none). */
function restoreFont(tree, saved) {
  if (saved === null) delete tree.font_size;
  else if (saved !== undefined) tree.font_size = saved;
}


/** `tree` with the Grid: the one active-tab block (`main`) becomes a stack of itself and the Grid,
 *  wherever it sits (herdr-git's `work-body`, Herdr 0.1.20's `sheet`). The mode button goes in
 *  herdr-git's `git-tabs` row when there is one, else in the Toolkit's bottom row. Throws before
 *  changing anything when the layout has neither, or more than one active-tab block. */
export function installGrid(tree, layout = GIT_LAYOUT, { side = "left", headed = false } = {}) {
  const next = clone(tree);
  const slot = only(next, (node) => node.type === "block" && node.content?.tab === "active");
  const tabs = legacyTabs(next);
  // UX-09: only where the installer says the layout has a heading in place of a tab bar (Chat).
  const head = headed && !tabs && !statusHome(next) ? threadHead(next) : null;
  if (!slot?.parent || !slot.node.id || (!tabs && !statusHome(next) && !head)) {
    throw integrationError("gitToolsArea", `${layout}: one active-tab block (main) and a tab bar (git-tabs or sheet-tabs) are required.`, { layout });
  }
  for (const id of [STACK_ID, BAR_ID, GRID_ID, TOOLBAR, TAB_STACK, HEAD_ROW]) {
    if (findNode(tree, id)) throw integrationError("gitToolsId", `${layout}: layout ID conflict (${id})`, { id, layout });
  }
  const body = slot.parent;
  const main = body.children.indexOf(slot.node);
  const original = slot.node;
  body.children[main] = {
    id: STACK_ID, type: "stack", active: original.id,
    ...(original.size && { size: original.size }),
    ...(original.min !== undefined && { min: original.min }),
    ...(original.max !== undefined && { max: original.max }),
    children: [original, { id: GRID_ID, type: "column", gap: 0, children: gridChildren() }],
  };
  const bar = { id: BAR_ID, type: "block", size: { px: 60 }, content: { mod: MOD, props: { role: "bar", integrated: true } } };
  if (tabs?.id === TOP_ROW_ID && side === "left") tabs.children.unshift({ ...bar, window_drag: true });
  else if (tabs?.id === TOP_ROW_ID) tabs.children.push({ ...bar, window_drag: true });
  else if (tabs) tabs.children.push(bar);
  else if (head) {
    // The heading keeps its place and height; the Grid toolbar takes its place in Grid mode and the mode
    // buttons stand at its right end. `head`: drawn on the layout's own surface, nothing of a tab bar.
    const column = slot.parent;
    column.children[column.children.indexOf(head)] = { id: HEAD_ROW, type: "row", size: clone(head.size), resizable: false, children: [
      { id: TAB_STACK, type: "stack", active: head.id, children: [
        head, { id: TOOLBAR, type: "block", content: { mod: MOD, props: { role: "controls", head: true } } }] },
      { ...bar, content: { mod: MOD, props: { ...bar.content.props, head: true } } },
    ] };
  }
  else addToStatusRow(next, bar);
  addRowMeter(next);
  configureGrid(next);
  configureToolbar(next, false);
  return next;
}

export function removeGrid(tree, layout = GIT_LAYOUT) {
  const next = clone(tree);
  const stack = only(next, (node) => node.id === STACK_ID);
  const original = stack?.node.children?.find((child) => child.id !== GRID_ID);
  const tabs = legacyTabs(next);
  const headRow = only(next, (node) => node.id === HEAD_ROW);
  const bar = tabs?.children?.some((child) => child.id === BAR_ID) || findNode(findNode(next, STATUS_ROW_ID), BAR_ID)
    || headRow?.node.children?.some((child) => child.id === BAR_ID);
  if (!original || !bar) {
    throw integrationError("gitToolsChanged", `${layout}: the integrated area was changed. Compare the backup with the current layout.`, { layout });
  }
  restoreFont(next, findNode(next, TOOLBAR)?.content.props.normalFont);
  configureHead(next, false);
  stack.parent.children[stack.parent.children.indexOf(stack.node)] = original;
  // The tab bar out of its stack again, in either layout shape.
  const tabStack = only(next, (node) => node.id === TAB_STACK);
  if (tabStack) {
    tabStack.parent.children[tabStack.parent.children.indexOf(tabStack.node)] = tabStack.node.children.find(node => node.id !== TOOLBAR);
  }
  if (tabs) tabs.children = tabs.children.filter(child => child.id !== BAR_ID);
  else if (headRow) {
    // UX-09: the heading back in the row's place, with the height the row has now.
    const head = headRow.node.children.find((child) => child.id !== BAR_ID);
    if (head && headRow.node.size) head.size = headRow.node.size;
    headRow.parent.children[headRow.parent.children.indexOf(headRow.node)] = head;
  }
  else removeFromStatusRow(next, BAR_ID);
  const meter = only(next, (node) => node.id === ROW_METER);
  if (meter) meter.parent.children = meter.parent.children.filter((child) => child !== meter.node);
  return next;
}

export const isIntegrated = (tree) => findNode(tree, STACK_ID)?.type === "stack";
export const gridActive = (tree) => findNode(tree, STACK_ID)?.active === GRID_ID;

export function applyIntegratedGrid(tree, state, font) {
  if (!isIntegrated(tree)) return null;
  const draft = clone(tree);
  configureGrid(draft);
  configureToolbar(draft, gridActive(tree));
  const next = applyGrid({ ...draft, id: ROOT_ID }, state);
  if (!next) return null;   // the stack is there but its grid node was removed by hand
  next.id = tree.id;
  if (font !== undefined) {
    const props = findNode(next, TOOLBAR)?.content.props;
    if (gridActive(tree) && props && !Object.hasOwn(props, "normalFont")) props.normalFont = tree.font_size ?? null;
    if (props) props.gridFont = font;   // D55: the font the Grid set, to tell it from one set later
    next.font_size = font;
  }
  return next;
}

/** Migrate the default width from the text toggle without replacing the layout. */
export function compactGridBar(tree) {
  const bar = findNode(tree, BAR_ID);
  if (bar?.content?.mod !== MOD || !bar.content.props?.integrated || bar.size?.px !== 116) return false;
  bar.size = { px: 60 };
  return true;
}

/** Build the branch against live panes before exposing it. While normal mode is
 * active, keep the row/cell IDs and sizes but detach every terminal address. */
export function setIntegratedMode(tree, state, active, font) {
  const displayed = active ? state : { ...state, cells: [], zoom: null };
  const next = applyIntegratedGrid(tree, displayed, active ? font : undefined);
  if (!next) return null;
  const stack = findNode(next, STACK_ID);
  stack.active = active ? GRID_ID : stack.children.find((child) => child.id !== GRID_ID)?.id;
  configureToolbar(next, active);
  const props = findNode(next, TOOLBAR)?.content.props;
  if (active && props) props.normalFont = tree.font_size ?? null;
  if (!active && props) {
    restoreFont(next, props.normalFont);
    delete props.normalFont;
    delete props.gridFont;
  }
  return next;
}

/** D55: `tree` back to its normal font when it shows normal mode with the Grid's font still in it
 *  (the stack switched without the Grid's own leave: a layout.select, a saved click, a layout.set
 *  with an older tree), the marks gone; null when there is nothing to do. A font no longer the one
 *  the Grid set (`gridFont`) was changed since by the person: kept, only the marks go. Layouts from
 *  before D55 have no `gridFont`: their font goes back. */
export function leftGridFont(tree) {
  if (!isIntegrated(tree) || gridActive(tree)) return null;
  const props = findNode(tree, TOOLBAR)?.content?.props;
  if (!props || !Object.hasOwn(props, "normalFont")) return null;
  const next = clone(tree);
  const marks = findNode(next, TOOLBAR).content.props;
  // Herdr writes the file back with f32 numbers (13.6 becomes 13.600000381...).
  const gridFontLeft = !Object.hasOwn(marks, "gridFont") || Math.fround(next.font_size) === Math.fround(marks.gridFont);
  if (gridFontLeft) restoreFont(next, marks.normalFont);
  delete marks.normalFont;
  delete marks.gridFont;
  configureToolbar(next, false);   // D9-2: normal tabs back with normal mode
  return next;
}
