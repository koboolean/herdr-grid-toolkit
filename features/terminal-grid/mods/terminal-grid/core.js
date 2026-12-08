// Cross-Space Terminal Grid: the pure part. No Herdr imports, so the mod, the installer and
// the tests share one definition of the grid's state and of the layout tree built from it.
//
// State (kept in Herdr's shared state, key STATE_KEY, saved by the app in shared.json):
//   { preset: "rowsxcols", cells, removed, fonts, ratios, zoom, back }
// A slot is null or a shell reference { address, pane, tab, space, machine } (optional: label,
// color, view). The first
// rows*cols slots are on screen; the rest are remembered and come back with a bigger preset.
// A reference is never trusted by its address alone: `reconcile` keeps it only while a live
// pane with the same pane id still shows that terminal.

export const LAYOUT = "terminal-grid";
export const MOD = "terminal-grid";
export const STATE_KEY = "terminal-grid.state";
export const ROOT_ID = "tg-root";
export const GRID_ID = "tg-grid";
export const BAR_ID = "tg-bar";
export const MAX_AXIS = 10;
export const SLOTS = MAX_AXIS * MAX_AXIS;
export const FONT_MIN = 7;
export const FONT_MAX = 32;
export const GRID_CONTENT_ID = "tg-grid-content";
export const DEFAULT_PRESET = "2x2";
export const HEADER_PX = 30;
/** UX-10: the external Chat Mod's public view ({ mod, props: { terminal } }), shown in a cell in place
 *  of its terminal block when the cell's `view` is "chat" and the bar finds it safe (`chat` below). */
export const CHAT_MOD = "chat";
export const CHAT_VIEW = "chat";

export const clone = (value) => JSON.parse(JSON.stringify(value));

export function parseSize(size) {
  const match = typeof size === "string" && /^([1-9]\d?)x([1-9]\d?)$/.exec(size);
  if (!match) return null;
  const [rows, cols] = match.slice(1).map(Number);
  return rows <= MAX_AXIS && cols <= MAX_AXIS ? { rows, cols, count: rows * cols } : null;
}

export const dims = size => parseSize(size) ?? parseSize(DEFAULT_PRESET);

function spans(count, available, sizeAt) {
  const sizes = Array.from({ length: count }, (_, i) => sizeAt(i));
  const fixed = sizes.reduce((sum, size) => sum + (size?.px ?? 0), 0);
  const weight = sizes.reduce((sum, size) => sum + (size?.px ? 0 : size?.weight ?? 1), 0);
  return sizes.map(size => size?.px ?? Math.max(0, available - fixed) * (size?.weight ?? 1) / weight);
}

export function gridFont(state, base, viewport) {
  const manual = state.fonts?.[state.preset];
  if (Number.isInteger(manual)) return manual;
  const groups = visibleRows(state);
  const count = groups.flat().length;
  const clamp = size => Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(size)));
  if (count === 1 || state.zoom !== null) return clamp(base);
  if (!viewport) return clamp(base / Math.pow(count, 0.19));
  const ratios = state.ratios?.[state.preset] ?? {};
  const { cols } = dims(state.preset);
  const rowSpans = spans(groups.length, viewport.height, i => ratios[`row-${Math.floor(groups[i][0] / cols)}`]);
  const occupied = groups.flat().some(slot => state.cells[slot]);
  let scale = 0.92;
  for (const [row, group] of groups.entries()) {
    const widths = spans(group.length, viewport.width, i => ratios[`cell-${group[i]}`]);
    for (const [i, slot] of group.entries()) {
      if (!occupied || state.cells[slot]) scale = Math.min(scale, widths[i] / 550, (rowSpans[row] - HEADER_PX) / 335);
    }
  }
  return clamp(base * scale);
}

/** D54: the colors a cell's header can be marked with (the default: none, the theme's). */
export const CELL_COLORS = ["blue", "green", "purple", "orange", "red", "gray"];
export const LABEL_MAX = 60;

/** D58: a cell's name, trimmed and at most LABEL_MAX characters as people see them (grapheme clusters
 *  where the runtime has Intl.Segmenter, else code points): never cut inside an emoji or a Hangul
 *  syllable. Halves of a pair an earlier cut left (lone surrogates) are dropped. */
