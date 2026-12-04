import { View, div, svg } from "gpui-kit";
import { Button, h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, machines, openOverlay, props, readTextFile, setShared, shared, theme, window as appWindow } from "herdr";
import { createI18n, LANGUAGE_KEY, LEGACY_LANGUAGE_KEY } from "./i18n/index.js";
import { INSTALLER, NODE } from "./runtime.js";

// One Toolkit-wide language, the same shared key Terminal Grid reads.
const i18n = createI18n({
  read: () => shared(LANGUAGE_KEY),
  write: (code) => setShared(LANGUAGE_KEY, code),
  legacy: () => shared(LEGACY_LANGUAGE_KEY),
});
const { t: tx, format: fmt } = i18n;

// Toolkit's own Usage Bar (MIT). One bottom-bar row: [collapse] [Claude Code] [Codex] [Gemini CLI] [refresh].
// Each service is collected on its own by collect.mjs; a slow or failing one never holds another.
const services = [
  { id: "claude", name: "Claude Code", short: "Claude", interval: 60_000, staleAfter: 15 * 60_000, cacheOnly: true },
  { id: "codex", name: "Codex", short: "Codex", interval: 300_000 },
  { id: "gemini", name: "Gemini CLI", short: "Gemini", interval: 600_000 },
];
const states = new Map();
// collect.mjs status -> catalog key. Display text never lives in feature code.
const STATUS_KEYS = {
  loading: "usage.status.loading", missing: "usage.status.missing", auth: "usage.status.auth",
  unsupported: "usage.status.unsupported", link: "usage.status.link", waiting: "usage.status.waiting",
  timeout: "usage.status.timeout", error: "usage.status.error", runtime: "usage.status.runtime", "no-data": "usage.status.noData", ok: "usage.status.ok",
};
const statusText = status => tx(STATUS_KEYS[status] ?? "usage.status.loading");
const REASONS = { claude: ["link", "waiting", "unsupported"], gemini: ["unsupported"] };
// Failures explain themselves the same way for every service.
const FAILED = ["error", "timeout", "runtime"];
// The command named in a reason is the same one `fix` offers to copy (PowerShell on Windows, sh elsewhere).
const reason = (service, status) => REASONS[service.id]?.includes(status) ? tx(`usage.reason.${service.id}.${status}`, { command: fix(service, status) })
  : ["error", "runtime"].includes(status) ? tx(`usage.reason.${status}`, { command: fix(service, status) }) : null;
// What to run in a terminal to get out of a status. The popup shows it whole, with a copy button.
const FIXES = { "claude:link": "install claude-statusline", runtime: "update usage-bar", error: "update usage-bar" };
const fix = (service, status) => {
  const args = FIXES[`${service.id}:${status}`] ?? FIXES[status];
  return args ? `${INSTALLER} ${args}` : null;
};
const detail = service => tx(`usage.detail.${service.id}`);
const remainingMinutes = seconds => (seconds * 1000 - Date.now()) / 60_000;
const remaining = seconds => fmt.duration(remainingMinutes(seconds));
const KEY = name => `koboolean-usage:v1:${name}`;
function readJson(name) {
  try { return JSON.parse(localStorage.getItem(KEY(name))); } catch { return null; }
}
const writeJson = (name, value) => localStorage.setItem(KEY(name), JSON.stringify(value));
// View settings live in shared state: localStorage is per props, and the details popup has its own.
const SETTINGS = "koboolean-usage.view";
const settingsNow = () => { const value = shared(SETTINGS); return value && typeof value === "object" ? value : {}; };
const setSetting = (name, value) => setShared(SETTINGS, { ...settingsNow(), [name]: value });
const collapsed = () => settingsNow().collapsed === true;
const hiddenIds = () => Array.isArray(settingsNow().hidden) ? settingsNow().hidden.filter(id => services.some(s => s.id === id)) : [];
const shown = () => services.filter(service => !hiddenIds().includes(service.id));
const countdowns = () => settingsNow().countdowns === true;

function readCache(id) {
  const cache = readJson(id);
  return Number.isSafeInteger(cache?.at) && Array.isArray(cache?.windows) &&
    cache.windows.every(window => Number.isFinite(window?.usedPercent) && Number.isSafeInteger(window?.minutes)) ? cache : null;
}

