// Machine Login: the pure part (no Herdr imports), shared by the Mod, the installer and tests.
//
// Herdr 0.1.20 shows "needs a login: run hc machine login <name>" with Copy (sidebar, Settings >
// Machines, toast) but nothing that runs it. This Mod runs it in a new terminal on this computer,
// where the person types the password into hc itself: the Toolkit never sees, stores or passes it.

/** The block the installer puts above Spaces in the git-tools sidebar (D50; under it before). */
export const BLOCK_ID = "toolkit-machine-login";
/** D33: the column that holds Spaces and the block, in Spaces' place. The block is a fixed-px node,
 *  0 px with no machine to log in to, so standing between Spaces and Agents (both weights) its two
 *  boundaries met on one line, and dragging that line grew the empty block: Spaces shrank instead of
 *  growing. In this column the line between Spaces and Agents is a plain split between two weights,
 *  as in Herdr's own layout; the column's own boundary isn't draggable, it would lie on the same line. */
export const GROUP_ID = "toolkit-spaces";
export const MOD = "machine-login";
/** hc's machine-name rule (as Herdr's own toast parses it). Anything else is never run. */
export const MACHINE_NAME = /^[a-z0-9][a-z0-9_.-]{0,31}$/;
/** argv[3] of the wrapper ($0 of the script): how a login terminal is recognised in terminals(). */
export const MARKER = "herdr-machine-login";
export const ROW_HEIGHT = 28;

// A fixed script: the machine name and the message arrive as $1 and $2, never inside the script, so
// no name can become shell code. `trap : INT` (a handler, not ignore: hc still gets Ctrl+C) lets the
// script outlive a cancelled hc. A failure keeps the error and hc's code on screen until Enter.
// Herdr runs a tab's command inside the person's interactive shell, which stays open after it ends,
// so the script then ends its own terminal (and so its tab): `HC_TERMINAL_ID` is set in every Herdr
// terminal; without it the shell is simply left.
export const SCRIPT = 'trap : INT; hc machine login "$1"; c=$?; '
  + '[ "$c" -ne 0 ] && { printf \'\\n%s (%s)\\n\' "$2" "$c"; read -r _; }; '
  + '[ -n "$HC_TERMINAL_ID" ] && hc kill "$HC_TERMINAL_ID" >/dev/null 2>&1; exit "$c"';

/** The argv that logs in to `machine`, or null for a name hc would not have given. Windows has no
 *  /bin/sh: hc runs directly. Herdr 0.1.20 on Windows runs a tab's argv as
 *  `powershell.exe -NoExit -Command "& 'hc' 'machine' 'login' '<name>'"`, so when hc ends, its
 *  messages stay above a PowerShell prompt and the tab stays open until it is closed. */
export function loginArgv(machine, message, platform) {
  if (typeof machine !== "string" || !MACHINE_NAME.test(machine)) return null;
  return platform === "windows" ? ["hc", "machine", "login", machine]
    : ["/bin/sh", "-c", SCRIPT, MARKER, machine, String(message)];
}

/** The machine a live terminal is logging in to, else null. Herdr starts a tab's command inside the
 *  person's shell (`zsh -lic '"$@"; exec "$0" -li' zsh <argv>`), so the login argv is looked for
 *  anywhere in it, and only counts while the login is what runs in front (`foreground`): once it
 *  ends, the shell that stays is no login. */
export function loginMachine(terminal) {
  const argv = terminal?.argv;
  if (!Array.isArray(argv) || terminal.state === "finished") return null;
  const wrapped = argv.findIndex((x, i) => x === "/bin/sh" && argv[i + 1] === "-c" && argv[i + 2] === SCRIPT && argv[i + 3] === MARKER);
  const direct = argv.findIndex((x, i) => x === "hc" && argv[i + 1] === "machine" && argv[i + 2] === "login" && i + 4 === argv.length);
  // Windows: the same argv as PowerShell's one `-Command` string (see loginArgv).
  const powershell = argv.map((x) => /^& 'hc' 'machine' 'login' '([^']*)'$/.exec(x)?.[1]).find((name) => MACHINE_NAME.test(name ?? ""));
  const machine = wrapped >= 0 ? argv[wrapped + 4] : direct >= 0 ? argv[direct + 3] : powershell ?? null;
  const front = terminal.foreground?.argv;
  if (!machine || (Array.isArray(front) && !front.includes(MARKER) && !(front.includes("machine") && front.includes("login")))) return null;
  return machine;
}

/** `hc machine ls --json` output -> [{ name, state }] of the machines added here (temporary ones,
 *  an agent's sandboxes, are left out as Herdr does). Null when it can't be read. */
export function parseMachines(stdout) {
  try {
    const list = JSON.parse(stdout)?.machines;
    if (!Array.isArray(list)) return null;
    return list.filter((m) => typeof m?.name === "string" && !m.temporary).map((m) => ({ name: m.name, state: m.state ?? null }));
  } catch { return null; }
}