export function cleanLabel(text) {
  if (typeof text !== "string") return "";
  let whole = "";
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) { whole += text[i] + text[i + 1]; i++; }
    } else if (code < 0xdc00 || code > 0xdfff) whole += text[i];
  }
  whole = whole.trim();
  let parts;
  try { parts = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(whole), (item) => item.segment); }
  catch { parts = Array.from(whole); }
  return parts.length > LABEL_MAX ? parts.slice(0, LABEL_MAX).join("").trim() : whole;
}

/** D54: a cell's own name and color, kept on its assignment (they move with it, go when it goes).
 *  UX-10: its view the same way (`view: "chat"`; none = the terminal). Optional: states from before
 *  have none of them. */
function appearance(ref) {
  const out = {};
  const label = cleanLabel(ref?.label);
  if (label) out.label = label;
  if (CELL_COLORS.includes(ref?.color)) out.color = ref.color;
  if (ref?.view === CHAT_VIEW) out.view = CHAT_VIEW;
  return out;
}

function cleanRef(ref) {
  if (!ref || typeof ref !== "object" || typeof ref.address !== "string" || !ref.address) return null;
  if (typeof ref.pane !== "string" || !ref.pane) return null;
  return {
    address: ref.address,
    pane: ref.pane,
    tab: typeof ref.tab === "string" ? ref.tab : null,
    space: typeof ref.space === "string" ? ref.space : null,
    machine: typeof ref.machine === "string" && ref.machine ? ref.machine : null,
    ...appearance(ref),
  };
}

/** D54: slot's name and color set (`label`/`color` undefined: left as they are; "" or null: back to
 *  the default). Only an assigned slot has them. */
export function setAppearance(state, slot, { label, color } = {}) {
  const next = normalize(state);
  const ref = next.cells[slot];
  if (!ref) return next;
  const kept = { ...ref };
  if (label !== undefined) { delete kept.label; if (label) kept.label = label; }
  if (color !== undefined) { delete kept.color; if (color) kept.color = color; }
  next.cells[slot] = cleanRef(kept);
  return next;
}

/** UX-10: how a slot's terminal is shown: "chat" (the external Chat Mod's view, when the bar can show
 *  it) or anything else for the terminal itself. Only an assigned slot has a view. */
export function setView(state, slot, view) {
  const next = normalize(state);
  const ref = next.cells[slot];
  if (!ref) return next;
  const kept = { ...ref };
  delete kept.view;
  if (view === CHAT_VIEW) kept.view = CHAT_VIEW;
  next.cells[slot] = cleanRef(kept);
  return next;
}

/** Any stored value → a valid state. Unknown presets, bad slots and duplicates are dropped. */
export function normalize(raw) {
  const state = { v: 3, removed: [], preset: DEFAULT_PRESET, cells: Array(SLOTS).fill(null), fonts: {}, ratios: {}, zoom: null, back: null };
  if (!raw || typeof raw !== "object") return state;
  if (parseSize(raw.preset)) state.preset = raw.preset;
  for (const [key, font] of Object.entries(raw.fonts ?? {})) {
    if (parseSize(key) && Number.isInteger(font) && font >= FONT_MIN && font <= FONT_MAX) state.fonts[key] = font;
  }
  for (const [key, ratios] of Object.entries(raw.ratios ?? {})) {
    const shape = parseSize(key);
    if (!shape || !ratios || typeof ratios !== "object") continue;
    const kept = {};
    for (const [id, size] of Object.entries(ratios)) {
      const match = /^(row|cell)-(\d+)$/.exec(id);
      if (!match || Number(match[2]) >= (match[1] === "row" ? shape.rows : shape.count)) continue;
      if (Number.isFinite(size?.weight) && size.weight > 0) kept[id] = { weight: size.weight };
      else if (Number.isFinite(size?.px) && size.px > 0) kept[id] = { px: size.px };
    }
    if (Object.keys(kept).length) state.ratios[key] = kept;
  }
  const seen = new Set();
  const cells = Array.isArray(raw.cells) ? raw.cells : [];
  for (let i = 0; i < SLOTS; i++) {
    const ref = cleanRef(cells[i]);
    if (!ref || seen.has(ref.address)) continue;
    seen.add(ref.address);
    state.cells[i] = ref;
  }
  const { count } = dims(state.preset);
  const removed = new Set(Array.isArray(raw.removed) ? raw.removed : []);
  state.removed = Array.from({ length: count }, (_, slot) => slot)
    .filter(slot => removed.has(slot) && !state.cells[slot]).slice(0, count - 1);
  if (Number.isInteger(raw.zoom) && raw.zoom >= 0 && raw.zoom < count && state.cells[raw.zoom]) state.zoom = raw.zoom;
  if (typeof raw.back === "string" && raw.back && raw.back !== LAYOUT) state.back = raw.back;
  return state;
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Preserve row-major slot indices, including slots outside the visible area. */
export function setPreset(state, preset) {
  return parseSize(preset) ? normalize({ ...state, preset, removed: [], zoom: null }) : state;
}

export function visibleRows(state) {
  const { rows, cols } = dims(state.preset);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => row * cols + col)
      .filter(slot => !state.removed?.includes(slot))).filter(row => row.length);
}

