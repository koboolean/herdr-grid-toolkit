import { View, div, svg } from "gpui-kit";
import { Button, h_flex, v_flex } from "gpui-base";
import { checking, hc, layout, run, setShared, shared, spaces, terminals, theme, window as appWindow } from "herdr";
import { createI18n, EARLIER_LANGUAGE_KEY, LANGUAGE_KEY, LEGACY_LANGUAGE_KEY } from "./i18n/index.js";
import { BLOCK_ID, ROW_HEIGHT, blockHeight, loginArgv, loginRows, loginTerminal, parseMachines } from "./login.js";

// Machine Login (MIT): above Spaces in the git-tools sidebar, one row per machine that needs a
// login, with a button that runs `hc machine login <name>` in a new terminal on this computer.
// Nothing to log in to: the block is 0 px high (still a shown block, so this copy keeps running).

const i18n = createI18n({
  read: () => shared(LANGUAGE_KEY),
  write: (code) => setShared(LANGUAGE_KEY, code),
  // The key under the product's earlier name first, then Terminal Grid's own earliest one.
  legacy: () => shared(EARLIER_LANGUAGE_KEY) ?? shared(LEGACY_LANGUAGE_KEY),
});
const { t: tx } = i18n;

const CHECK_EVERY = 15_000;   // as often as the Spaces sidebar asks hc: a login can expire any time
const FAST_EVERY = 3_000;     // while a login runs, and for FAST_FOR after a click
const FAST_FOR = 120_000;
const CHECK_STALE = 30_000;   // a check unanswered this long counts as failed, and another may start
const MAX_PENDING = 2;        // hc() has no timeout or cancel: never more unanswered checks than this
const START_WAIT = 5_000;     // for the login terminal to show up in terminals()
const GRID_WAIT = 3_000;      // for Terminal Grid to switch back to the tab view
const RESIZE_WAIT = 2_000;    // for a layout.resize to show in layout() before the same height is asked again

// Machines a click is starting a login for. Module scope, so every copy sees the same claims; a claim
// has an owner (released in its close()) and an expiry, because a cancelled task never settles.
const starting = new Map(); // name -> { owner, until }
const claimed = (name) => (starting.get(name)?.until ?? 0) > Date.now();

function findNode(node, id) {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const hit = findNode(child, id);
    if (hit) return hit;
  }
  return null;
}
// Terminal Grid's view in git-tools: a new tab would open behind it.
const gridShown = () => findNode(layout(), "tg-git-terminal-mode")?.active === "tg-grid";

export default class MachineLogin extends View {
  init(_props, cx) {
    this.machines = null;   // the last list hc gave
    this.failed = false;    // the latest check couldn't read it
    this.checkedAt = 0;
    this.generation = 0;    // the latest check: only its answer counts
    this.waiting = false;   // that check hasn't answered yet
    this.pending = 0;       // checks started and not answered, the latest included
    this.fastUntil = 0;
    this.running = new Set();
    this.errors = {};       // machine -> catalog key of why its last click didn't start a login
    this.asked = null;      // the last layout.resize: { px, at }
    if (checking()) return;
    cx.timer.after(1, (cx) => this.check(cx));
    cx.timer.every(FAST_EVERY, (cx) => this.tick(cx));
  }

  async close() {
    for (const [name, claim] of starting) if (claim.owner === this) starting.delete(name);
  }

  tick(cx) {
    if (appWindow()?.visible === false) return;
    const fast = Date.now() < this.fastUntil || this.running.size > 0;
    if (Date.now() - this.checkedAt >= (fast ? FAST_EVERY : CHECK_EVERY)) this.check(cx);
  }

  check(cx) {
    if (this.waiting && Date.now() - this.checkedAt < CHECK_STALE) return;   // one hc at a time
    if (this.waiting && !this.failed) { this.failed = true; cx.notify(); }   // no answer: unknown
    if (this.pending >= MAX_PENDING) return;
    const generation = ++this.generation;
    this.waiting = true;
    this.pending++;
    this.checkedAt = Date.now();
    cx.spawn(async (cx) => {
      let machines = null;
      try {
        const result = await hc(["machine", "ls", "--json"]);
        if (result.code === 0) machines = parseMachines(result.stdout);
      } catch { /* unknown, not judged */ }
      this.pending--;
      if (generation !== this.generation) return;   // an older check: the newer one decides
      this.waiting = false;
      this.failed = machines === null;
      if (machines) this.machines = machines;
      cx.notify();
    });
  }

  login(row, cx) {
    if (!row.terminal && claimed(row.name)) return;
    const argv = loginArgv(row.name, tx("machineLogin.failed"), appWindow()?.platform);
    if (!argv) { this.errors[row.name] = "machineLogin.error.name"; cx.notify(); return; }
    delete this.errors[row.name];
    if (!row.terminal) starting.set(row.name, { owner: this, until: Date.now() + START_WAIT + GRID_WAIT + 2_000 });
    this.fastUntil = Date.now() + FAST_FOR;
    cx.spawn(async (cx) => {
      try {
        const error = await this.open(row.name, argv, cx);
        if (error) this.errors[row.name] = error;
      } finally {
        if (starting.get(row.name)?.owner === this) starting.delete(row.name);
        cx.notify();
      }
    });
  }