/** The rows to show: a machine that needs a login ("required"), or one with a live login terminal
 *  ("running"). `machines` is the last list read; while the latest check `failed`, its machines
 *  that needed a login stay as "unknown" rather than being judged either way. */
export function loginRows(machines, terminals, failed = false) {
  const rows = new Map();
  for (const m of machines ?? []) {
    if (m.state === "needs_login") rows.set(m.name, { name: m.name, state: failed ? "unknown" : "required" });
  }
  for (const terminal of terminals ?? []) {
    const name = loginMachine(terminal);
    if (name && rows.get(name)?.state !== "running") rows.set(name, { name, state: "running", terminal: terminal.address });
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The address of the live terminal logging in to `machine`, else null. */
export const loginTerminal = (terminals, machine) =>
  (terminals ?? []).find((terminal) => loginMachine(terminal) === machine)?.address ?? null;

/** Height of the block for `count` rows: 0 hides it (it stays a shown block, so its copy runs). */
export const blockHeight = (count) => (count ? count * ROW_HEIGHT + 8 : 0);

/** The Spaces list: the `spaces` Mod (layouts from Herdr 0.1.18) or `sheet-side` showing its
 *  spaces part (Herdr 0.1.20's sheet layouts). */
const isSpaces = (node) => node.content?.mod === "spaces" || (node.content?.mod === "sheet-side" && node.content.props?.part === "spaces");

/** Layout `tree` with the block above the Spaces list (both in the D33 column), or null when it has
 *  one already, or when there isn't exactly one Spaces list in a column to put it under (never a guess). */
export function addBlock(tree) {
  if (findParent(tree, (node) => node.content?.mod === MOD)) return null;
  if (countNodes(tree, isSpaces) !== 1) return null;
  // Only a vertical list: a block beside Spaces in a row would take its width, not sit above it.
  if (findParent(tree, isSpaces)?.type !== "column") return null;
  const next = structuredClone(tree);
  const list = findParent(next, isSpaces);
  list.children.splice(list.children.findIndex(isSpaces), 0, { id: BLOCK_ID, type: "block", size: { px: 0 }, content: { mod: MOD } });
  return groupBlock(next) ?? next;
}

/** D33: `tree` with the block and the Spaces list next to it moved into the column `GROUP_ID`,
 *  which takes Spaces' place and size, the block first (D50: above Spaces, where scrolling the list
 *  never moves it). A column from before D50 (Spaces, then the block) only swaps its two children.
 *  Null when there is nothing to do: already so, alone with Spaces in their column, or not right next
 *  to Spaces (moved by hand: left where it is). */
export function groupBlock(tree) {
  const list = findParent(tree, isOurs);
  if (!list || list.type !== "column") return null;
  const at = list.children.findIndex(isOurs);
  if (list.id === GROUP_ID) {
    if (list.children.length !== 2 || at !== 1 || !isSpaces(list.children[0])) return null;
    const next = structuredClone(tree);
    findParent(next, isOurs).children.reverse();
    return next;
  }
  if (list.children.length <= 2) return null;
  const from = isSpaces(list.children[at - 1] ?? {}) ? at - 1 : isSpaces(list.children[at + 1] ?? {}) ? at + 1 : -1;
  if (from < 0) return null;
  if (findNode(tree, GROUP_ID)) return null;   // that id taken by something else: never a second one
  const next = structuredClone(tree);
  const nextList = findParent(next, isOurs);
  const spaces = nextList.children[from];
  const block = nextList.children[at];
  const group = { id: GROUP_ID, type: "column", ...(spaces.size && { size: spaces.size }), resizable: false,
    children: [block, { ...spaces, size: { weight: 1 } }] };
  nextList.children.splice(Math.min(at, from), 2, group);
  return next;
}

const countNodes = (node, test) => (test(node) ? 1 : 0) + (node?.children ?? []).reduce((sum, child) => sum + countNodes(child, test), 0);

/** `tree` without the installer's block, or null when it has none. Its D33 column goes too, with
 *  Spaces back in its place at the column's size. */
export function removeBlock(tree) {
  if (!findParent(tree, isOurs)) return null;
  const next = structuredClone(tree);
  const list = findParent(next, isOurs);
  list.children = list.children.filter((node) => !isOurs(node));
  if (list.id === GROUP_ID && list.type === "column" && list.children.length === 1) {
    const outer = findParent(next, (node) => node === list);
    const spaces = { ...list.children[0] };
    delete spaces.size;
    if (list.size) spaces.size = list.size;
    outer.children.splice(outer.children.indexOf(list), 1, spaces);
  }
  return next;
}

const isOurs = (node) => node.id === BLOCK_ID && node.content?.mod === MOD;

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
}

function findParent(node, test) {
  for (const child of node?.children ?? []) {
    if (test(child)) return node;
    const hit = findParent(child, test);
    if (hit) return hit;
  }
  return null;
}