export function visibleSlot(state, slot) {
  return Number.isInteger(slot) && slot >= 0 && slot < dims(state.preset).count && !state.removed?.includes(slot);
}

export function removeEmpty(state, slot) {
  if (!visibleSlot(state, slot) || state.cells[slot] || visibleRows(state).flat().length === 1) return state;
  return normalize({ ...state, removed: [...state.removed, slot] });
}

export function restoreCell(state) {
  const [, ...removed] = state.removed;
  return normalize({ ...state, removed });
}

export function slotOf(state, address) {
  return state.cells.findIndex((ref) => ref?.address === address);
}

/** Puts a shell in a slot. A shell is on the grid once: one already placed elsewhere moves
 *  here and what was here takes its old slot (a swap). */
export function assign(state, slot, ref) {
  const clean = cleanRef(ref);
  if (!clean || !Number.isInteger(slot) || slot < 0 || slot >= SLOTS || state.removed?.includes(slot)) return state;
  const next = normalize(state);
  const from = slotOf(next, clean.address);
  // D54: a terminal the Grid already shows keeps its name and color (UX-10: and its view) when it moves
  // (a shell from the picker carries none).
  if (from >= 0 && !clean.label && !clean.color && !clean.view) Object.assign(clean, appearance(next.cells[from]));
  if (from === slot) { next.cells[slot] = clean; return next; }
  const displaced = next.cells[slot];
  next.cells[slot] = clean;
  if (from >= 0) next.cells[from] = displaced;
  next.zoom = null;
  return normalize(next);
}

/** Removes the view from a slot. The shell itself is never touched. */
export function closeCell(state, slot) {
  const next = normalize(state);
  if (!Number.isInteger(slot) || slot < 0 || slot >= SLOTS) return next;
  next.cells[slot] = null;
  if (next.zoom === slot) next.zoom = null;
  return next;
}

/** D24: every cell's terminal unassigned (shown or not: a slot the Grid grows back into comes back
 *  empty too). Rows and columns, removed cells, sizes and fonts stay; terminals keep running. */
export function clearCells(state) {
  const next = normalize(state);
  next.cells = next.cells.map(() => null);
  next.zoom = null;
  return next;
}

export const hasAssigned = (state) => normalize(state).cells.some(Boolean);

export function toggleZoom(state, slot) {
  const next = normalize(state);
  const { count } = dims(next.preset);
  if (!Number.isInteger(slot) || slot < 0 || slot >= count || !next.cells[slot]) return next;
  next.zoom = next.zoom === slot ? null : slot;
  return next;
}

export function swap(state, a, b) {
  const next = normalize(state);
  if (![a, b].every(slot => visibleSlot(next, slot)) || a === b) return next;
  [next.cells[a], next.cells[b]] = [next.cells[b], next.cells[a]];
  next.zoom = null;
  return next;
}