  /** Shows the machine's login terminal, starting it on this computer when there is none.
   *  Returns a catalog key when it couldn't. */
  async open(machine, argv, cx) {
    if (gridShown()) {
      run("terminal-grid.leave");
      for (let waited = 0; gridShown(); waited += 100) {
        if (waited >= GRID_WAIT) return "machineLogin.error.grid";
        await cx.sleep(100);
      }
    }
    let address = loginTerminal(terminals(), machine);
    if (!address) {
      // Always a space on this computer, whatever space is shown: hc's login is a local command.
      const local = spaces().find((space) => !space.machine);
      const name = tx("machineLogin.tab", { machine });
      if (local) run("tab.new", { space: local.id, name, argv });
      else run("space.new", { machine: "", tab: name, argv });
      for (let waited = 0; !(address = loginTerminal(terminals(), machine)); waited += 100) {
        if (waited >= START_WAIT) return "machineLogin.error.start";
        await cx.sleep(100);
      }
      // Another machine's terminals are "machine/t7": never leave a login running there.
      if (address.includes("/")) { run("terminal.kill", { terminal: address }); return "machineLogin.error.start"; }
    }
    run("pane.focus", { terminal: address });
    return null;
  }

  render(cx) {
    const t = theme();
    const rows = loginRows(this.machines, terminals(), this.failed);
    const running = new Set(rows.filter((row) => row.state === "running").map((row) => row.name));
    // Host calls go from a task, not from render (as Terminal Grid does).
    // A login terminal just closed (done, failed or cancelled): ask hc at once how it went.
    if ([...this.running].some((name) => !running.has(name))) cx.timer.after(1, (cx) => this.check(cx));
    this.running = running;
    for (const name of Object.keys(this.errors)) if (!rows.some((row) => row.name === name)) delete this.errors[name];
    // D51: the height the block has in layout() (the file with saved clicks) decides, not the last one
    // asked: anything else that sets it (a saved click, a layout.set with an older tree) was never put
    // back, and the block stayed 0 px over a machine that needs a login. Until hc has answered once, the
    // block keeps the height it has.
    const block = findNode(layout(), BLOCK_ID);
    const height = blockHeight(rows.length);
    const shown = Math.round(block?.size?.px ?? -1);
    if (shown === height) this.asked = null;   // in layout(): a later change is someone else's
    const waiting = this.asked?.px === height && Date.now() - this.asked.at < RESIZE_WAIT;
    if (block && (this.machines || this.failed) && shown !== height && !waiting) {
      this.asked = { px: height, at: Date.now() };
      cx.timer.after(1, () => run("layout.resize", { id: BLOCK_ID, px: height }));
    }
    return v_flex().id("machine-login").size_full().py(rows.length ? 4 : 0)
      // The sidebar folded to a rail is too narrow for a row: each machine becomes its button alone.
      .on_size_change((size, cx) => { const narrow = size.width < 120; if (narrow !== this.narrow) { this.narrow = narrow; cx.notify(); } })
      .children(rows.map((row) => this.row(row, t, cx)));
  }

  row(row, t, cx) {
    const error = this.errors[row.name];
    const busy = !row.terminal && claimed(row.name);
    const label = tx(row.terminal ? "machineLogin.open" : "machineLogin.login");
    const tip = tx(row.terminal ? "machineLogin.tooltip.open" : row.state === "unknown" ? "machineLogin.tooltip.unknown" : "machineLogin.tooltip.login", { machine: row.name });
    if (this.narrow) {
      const status = tx(error ?? `machineLogin.status.${row.state}`);
      return h_flex().id(`machine-login-${row.name}`).h(ROW_HEIGHT).flex_none().justify_center().items_center()
        .child(Button.new(`machine-login-go-${row.name}`).size(26).flex_none().flex().items_center().justify_center().rounded(6)
          .text_color(error || row.state === "required" ? t.blocked : t.dim).hover((s) => s.bg(t.hover))
          .tooltip(`${row.name} · ${status}\n${tip}`).accessibility_label(`${label} ${row.name}`).disabled(busy)
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => this.login(row, cx))
          .child(svg("mods/workspace-chrome/server.svg").size(14)));
    }
    return h_flex().id(`machine-login-${row.name}`).h(ROW_HEIGHT).flex_none().px(8).gap(7).items_center()
      .text_size(11).text_color(t.dim)
      .child(svg("mods/workspace-chrome/server.svg").size(13).flex_none())
      .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(row.name))
      .child(div().flex_none().max_w(120).truncate().text_color(error || row.state === "required" ? t.blocked : t.dim)
        .child(tx(error ?? `machineLogin.status.${row.state}`)))
      .child(Button.new(`machine-login-go-${row.name}`).flex_none().px(5).py(2).rounded(4)
        .text_size(11).text_color(t.foreground).bg(t.raised).hover((s) => s.bg(t.hover))
        .tooltip(tip).accessibility_label(`${label} ${row.name}`).disabled(busy)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => this.login(row, cx))
        .child(busy ? tx("machineLogin.status.running") : label));
  }
}