// `states` is module scope: shared by every copy and kept after they close. Closing a copy
// cancels its pending exec, and a cancelled task never reaches `finally`, so a bare
// `running` flag would stop that service's refresh for good. A run has an owner, its
// owner's close() releases it, and it expires after RUN_STALE (exec timeout plus margin).
const EXEC_TIMEOUT = 14_000;
const RUN_STALE = EXEC_TIMEOUT + 6_000;
const MANUAL_GAP = 3_000;
const DETAILS = { width: 360, height: 470 };
const busy = state => Boolean(state.running) && Date.now() - state.running.at < RUN_STALE;

/** Runs collect.mjs with the Node.js the installer recorded, then with whatever PATH has (the
 *  recorded one can be gone after a version manager upgrade). A rejection means the program did
 *  not start or exec timed out: the first is `runtime`, so the bar can say Node.js is the problem. */
async function runCollector(id) {
  const args = [`${appHome()}/mods/usage-bar/collect.mjs`, id];
  const timedOut = error => /timed? ?out/i.test(String(error?.message ?? error));
  for (const node of NODE === "node" ? ["node"] : [NODE, "node"]) {
    try { return await exec(node, args, { timeout: EXEC_TIMEOUT }); }
    catch (error) { if (timedOut(error)) return { failed: "timeout" }; }
  }
  return { failed: "runtime" };
}

// ---- Claude Code on other computers ------------------------------------------------------------
// Claude Code hands its limits only to the statusLine of a session on the same computer, while the
// limits belong to the account: a computer where Claude Code isn't running would keep its last
// value. So the bar also reads the cache of each connected Herdr machine (its home-relative Toolkit
// folder, read with Herdr's own remote file read) and shows the newest one of the same account.
// Whole caches only: windows from different computers are never mixed.
const REMOTE_DIRS = [".config/herdr-app/mods/usage-bar", "AppData/Roaming/herdr-app/mods/usage-bar"];
const REMOTE_EVERY = 60_000;   // with Claude Code's own 60 s
const REMOTE_STALE = 90_000;   // a read unanswered past the next round no longer blocks a new one
const REMOTE_PENDING = 2;      // readTextFile can't be cancelled: never more unanswered reads per machine
const remote = new Map();      // machine -> { usage, generation, reading, pending }
let remoteNext = 0, remoteAsked = 0;

/** A remote cache the bar may show: the same account, a time not in the future, valid windows still
 *  running. Null otherwise (missing, another account, unreadable). */
function remoteUsage(accountText, cacheText, account, now) {
  try {
    if (!account || JSON.parse(accountText)?.account !== account) return null;
    const cache = JSON.parse(cacheText);
    if (!Number.isSafeInteger(cache?.at) || cache.at > now + 60_000 || !Array.isArray(cache.windows)) return null;
    const windows = cache.windows.filter(w => Number.isFinite(w?.usedPercent) && w.usedPercent >= 0 && w.usedPercent <= 100
      && Number.isSafeInteger(w?.minutes) && w.minutes > 0 && (!w.resetsAt || w.resetsAt * 1000 > now))
      .map(w => ({ usedPercent: w.usedPercent, minutes: w.minutes, resetsAt: Number.isSafeInteger(w.resetsAt) ? w.resetsAt : null }));
    // A cache from before this account was signed in there belongs to the earlier account.
    const since = JSON.parse(accountText)?.since;
    if (Number.isSafeInteger(since) && cache.at < since) return null;
    return windows.length ? { at: cache.at, windows, account } : null;
  } catch { return null; }
}

async function readMachine(name, account) {
  const entry = remote.get(name) ?? { pending: 0, generation: 0 };
  remote.set(name, entry);
  if (entry.reading && Date.now() - entry.reading < REMOTE_STALE) return;   // one read per machine
  if (entry.pending >= REMOTE_PENDING) return;
  const generation = ++entry.generation;
  entry.reading = Date.now();
  entry.pending++;
  let usage = null;
  try {
    for (const dir of REMOTE_DIRS) {
      const who = await readTextFile(`${dir}/.claude-account.json`, { on: name });
      if (who === null) continue;
      usage = remoteUsage(who, await readTextFile(`${dir}/.claude-quota.json`, { on: name }), account, Date.now());
      break;
    }
  } catch { usage = null; }   // gone or unreachable: nothing from it
  entry.pending--;
  if (generation !== entry.generation) return;   // a newer read decides
  entry.reading = 0;
  entry.usage = usage;
}