/** Fills the empty visible slots with shells that are not on the grid yet, in list order. */
export function fill(state, shells) {
  let next = normalize(state);
  const free = shells.filter((shell) => slotOf(next, shell.address) < 0);
  for (const slot of visibleRows(next).flat()) {
    if (free.length && !next.cells[slot]) next = assign(next, slot, free.shift());
  }
  return next;
}

/** The slot next to `slot` in a direction, skipping nothing: null at the edge. */
export function neighbor(state, slot, direction) {
  const groups = visibleRows(state);
  const row = groups.findIndex(group => group.includes(slot));
  if (row < 0) return null;
  const col = groups[row].indexOf(slot);
  if (direction === "left") return groups[row][col - 1] ?? null;
  if (direction === "right") return groups[row][col + 1] ?? null;
  const other = groups[row + (direction === "up" ? -1 : direction === "down" ? 1 : 0)];
  if (!other || other === groups[row]) return null;
  return other[Math.floor((col + 0.5) * other.length / groups[row].length)];

}

/** The nearest slot holding a shell in a direction (for moving the keyboard), or null. */
export function neighborShell(state, slot, direction) {
  for (let at = neighbor(state, slot, direction); at !== null; at = neighbor(state, at, direction)) {
    if (state.cells[at]) return at;
  }
  return null;
}

/** Drops references whose shell is gone. `shells`: live shells [{ address, pane, ... }].
 *  `waiting(machine)`: true while that machine's list can't be trusted yet (still loading
 *  or offline); its references are kept until it can. Never substitutes another shell. */
export function reconcile(state, shells, waiting = () => false) {
  const next = normalize(state);
  const live = new Map(shells.map((shell) => [shell.address, shell]));
  next.cells = next.cells.map((ref) => {
    if (!ref) return null;
    const shell = live.get(ref.address);
    if (shell) {
      const matches = shell.pane === ref.pane && (shell.machine ?? null) === ref.machine &&
        (!ref.tab || shell.tab === ref.tab) && (!ref.space || shell.space === ref.space);
      return matches ? { ...ref, tab: shell.tab ?? ref.tab, space: shell.space ?? ref.space } : null;
    }
    return waiting(ref.machine) ? ref : null;
  });
  if (next.zoom !== null && !next.cells[next.zoom]) next.zoom = null;
  return next;
}

/** References `reconcile` would drop right now. */
export function missing(state, shells, waiting = () => false) {
  const kept = reconcile(state, shells, waiting);
  return normalize(state).cells.map((ref, i) => (ref && !kept.cells[i] ? i : -1)).filter((i) => i >= 0);
}

const FRAME = { border: { width: 1, color: "border" } };

function cellNode(state, slot, chat) {
  const ref = state.cells[slot];
  const id = `tg-${state.preset}-cell-${slot}`;
  if (!ref) {
    return { id, type: "column", min: 30, ...FRAME, children: [
      { id: `tg-empty-${slot}`, type: "block", content: { mod: MOD, props: { role: "empty", cell: slot } } },
    ] };
  }
  return { id, type: "column", min: 30, ...FRAME, background: "background", children: [
    { id: `tg-head-${slot}`, type: "block", size: { px: HEADER_PX },
      content: { mod: MOD, props: { role: "header", cell: slot, terminal: ref.address } } },
    { id: `tg-term-${slot}`, type: "block",
      content: chat.has(slot) ? { mod: CHAT_MOD, props: { terminal: ref.address } } : { terminal: ref.address } },
  ] };
}

/** The children of the grid node for a state: rows of cells. While a cell is zoomed, the
 *  other rows and cells are hidden, not removed, so their sizes survive. `chat`: the slots shown
 *  through the Chat Mod's view (UX-10; the bar decides, the rest show their terminal). */
export function gridChildren(state, chat = new Set()) {
  const st = normalize(state);
  const { cols } = dims(st.preset);
  return visibleRows(st).map(group => {
    const row = Math.floor(group[0] / cols);
    const children = group.map(slot => {
      const node = cellNode(st, slot, chat);
      if (st.zoom !== null && st.zoom !== slot) node.hidden = true;
      return node;
    });
    const node = { id: `tg-${st.preset}-row-${row}`, type: "row", min: 30, gap: 0, divider: { width: 1, color: "border", hover: "accent" }, children };
    if (st.zoom !== null && !group.includes(st.zoom)) node.hidden = true;
    return node;
  });

}

