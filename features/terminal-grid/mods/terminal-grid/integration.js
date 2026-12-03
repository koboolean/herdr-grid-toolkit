import { MOD, GRID_ID, GRID_CONTENT_ID, BAR_ID, findNode, gridChildren, applyGrid, ROOT_ID } from "./core.js";

/** Errors the installer shows: English text plus a code it translates (installer.error.<code>). */
function integrationError(code, message, params = {}) {
  return Object.assign(new Error(message), { code, params });
}

export const GIT_LAYOUT = "git-tools";
export const STACK_ID = "tg-git-terminal-mode";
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
  grid.type = "row";
  grid.resizable = false;
  grid.children = [
    { id: "tg-grid-measured", type: "column", resizable: false, children: [
      { id: GRID_CONTENT_ID, type: "column", gap: 0, divider: { width: 1, color: "border", hover: "accent" },
        children: grid.children.filter(child => child.id !== "tg-grid-controls") },
      { id: "tg-grid-width", type: "block", size: { px: 1 }, content: { mod: MOD, props: { role: "measure", axis: "width" } } },
    ] },
    { id: METER, type: "block", size: { px: 1 }, content: { mod: MOD, props: { role: "measure", axis: "height" } } },
  ];
}

export function normalFont(tree) {
  return findNode(tree, TOOLBAR)?.content.props.normalFont;
}


export function installGrid(tree) {
  const next = JSON.parse(JSON.stringify(tree));
  const body = findNode(next, "work-body");
  const tabs = findNode(next, "git-tabs");
  const main = body?.children?.findIndex((child) => child.id === "main") ?? -1;
  if (main < 0 || tabs?.type !== "row" || body.children[main].content?.tab !== "active") {
    throw integrationError("gitToolsArea", "git-tools: the work-body/main active tab and the git-tabs area are required.");
  }
  for (const id of [STACK_ID, BAR_ID, GRID_ID]) {
    if (findNode(tree, id)) throw integrationError("gitToolsId", `git-tools: layout ID conflict (${id})`, { id });
  }
  const original = body.children[main];
  body.children[main] = {
    id: STACK_ID, type: "stack", active: "main",
    ...(original.size && { size: original.size }),
    ...(original.min !== undefined && { min: original.min }),
    ...(original.max !== undefined && { max: original.max }),
    children: [original, { id: GRID_ID, type: "column", gap: 0, children: gridChildren() }],
  };
  tabs.children.push({ id: BAR_ID, type: "block", size: { px: 60 },
    content: { mod: MOD, props: { role: "bar", integrated: true } } });
  configureToolbar(next, false);
  configureGrid(next);
  return next;
}

export function removeGrid(tree) {
  const next = JSON.parse(JSON.stringify(tree));
  const body = findNode(next, "work-body");
  const tabs = findNode(next, "git-tabs");
  const position = body?.children?.findIndex((child) => child.id === STACK_ID) ?? -1;
  const original = body?.children?.[position]?.children?.find((child) => child.id === "main");
  if (!original || !tabs?.children?.some((child) => child.id === BAR_ID)) {
    throw integrationError("gitToolsChanged", "git-tools: the integrated area was changed. Compare the backup with the current layout.");
  }
  body.children[position] = original;
  const savedFont = normalFont(next);
  if (savedFont === null) delete next.font_size;
  else if (savedFont !== undefined) next.font_size = savedFont;
  tabs.children = tabs.children.filter(child => child.id !== BAR_ID)
    .map(child => child.id === TAB_STACK ? child.children.find(node => node.id === "tabs") : child);
  return next;
}

export const isIntegrated = (tree) => findNode(tree, STACK_ID)?.type === "stack";
export const gridActive = (tree) => findNode(tree, STACK_ID)?.active === GRID_ID;

export function applyIntegratedGrid(tree, state, font) {
  if (!isIntegrated(tree)) return null;
  const draft = JSON.parse(JSON.stringify(tree));
  configureGrid(draft);
  configureToolbar(draft, gridActive(tree));
  const next = applyGrid({ ...draft, id: ROOT_ID }, state);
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
    if (props.normalFont === null) delete next.font_size;
    else if (props.normalFont !== undefined) next.font_size = props.normalFont;
    delete props.normalFont;
  }
  return next;
}