/** Reads the connected machines' caches: every REMOTE_EVERY, or at once when asked (refresh), but
 *  never more than one read per machine at a time and not more often than MANUAL_GAP. */
function readRemote(cx, manual = false, owner = null) {
  const account = shownState({ id: "claude" })?.account;
  if (!account || (manual ? Date.now() - remoteAsked < MANUAL_GAP : Date.now() < remoteNext)) return;
  remoteAsked = Date.now();
  remoteNext = Date.now() + REMOTE_EVERY;
  const connected = machines().filter(m => m.name && m.layout === "ready").map(m => m.name);
  for (const name of remote.keys()) if (!connected.includes(name)) remote.delete(name);
  for (const name of connected) cx.spawn(async cx => { await readMachine(name, account); publishRemote(); redraw(cx, owner); });
}

// D13: a copy can have its own module scope and localStorage. On Windows a details popup opened with
// neither the bar's `states` nor its cache, so it said "Not checked yet" for services the bar had
// checked, or showed a value the bar had long replaced. What a run or a remote read settles is
// therefore also published in shared state, the one store every copy sees, and each copy shows the
// later of its own and the published answer. Nothing runs more often for it, and an answer that
// changes nothing shown is not written (a shared write redraws every Mod).
const PUBLISHED = "koboolean-usage.states";
const published = () => shared(PUBLISHED) ?? {};
function publish(id, entry) {
  const all = published();
  if ((all[id]?.stamp ?? 0) > entry.stamp) return;   // an older answer never replaces a newer one
  const { stamp: _new, attempted: _a, ...shown } = entry;
  const { stamp: _old, attempted: _b, ...before } = all[id] ?? {};
  if (all[id] && JSON.stringify(shown) === JSON.stringify(before)) return;
  setShared(PUBLISHED, { ...all, [id]: entry });
}
let remoteStamp = 0;   // when this copy last published its own remote reads
function publishRemote() {
  remoteStamp = Date.now();
  publish("remote", { stamp: remoteStamp, machines: Object.fromEntries([...remote].filter(([, entry]) => entry.usage).map(([name, entry]) => [name, entry.usage])) });
}
/** This copy's state of `service`, or the published one when that was answered later. */
function shownState(service) {
  const own = states.get(service.id);
  const pub = published()[service.id];
  if (!pub || (own?.checked ?? 0) >= pub.stamp) return own;
  return { ...own, status: pub.status, success: pub.success, checked: pub.stamp, account: pub.account,
    attempted: Math.max(own?.attempted ?? 0, pub.attempted ?? 0) };
}

// `cx.notify()` redraws only the copy that ran the work. The bar's own runs need nothing more (an open
// popup redraws itself every second), but values a popup's refresh brought in must reach the bar too,
// or the two would show different numbers: then every copy is redrawn through shared state.
const UPDATED = "koboolean-usage.updated";
function redraw(cx, owner) {
  cx.notify();
  if (owner && owner.role !== "bar") setShared(UPDATED, Date.now());
}

/** The values to show: this computer's, or a connected machine's when its cache is newer. */
function best(service, state) {
  const own = state?.success ? { ...state.success, machine: null } : null;
  if (service.id !== "claude") return own;
  // This copy's reads, or the published ones when another copy read later (D13).
  const pub = published().remote;
  const reads = pub && pub.stamp > remoteStamp ? Object.entries(pub.machines ?? {})
    : [...remote.entries()].map(([machine, entry]) => [machine, entry.usage]);
  // Only caches read for the account this computer is signed in to now.
  return reads.reduce((pick, [machine, usage]) =>
    usage && state.account && usage.account === state.account && usage.at > (pick?.at ?? -Infinity)
      ? { ...usage, machine } : pick, own);
}