export function findNode(node, id) {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const child of [...(node.children ?? []), ...(node.floating ?? [])]) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
}

/** The node holding the grid rows: the integrated layout's content column, else the grid itself. */
export const gridNode = (tree) => findNode(tree, GRID_CONTENT_ID) ?? findNode(tree, GRID_ID);

export function gridSizes(tree, preset) {
  const grid = gridNode(tree);
  const prefix = `tg-${preset}-`;
  const sizes = {};
  for (const row of grid?.children ?? []) {
    if (!row.id?.startsWith(prefix)) continue;
    if (row.size) sizes[row.id.slice(prefix.length)] = row.size;
    for (const cell of row.children ?? []) if (cell.size) sizes[cell.id.slice(prefix.length)] = cell.size;
  }
  return sizes;
}

/** Compare the visible cells and their styling while ignoring user-resized rows and cells. */
export function signature(tree) {
  const grid = gridNode(tree);
  if (!grid) return null;
  const walk = (node) => [
    node.id, Boolean(node.hidden), node.gap ?? 0, node.radius ?? 0,
    node.content?.mod ? node.size?.px ?? null : null, node.content?.terminal ?? null,
    node.content?.mod ? [node.content.mod, node.content.props ?? null] : null,
    (node.children ?? []).map(walk),
  ];
  return JSON.stringify([tree.font_size ?? null, grid.gap ?? 0, (grid.children ?? []).map(walk)]);
}

/** `tree` (the grid layout as the app has it) with its grid rebuilt for `state`. Everything
 *  outside the grid node is kept as it is; row and cell sizes the person dragged are kept by
 *  node id. Returns null when `tree` is not the grid layout: it must never be applied to
 *  another layout. */
export function applyGrid(tree, state, chat = new Set()) {
  if (!tree || typeof tree !== "object" || tree.id !== ROOT_ID) return null;
  const next = clone(tree);
  const grid = gridNode(next);
  if (!grid) return null;
  const kept = state?.ratios?.[state.preset] ?? gridSizes(tree, state?.preset);
  const children = gridChildren(state, chat);
  const sizeFor = node => kept[node.id.slice(`tg-${state?.preset}-`.length)];
  const applySizes = (nodes, expanded) => {
    const sizes = nodes.map(sizeFor);
    // Fixed widths from old layouts must also participate in redistribution.
    const fixed = sizes.filter(size => size?.px);
    const unit = fixed.length ? fixed.reduce((sum, size) => sum + size.px, 0) / fixed.length : 1;
    for (const [i, node] of nodes.entries()) {
      const size = sizes[i];
      if (size) node.size = expanded && fixed.length ? { weight: size.px ? size.px / unit : size.weight } : size;
    }
  };
  const { rows, cols } = dims(state?.preset);
  applySizes(children, children.length < rows);
  for (const row of children) applySizes(row.children, row.children.length < cols);
  grid.children = children;
  return next;
}

/** layouts/terminal-grid.json as installed. No theme, fonts or colors of its own: it shows
 *  the person's settings, like Herdr's main layout. `back`: the layout the bar returns to. */
export function baseLayout({ back = null, state = null } = {}) {
  const props = { role: "bar" };
  if (back && back !== LAYOUT) props.back = back;
  const tree = {
    id: ROOT_ID, type: "column", titlebar: "none", traffic_lights: [14, 13], background: "canvas",
    children: [
      { id: BAR_ID, type: "block", size: { px: 40 }, window_drag: true, content: { mod: MOD, props } },
      { id: GRID_ID, type: "column", gap: 0, children: gridChildren(normalize(state)) },
    ],
  };
  return tree;
}

/** The cell under `point` while a header is dragged. `boxes`: Map slot -> { x, y, width, height, kind }
 *  in window px, as each header ("head") and empty cell ("empty") reported itself. A header box
 *  is only the cell's top strip: its cell runs down to the next row's top, or to `bottom` (the
 *  grid's lower edge) on the last row, so the terminal under a header is part of its cell. An
 *  empty cell's box is the whole cell. Null outside every cell. */
