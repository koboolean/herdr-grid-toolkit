import { MOD, GRID_ID, GRID_CONTENT_ID, BAR_ID, findNode, gridChildren, applyGrid, ROOT_ID, clone } from "./core.js";

/** Errors the installer shows: English text plus a code it translates (installer.error.<code>). */
function integrationError(code, message, params = {}) {
  return Object.assign(new Error(message), { code, params });
}

export const GIT_LAYOUT = "git-tools";
/** The Toolkit's own layout, built from Herdr's current `main` (no herdr-git needed). */
export const TOOLKIT_LAYOUT = "koboolean-toolkit";
export const STACK_ID = "tg-git-terminal-mode";
/** The Toolkit's bottom row in a sheet layout (Herdr 0.1.20 `main` has no status row). */
export const STATUS_ROW_ID = "toolkit-status";
const TAB_STACK = "tg-tab-mode";
const TOOLBAR = "tg-grid-toolbar";
const METER = "tg-grid-height";

function configureToolbar(tree, active) {
  const tabs = findNode(tree, "git-tabs");
  let stack = tabs?.children.find(child => child.id === TAB_STACK);
  if (!stack) {
    const index = tabs?.children.findIndex(child => child.id === "tabs") ?? -1;
    if (index < 0) return;
    const original = tabs.children[index];
    stack = { id: TAB_STACK, type: "stack",
      ...(original.size && { size: original.size }), children: [
        original,
        { id: TOOLBAR, type: "block", window_drag: true, content: { mod: MOD, props: { role: "controls" } } },
      ] };
    tabs.children[index] = stack;
  }
  // Only the blocks inside drag the window. A window_drag stack around window_drag blocks made a
  // title-bar double-click maximize twice (once per node), so the window snapped back.
  delete stack.window_drag;
  stack.active = active ? TOOLBAR : "tabs";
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
  if (legacyTabs(tree)) {
    grid.type = "row";
    grid.children = measured;
    return;
  }
  // Sheet layouts keep Herdr's tab bar (and the window buttons in it): the toolbar heads the Grid
  // itself, so it shows only in Grid mode.
  grid.type = "column";
  grid.children = [
    { id: TOOLBAR, type: "block", size: { px: 40 }, content: { mod: MOD, props: { role: "controls", inline: true } } },
    { id: "tg-grid-body", type: "row", resizable: false, children: measured },
  ];
}

/** herdr-git's `git-tabs` row holding Herdr's `tabs` block (layouts built from Herdr 0.1.18's
 *  `main` on macOS), else null: then the layout is a sheet one and nothing goes in the tab bar. */
function legacyTabs(tree) {
  const row = findNode(tree, "git-tabs");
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

/** Adds `block` to the Toolkit's bottom row, making the row (above Herdr's `work-bottom` margin)
 *  when it isn't there. False when the layout has no place for it. Changes `tree`. */
export function addToStatusRow(tree, block, { first = false } = {}) {
  let row = findNode(tree, STATUS_ROW_ID);
  if (!row) {
    const home = statusHome(tree);
    if (!home) return false;
    row = { id: STATUS_ROW_ID, type: "row", size: { px: 28 }, resizable: false, children: [] };
    const at = home.children.findIndex((child) => child.id === "work-bottom");
    home.children.splice(at < 0 ? home.children.length : at, 0, row);
  }
  if (first) row.children.unshift(block); else row.children.push(block);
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
export function installGrid(tree, layout = GIT_LAYOUT) {
  const next = clone(tree);
  const slot = only(next, (node) => node.type === "block" && node.content?.tab === "active");
  const tabs = legacyTabs(next);
  if (!slot?.parent || (!tabs && !statusHome(next))) {
    throw integrationError("gitToolsArea", `${layout}: one active-tab block (main) and a tab bar (git-tabs or sheet-tabs) are required.`, { layout });
  }
  for (const id of [STACK_ID, BAR_ID, GRID_ID, TOOLBAR, TAB_STACK]) {
    if (findNode(tree, id)) throw integrationError("gitToolsId", `${layout}: layout ID conflict (${id})`, { id, layout });
  }
  const body = slot.parent;
  const main = body.children.indexOf(slot.node);
  const original = slot.node;
  body.children[main] = {
    id: STACK_ID, type: "stack", active: "main",
    ...(original.size && { size: original.size }),
    ...(original.min !== undefined && { min: original.min }),
    ...(original.max !== undefined && { max: original.max }),
    children: [original, { id: GRID_ID, type: "column", gap: 0, children: gridChildren() }],
  };
  const bar = { id: BAR_ID, type: "block", size: { px: 60 }, content: { mod: MOD, props: { role: "bar", integrated: true } } };
  if (tabs) {
    tabs.children.push(bar);
    configureToolbar(next, false);
  } else {
    addToStatusRow(next, bar);
  }
  configureGrid(next);
  return next;
}

export function removeGrid(tree, layout = GIT_LAYOUT) {
  const next = clone(tree);
  const stack = only(next, (node) => node.id === STACK_ID);
  const original = stack?.node.children?.find((child) => child.id !== GRID_ID);
  const tabs = legacyTabs(next);
  const bar = tabs?.children?.some((child) => child.id === BAR_ID) || findNode(findNode(next, STATUS_ROW_ID), BAR_ID);
  if (!original || !bar) {
    throw integrationError("gitToolsChanged", `${layout}: the integrated area was changed. Compare the backup with the current layout.`, { layout });
  }
  stack.parent.children[stack.parent.children.indexOf(stack.node)] = original;
  restoreFont(next, findNode(next, TOOLBAR)?.content.props.normalFont);
  if (tabs) {
    tabs.children = tabs.children.filter(child => child.id !== BAR_ID)
      .map(child => child.id === TAB_STACK ? child.children.find(node => node.id === "tabs") : child);
  } else {
    removeFromStatusRow(next, BAR_ID);
  }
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
  findNode(next, STACK_ID).active = active ? GRID_ID : "main";
  configureToolbar(next, active);
  const props = findNode(next, TOOLBAR)?.content.props;
  if (active && props) props.normalFont = tree.font_size ?? null;
  if (!active && props) {
    restoreFont(next, props.normalFont);
    delete props.normalFont;
  }
  return next;
}