async function collect(service, state, cx, owner, manual = false) {
  // A refresh also asks the other computers at once (their own guards still apply), even while
  // this computer's own check is running.
  if (manual && service.id === "claude") readRemote(cx, true, owner);
  if (busy(state)) return;
  if (manual ? Date.now() - (state.attempted ?? 0) < MANUAL_GAP : Date.now() < state.next) return;
  const run = { owner, at: Date.now() };
  state.running = run;
  state.attempted = run.at;
  cx.notify();
  try {
    const command = await runCollector(service.id);
    if (state.running !== run) return;
    // No account known (signed out, not identified, the collector failed): nothing remote is used.
    if (command.failed) { state.status = command.failed; state.checked = Date.now(); state.account = null; return; }
    if (command.code !== 0) throw new Error();
    const data = JSON.parse(command.stdout);
    state.status = data.status;
    state.checked = Date.now();
    state.account = data.account ?? null;
    if (data.status === "ok" && data.windows?.length) {
      state.success = { at: data.at, windows: data.windows };
      writeJson(service.id, state.success);
    } else if (["auth", "unsupported", "missing", "no-data", "link"].includes(data.status)) {
      state.success = null;
      localStorage.removeItem(KEY(service.id));
    }
  } catch { if (state.running === run) { state.status = "error"; state.checked = Date.now(); state.account = null; } }
  finally {
    // A newer run took over after this one expired or its copy closed: leave its state alone.
    if (state.running === run) {
      const failed = FAILED.includes(state.status);
      state.failures = failed ? state.failures + 1 : 0;
      state.next = Date.now() + service.interval * Math.min(8, 2 ** state.failures);
      state.running = null;
      publish(service.id, { stamp: state.checked ?? Date.now(), status: state.status, success: state.success ?? null,
        attempted: state.attempted, account: state.account ?? null });
    }
    redraw(cx, owner);
  }
}

function refresh(cx, owner, manual) {
  if (!manual && (!appWindow()?.visible || collapsed())) return;
  for (const service of shown()) cx.spawn(cx => collect(service, states.get(service.id), cx, owner, manual));
  if (shown().some(service => service.id === "claude")) readRemote(cx, false, owner);
}

function usageColor(t, used) {
  return used >= 90 ? t.blocked ?? t.error : used >= 70 ? t.working ?? t.accent : t.accent;
}

function view(service) {
  const state = shownState(service);
  const now = Date.now();
  const usage = best(service, state);
  const windows = usage?.windows.filter(quota => !quota.resetsAt || quota.resetsAt * 1000 > now) ?? [];
  const stale = windows.length > 0 && ((!usage.machine && state.status !== "ok") || now - usage.at > (service.staleAfter ?? service.interval * 2));
  return { state, usage, windows, stale, running: Boolean(state && busy(state)) };
}

/** "Last received …" (and from which machine), "Stale: received … ago" when it is old. */
function received(service, usage, stale) {
  if (!usage) return null;
  const time = fmt.dateTime(usage.at);
  return [
    usage.machine ? tx("usage.receivedFrom", { time, machine: usage.machine })
      : tx(service.cacheOnly ? "usage.lastReceived" : "usage.lastUpdated", { time }),
    stale && tx("usage.status.staleSince", { age: fmt.relative(usage.at, Date.now()) }),
  ].filter(Boolean).join("\n");
}

function tooltip(service) {
  const { state, usage, windows, stale, running } = view(service);
  return [
    service.name, detail(service),
    ...windows.map(quota => quota.resetsAt
      ? tx("usage.window.line", { window: fmt.window(quota.minutes), percent: fmt.percent(quota.usedPercent), remaining: remaining(quota.resetsAt), time: fmt.dateTime(quota.resetsAt * 1000) })
      : tx("usage.window.lineNoReset", { window: fmt.window(quota.minutes), percent: fmt.percent(quota.usedPercent) })),
    running ? tx("usage.refresh.running") : tx("usage.status.line", { status: statusText(state?.status) }),
    reason(service, state?.status),
    received(service, usage, stale),
    state?.attempted && tx(service.cacheOnly ? "usage.lastCheckedReread" : "usage.lastChecked", { time: fmt.time(state.attempted, { seconds: true }) }),
    tx("usage.openDetails"),
  ].filter(Boolean).join("\n");
}