export function cellAt(boxes, point, bottom = null) {
  if (!point) return null;
  const tops = [...new Set([...boxes.values()].map((box) => box.y))].sort((a, b) => a - b);
  for (const [cell, box] of boxes) {
    if (point.x < box.x || point.x >= box.x + box.width || point.y < box.y) continue;
    const nextRow = tops.find((y) => y > box.y + 1);
    const end = box.kind === "empty" ? box.y + box.height : nextRow ?? bottom ?? Infinity;
    if (point.y < end) return cell;
  }
  return null;
}

// ---- UX-06: Grid Profiles ------------------------------------------------------------------
// Saved screen arrangements, in shared key PROFILES_KEY: { active: id | null, list: [{ id, name, grid }] }.
// `grid` is a profile's arrangement: rows and columns, cells (names and colors on them), removed cells,
// sizes and fonts. Never the zoom, a focus request or the layout to go back to. The live Grid stays in
// STATE_KEY as before: a profile changes it only when applied, and is changed only when saved.
export const PROFILES_KEY = "terminal-grid.profiles";

/** The part of a state a profile keeps. */
export function profileGrid(state) {
  const { preset, cells, removed, ratios, fonts } = normalize(state);
  return { preset, cells, removed, ratios, fonts };
}

export function normalizeProfiles(raw) {
  const list = [];
  for (const item of Array.isArray(raw?.list) ? raw.list : []) {
    const name = cleanLabel(item?.name);
    if (typeof item?.id !== "string" || !item.id || !name || list.some((p) => p.id === item.id)) continue;
    list.push({ id: item.id, name, grid: profileGrid(item.grid) });
  }
  const active = list.some((p) => p.id === raw?.active) ? raw.active : null;
  return { active, list };
}

/** A new profile from `state`, made the active one. */
export function addProfile(profiles, name, state) {
  const next = normalizeProfiles(profiles);
  const clean = cleanLabel(name);
  if (!clean) return next;
  const id = `p${1 + Math.max(0, ...next.list.map((p) => Number(p.id.slice(1)) || 0))}`;
  next.list.push({ id, name: clean, grid: profileGrid(state) });
  next.active = id;
  return next;
}

export function updateProfile(profiles, id, state) {
  const next = normalizeProfiles(profiles);
  const profile = next.list.find((p) => p.id === id);
  if (profile) profile.grid = profileGrid(state);
  return next;
}

export function renameProfile(profiles, id, name) {
  const next = normalizeProfiles(profiles);
  const profile = next.list.find((p) => p.id === id);
  const clean = cleanLabel(name);
  if (profile && clean) profile.name = clean;
  return next;
}

/** Only the saved arrangement goes; the Grid on screen stays as it is. */
export function deleteProfile(profiles, id) {
  const next = normalizeProfiles(profiles);
  next.list = next.list.filter((p) => p.id !== id);
  if (next.active === id) next.active = null;
  return next;
}

/** `state` showing a profile's arrangement: zoom off, the layout to go back to kept. Terminals that are
 *  gone stay referenced here; the bar's reconcile leaves their cells empty, never filled with another. */
export function applyProfile(state, profile) {
  return normalize({ ...normalize(state), ...profileGrid(profile.grid), zoom: null });
}

/** Whether the Grid differs from its profile. `shells`/`waiting` as in reconcile: a terminal the profile
 *  names that is gone (its cell emptied by the bar) is no change of the person's. */
export function profileChanged(state, profile, shells, waiting = () => false) {
  if (!profile) return false;
  const view = (grid) => {
    const live = reconcile(grid, shells, waiting);
    // Herdr writes sizes back as f32 (0.15 → 0.15000000596046448): compared rounded, or a profile just
    // applied would read as changed.
    const ratios = JSON.parse(JSON.stringify(live.ratios), (key, value) => typeof value === "number" ? Number(value.toPrecision(5)) : value);
    return JSON.stringify({ ...profileGrid(live), ratios, cells: live.cells.map((ref) => ref && { address: ref.address, label: ref.label, color: ref.color, view: ref.view }) });
  };
  return view(state) !== view(profile.grid);
}