/** "Language  English | 한국어": the Toolkit-wide choice, each language in its own name. */
function languageRow(t) {
  const current = i18n.language();
  return h_flex().h(22).items_center().gap(4).text_size(11)
    .child(div().flex_1().text_color(t.dim).child(tx("settings.language")))
    .children(Object.entries(i18n.languages).map(([code, name]) => Button.new(`kb-usage-lang-${code}`).h(20).px(6).rounded(4)
      .flex().items_center().cursor_pointer().bg(code === current ? t.selected : "#00000000")
      .text_color(code === current ? t.foreground : t.muted).hover(s => s.bg(t.hover)).accessibility_label(name)
      .on_click((_e, cx) => { cx.stop_propagation?.(); i18n.setLanguage(code); })
      .child(name)));
}

function meter(t, used, width = 22) {
  const fill = Math.max(1, Math.round(width * Math.min(100, Math.max(0, used)) / 100));
  return div().w(width).h(4).flex_none().rounded(2).bg(t.border).child(div().w(fill).h(4).rounded(2).bg(usageColor(t, used)));
}

const icon = (t, id, path, tip, action, opts = {}) => Button.new(id).size(22).flex_none().flex().items_center().justify_center()
  .rounded(4).cursor_pointer().text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
  .tooltip(tip).accessibility_label(tip)
  .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
  .on_click((_e, cx) => { cx.stop_propagation(); action(cx); })
  .child(opts.spin ? svg(path).size(13).spin(900) : svg(path).size(13));

export default class KobooleanUsage extends View {
  init(_props, cx) {
    this.role = props()?.role ?? "bar";
    if (checking()) return;
    for (const service of services) {
      if (!states.has(service.id)) states.set(service.id, {
        running: null, next: 0, failures: 0, status: "loading", success: readCache(service.id),
      });
    }
    // Only the bar collects on its own, and its notify redraws only the bar: an open popup follows by
    // itself. A popup's refresh redraws the bar through `redraw`.
    if (this.role === "details") cx.timer.every(1_000, cx => cx.notify());
    if (this.role !== "bar") return;
    cx.timer.after(100, cx => refresh(cx, this, false));
    cx.timer.every(15_000, cx => refresh(cx, this, false));
    // Countdowns in the bar move once a minute; nothing else needs a timer.
    cx.timer.every(60_000, cx => { if (countdowns() && !collapsed()) cx.notify(); });
  }

  async close() {
    for (const state of states.values()) if (state.running?.owner === this) state.running = null;
  }

  /** By the bar's own width: 0 full · 1 no countdowns · 2 no meters · 3 short names, no window
   *  labels, services without data left out. What is left out stays in the tooltip and popup. */
  density() {
    const width = this.width ?? Infinity;
    return width < 520 ? 3 : width < 640 ? 2 : width < 900 ? 1 : 0;
  }

  chip(t, service) {
    const { state, windows, stale, running } = view(service);
    const density = this.density();
    const chip = Button.new(`kb-usage-${service.id}`).h(22).px(6).gap(6).flex_none().flex().items_center()
      .rounded(4).cursor_pointer().hover(s => s.bg(t.hover))
      .tooltip(tooltip(service)).accessibility_label(tooltip(service))
      .on_mouse_down("left", event => { this.pressedAt = event.position; })
      // Open above the bottom bar, so the bar it explains stays visible.
      .on_click(() => openOverlay({ mod: "usage-bar", kind: "popup", width: DETAILS.width, height: DETAILS.height, props: { role: "details" },
        ...(this.pressedAt && { at: { x: Math.max(8, this.pressedAt.x - 40), y: Math.max(8, this.pressedAt.y - DETAILS.height - 16) } }) }))
      .child(div().flex_none().text_color(stale ? t.dim : t.muted).child(density >= 3 ? service.short : service.name));
    if (!windows.length) {
      const failed = FAILED.includes(state?.status);
      return chip.child(div().flex_none().text_color(failed ? t.error ?? t.blocked : t.dim)
        .child(state?.status === "loading" && running ? tx("usage.status.checking") : statusText(state?.status)));
    }
    windows.forEach((quota, index) => {
      if (index) chip.child(div().flex_none().text_color(t.dim).child("·"));
      chip.when(density < 3, el => el.child(div().flex_none().text_color(t.dim).child(fmt.window(quota.minutes))))
        .when(density < 2, el => el.child(meter(t, quota.usedPercent)))
        .child(div().flex_none().text_color(stale ? t.blocked ?? t.muted : t.foreground).child(`${fmt.percent(quota.usedPercent)}${stale ? "*" : ""}`));
      if (countdowns() && density < 1 && quota.resetsAt) chip.child(div().flex_none().text_color(t.dim).child(`(${remaining(quota.resetsAt)})`));
    });
    return chip;
  }

  bar(cx) {
    const t = theme();
    const folded = collapsed();
    const running = shown().some(service => view(service).running);
    const lastSuccess = Math.max(0, ...shown().map(service => view(service).usage?.at ?? 0));
    const toggle = icon(t, "kb-usage-toggle", `mods/workspace-chrome/${folded ? "chevron-right" : "chevron-left"}.svg`,
      tx(folded ? "usage.expand" : "usage.collapse"),
      cx => { setSetting("collapsed", !folded); if (folded) refresh(cx, this, false); cx.notify(); });
    const row = h_flex().id("koboolean-usage").size_full().min_w(0).items_center().gap(2).pl(4).pr(6)
      .on_size_change((size, cx) => {
        const width = Math.round(size.width);
        if (width !== this.width) { this.width = width; cx.notify(); }
      })
      .bg(t.chrome).border_t(1).border_color(t.border).text_size(11.5).overflow_hidden()
      .child(toggle);
    if (folded) return row.child(div().text_size(11).text_color(t.dim).child(tx("usage.folded")));
    return row
      .child(h_flex().id("kb-usage-services").flex_shrink(1).min_w(0).items_center().gap(2).overflow_x_scroll()
        .children(shown().filter(service => this.density() < 3 || view(service).windows.length).map(service => this.chip(t, service)))
        .when(shown().length === 0, el => el.child(div().px(6).text_color(t.dim).child(tx("usage.noServices")))))
      .child(icon(t, "kb-usage-refresh", running ? "mods/workspace-chrome/spinner.svg" : "mods/usage-bar/icons/refresh.svg",
        [tx(running ? "usage.refresh.running" : "usage.refresh.all"), tx("usage.refresh.how"), tx("usage.refresh.noModel"),
          lastSuccess ? tx("usage.lastUpdated", { time: fmt.time(lastSuccess) }) : tx("usage.refresh.never")].join("\n"),
        cx => refresh(cx, this, true), { spin: running }));
  }

  details(cx) {
    const t = theme();
    const hidden = hiddenIds();
    const body = v_flex().id("kb-usage-details").size_full().p(12).gap(10).bg(t.popover ?? t.chrome)
      .text_size(12).text_color(t.foreground).overflow_y_scrollbar()
      .child(h_flex().items_center().justify_between()
        .child(div().font_semibold().text_size(13.5).child(tx("usage.title")))
        .child(h_flex().gap(4)
          .child(icon(t, "kb-usage-details-refresh", shown().some(s => view(s).running) ? "mods/workspace-chrome/spinner.svg" : "mods/usage-bar/icons/refresh.svg",
            tx("usage.refresh.shown"), cx => refresh(cx, this, true), { spin: shown().some(s => view(s).running) }))
          .child(icon(t, "kb-usage-details-close", "mods/workspace-chrome/x.svg", tx("common.close"), () => closeOverlay(props().overlay)))));
    for (const service of services) {
      const { state, usage, windows, stale, running } = view(service);
      const on = !hidden.includes(service.id);
      const block = v_flex().gap(5).pb(8).border_b(1).border_color(t.border)
        .child(h_flex().items_center().gap(8)
          .child(Button.new(`kb-usage-show-${service.id}`).size(16).flex_none().flex().items_center().justify_center()
            .rounded(3).border(1).border_color(on ? t.accent : t.border).bg(on ? t.selected : "#00000000").cursor_pointer()
            .tooltip(tx(on ? "usage.show.hide" : "usage.show.show")).accessibility_label(tx("usage.show", { service: service.name }))
            .on_click((_e, cx) => {
              setSetting("hidden", on ? [...hidden, service.id] : hidden.filter(id => id !== service.id));
              if (!on) cx.spawn(cx => collect(service, states.get(service.id), cx, this, true));
              cx.notify();
            })
            .when(on, el => el.child(svg("mods/workspace-chrome/check.svg").size(11))))
          .child(div().flex_1().font_semibold().child(service.name))
          .child(div().text_size(11).text_color(running ? t.accent : FAILED.includes(state?.status) ? t.error ?? t.blocked : t.dim)
            .child(running ? tx("usage.refresh.running") : statusText(state?.status)))
          .child(icon(t, `kb-usage-refresh-${service.id}`, running ? "mods/workspace-chrome/spinner.svg" : "mods/usage-bar/icons/refresh.svg",
            tx(service.cacheOnly ? "usage.refresh.reread" : "usage.refresh.service", { service: service.name }), cx => cx.spawn(cx => collect(service, states.get(service.id), cx, this, true)), { spin: running })));
      for (const quota of windows) {
        block.child(h_flex().items_center().gap(8)
          .child(div().w(36).flex_none().text_color(t.muted).child(fmt.window(quota.minutes)))
          .child(meter(t, quota.usedPercent, 150))
          .child(div().w(40).flex_none().text_color(stale ? t.blocked ?? t.foreground : t.foreground).child(`${fmt.percent(quota.usedPercent)}${stale ? "*" : ""}`))
          .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim)
            .child(quota.resetsAt ? tx("usage.resetsIn", { remaining: remaining(quota.resetsAt) }) : tx("usage.noReset"))));
      }
      const note = reason(service, state?.status) ?? (!windows.length && detail(service));
      if (note) block.child(div().text_size(11).text_color(t.dim).child(note));
      const command = fix(service, state?.status);
      if (command) {
        const copied = this.copied === command;
        block.child(h_flex().items_center().gap(6)
          .child(div().flex_1().min_w(0).px(6).py(3).rounded(4).bg(t.border).text_size(11).text_color(t.foreground).child(command))
          .child(Button.new(`kb-usage-copy-${service.id}`).h(22).px(8).flex_none().flex().items_center().rounded(4).cursor_pointer()
            .border(1).border_color(copied ? t.accent : t.border).text_size(11).text_color(copied ? t.accent : t.muted)
            .hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip(tx("usage.copy.how")).accessibility_label(tx("usage.copy"))
            .on_click((_e, cx) => {
              cx.stop_propagation?.();
              cx.write_to_clipboard(command);
              this.copied = command;
              cx.notify();
              cx.timer.after(2_000, cx => { if (this.copied === command) { this.copied = null; cx.notify(); } });
            })
            .child(tx(copied ? "usage.copied" : "usage.copy"))));
      }
      block.child(div().text_size(10.5).text_color(t.dim).child([
        usage ? received(service, usage, stale).replace("\n", " · ")
          : tx(service.cacheOnly ? "usage.nothingReceived" : "usage.noSuccess"),
        state?.attempted && tx(service.cacheOnly ? "usage.lastCheckedReread" : "usage.lastChecked", { time: fmt.time(state.attempted, { seconds: true }) }),
      ].filter(Boolean).join(" · ")));
      body.child(block);
    }
    return body.child(Button.new("kb-usage-countdowns").h_flex().items_center().gap(8).cursor_pointer()
      .accessibility_label(tx("usage.showRemaining"))
      .on_click((_e, cx) => { setSetting("countdowns", !countdowns()); cx.notify(); })
      .child(div().size(14).flex_none().flex().items_center().justify_center().rounded(3).border(1)
        .border_color(countdowns() ? t.accent : t.border).bg(countdowns() ? t.selected : "#00000000")
        .when(countdowns(), el => el.child(svg("mods/workspace-chrome/check.svg").size(10))))
      .child(div().text_size(11.5).text_color(t.muted).child(tx("usage.showRemaining"))))
      .child(languageRow(t))
      .child(div().text_size(10.5).text_color(t.dim).child(tx("usage.schedule")));
  }

  render(cx) {
    return this.role === "details" ? this.details(cx) : this.bar(cx);
  }
}
