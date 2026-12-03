import { View, div, svg } from "gpui-kit";
import { Button, h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, openOverlay, props, setShared, shared, theme, window as appWindow } from "herdr";

// Toolkit's own Usage Bar (MIT). One bottom-bar row: [collapse] [Claude Code] [Codex] [Gemini CLI] [refresh].
// Each service is collected on its own by collect.mjs; a slow or failing one never holds another.
const services = [
  { id: "claude", name: "Claude Code", short: "Claude", interval: 60_000, staleAfter: 15 * 60_000, cacheOnly: true,
    detail: "Claude Code가 응답할 때 statusLine으로 전달한 계정 5시간·7일 한도 (공식 조회 경로)" },
  { id: "codex", name: "Codex", short: "Codex", interval: 300_000, detail: "Codex App Server · ChatGPT 계정 제한" },
  { id: "gemini", name: "Gemini CLI", short: "Gemini", interval: 600_000, detail: "할당량 조회 API 미지원 · /stats model에서 확인" },
];
const states = new Map();
const labels = {
  loading: "조회 전", missing: "미설치", auth: "인증 필요", unsupported: "조회 미지원", link: "연동 필요",
  waiting: "데이터 수신 대기", timeout: "시간 초과", error: "조회 실패", "no-data": "데이터 없음", ok: "정상",
};
const reasons = {
  claude: {
    link: "Claude Code는 statusLine 명령에만 한도를 전달합니다. 터미널에서 ./install.sh install claude-statusline 을 실행하면 연동됩니다 (기존 statusLine은 유지).",
    waiting: "연동되었습니다. Claude Code가 다음 응답을 마치면 값이 들어옵니다 (Pro·Max 구독 세션만 제공).",
    unsupported: "claude.ai 구독 로그인에서만 한도가 제공됩니다.",
  },
  gemini: { unsupported: "Gemini CLI는 사용 한도 조회 명령을 제공하지 않습니다." },
};
const duration = minutes => minutes === 10080 ? "7일" : minutes % 60 === 0 ? `${minutes / 60}시간` : `${minutes}분`;
// Own formatting: the Mod runtime's Intl falls back to en-US ("PM"). 24-hour, local time zone.
const two = n => String(n).padStart(2, "0");
const clock = ms => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`; };
const stamp = ms => { const d = new Date(ms); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${two(d.getHours())}:${two(d.getMinutes())}`; };
function remaining(seconds) {
  const left = Math.max(0, Math.round((seconds * 1000 - Date.now()) / 60_000));
  const days = Math.floor(left / 1440), hours = Math.floor(left % 1440 / 60), minutes = left % 60;
  return days ? `${days}일 ${hours}시간` : hours ? `${hours}시간 ${minutes}분` : `${minutes}분`;
}
const KEY = name => `koboolean-usage:v1:${name}`;
function readJson(name, fallback) {
  try { const value = JSON.parse(localStorage.getItem(KEY(name))); return value ?? fallback; } catch { return fallback; }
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
  const cache = readJson(id, null);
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
const DETAILS = { width: 360, height: 392 };
const busy = state => Boolean(state.running) && Date.now() - state.running.at < RUN_STALE;

async function collect(service, state, cx, owner, manual = false) {
  if (busy(state)) return;
  if (manual ? Date.now() - (state.attempted ?? 0) < MANUAL_GAP : Date.now() < state.next) return;
  const run = { owner, at: Date.now() };
  state.running = run;
  state.attempted = run.at;
  cx.notify();
  try {
    const command = await exec("node", [`${appHome()}/mods/usage-bar/collect.mjs`, service.id], { timeout: EXEC_TIMEOUT });
    if (state.running !== run) return;
    if (command.code !== 0) throw new Error();
    const data = JSON.parse(command.stdout);
    state.status = data.status;
    state.checked = Date.now();
    if (data.status === "ok" && data.windows?.length) {
      state.success = { at: data.at, windows: data.windows };
      writeJson(service.id, state.success);
    } else if (["auth", "unsupported", "missing", "no-data", "link"].includes(data.status)) {
      state.success = null;
      localStorage.removeItem(KEY(service.id));
    }
  } catch { if (state.running === run) { state.status = "error"; state.checked = Date.now(); } }
  finally {
    // A newer run took over after this one expired or its copy closed: leave its state alone.
    if (state.running === run) {
      const failed = ["error", "timeout"].includes(state.status);
      state.failures = failed ? state.failures + 1 : 0;
      state.next = Date.now() + service.interval * Math.min(8, 2 ** state.failures);
      state.running = null;
    }
    cx.notify();
  }
}

function refresh(cx, owner, manual) {
  if (!manual && (!appWindow()?.visible || collapsed())) return;
  for (const service of shown()) cx.spawn(cx => collect(service, states.get(service.id), cx, owner, manual));
}

function usageColor(t, used) {
  return used >= 90 ? t.blocked ?? t.error : used >= 70 ? t.working ?? t.accent : t.accent;
}

function view(service) {
  const state = states.get(service.id);
  const now = Date.now();
  const windows = state?.success?.windows.filter(quota => !quota.resetsAt || quota.resetsAt * 1000 > now) ?? [];
  const stale = windows.length > 0 && (state.status !== "ok" || now - state.success.at > (service.staleAfter ?? service.interval * 2));
  return { state, windows, stale, running: Boolean(state && busy(state)) };
}

function tooltip(service) {
  const { state, windows, stale, running } = view(service);
  return [
    service.name, service.detail,
    ...windows.map(quota => `${duration(quota.minutes)} 사용 ${Math.round(quota.usedPercent)}% · ` +
      (quota.resetsAt ? `${remaining(quota.resetsAt)} 후 초기화 (${stamp(quota.resetsAt * 1000)})` : "초기화 시각 없음")),
    running ? "조회 중…" : `상태: ${labels[state?.status] ?? "조회 전"}`,
    reasons[service.id]?.[state?.status],
    stale && "이전 데이터",
    state?.success && (service.cacheOnly ? `마지막 수신 ${stamp(state.success.at)}` : `마지막 성공 ${stamp(state.success.at)}`),
    state?.attempted && (service.cacheOnly ? `마지막 확인 ${clock(state.attempted)} (수신 값 다시 읽기)` : `마지막 조회 ${clock(state.attempted)}`),
    "클릭: 상세 보기",
  ].filter(Boolean).join("\n");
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
    const { state, windows, stale } = view(service);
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
      const failed = ["error", "timeout"].includes(state?.status);
      return chip.child(div().flex_none().text_color(failed ? t.error ?? t.blocked : t.dim)
        .child(state?.status === "loading" && view(service).running ? "조회 중" : labels[state?.status] ?? "N/A"));
    }
    windows.forEach((quota, index) => {
      if (index) chip.child(div().flex_none().text_color(t.dim).child("·"));
      chip.when(density < 3, el => el.child(div().flex_none().text_color(t.dim).child(duration(quota.minutes))))
        .when(density < 2, el => el.child(meter(t, quota.usedPercent)))
        .child(div().flex_none().text_color(stale ? t.muted : t.foreground).child(`${Math.round(quota.usedPercent)}%${stale ? "*" : ""}`));
      if (countdowns() && density < 1 && quota.resetsAt) chip.child(div().flex_none().text_color(t.dim).child(`(${remaining(quota.resetsAt)})`));
    });
    return chip;
  }

  bar(cx) {
    const t = theme();
    const folded = collapsed();
    const running = shown().some(service => view(service).running);
    const lastSuccess = Math.max(0, ...shown().map(service => view(service).state?.success?.at ?? 0));
    const toggle = icon(t, "kb-usage-toggle", `mods/workspace-chrome/${folded ? "chevron-right" : "chevron-left"}.svg`,
      folded ? "사용량 표시 펼치기" : "사용량 표시 접기 (접는 동안 자동 갱신 일시 중지)",
      cx => { setSetting("collapsed", !folded); if (folded) refresh(cx, this, false); cx.notify(); });
    const row = h_flex().id("koboolean-usage").size_full().min_w(0).items_center().gap(2).pl(4).pr(6)
      .on_size_change((size, cx) => {
        const width = Math.round(size.width);
        if (width !== this.width) { this.width = width; cx.notify(); }
      })
      .bg(t.chrome).border_t(1).border_color(t.border).text_size(11.5).overflow_hidden()
      .child(toggle);
    if (folded) return row.child(div().text_size(11).text_color(t.dim).child("사용량"));
    return row
      .child(h_flex().id("kb-usage-services").flex_shrink(1).min_w(0).items_center().gap(2).overflow_x_scroll()
        .children(shown().filter(service => this.density() < 3 || view(service).windows.length).map(service => this.chip(t, service)))
        .when(shown().length === 0, el => el.child(div().px(6).text_color(t.dim).child("표시할 서비스 없음"))))
      .child(icon(t, "kb-usage-refresh", running ? "mods/workspace-chrome/spinner.svg" : "mods/usage-bar/icons/refresh.svg",
        [running ? "사용량 조회 중…" : "사용량 새로고침", "Codex·Gemini는 다시 조회하고, Claude Code는 마지막으로 받은 값을 다시 읽습니다.", "모델 요청은 보내지 않습니다.",
          lastSuccess ? `마지막 성공 ${clock(lastSuccess)}` : "아직 성공한 조회가 없습니다."].join("\n"),
        cx => refresh(cx, this, true), { spin: running }));
  }

  details(cx) {
    const t = theme();
    const hidden = hiddenIds();
    const body = v_flex().id("kb-usage-details").size_full().p(12).gap(10).bg(t.popover ?? t.chrome)
      .text_size(12).text_color(t.foreground).overflow_y_scrollbar()
      .child(h_flex().items_center().justify_between()
        .child(div().font_semibold().text_size(13.5).child("AI 사용량"))
        .child(h_flex().gap(4)
          .child(icon(t, "kb-usage-details-refresh", shown().some(s => view(s).running) ? "mods/workspace-chrome/spinner.svg" : "mods/usage-bar/icons/refresh.svg",
            "표시 중인 서비스 새로고침", cx => refresh(cx, this, true), { spin: shown().some(s => view(s).running) }))
          .child(icon(t, "kb-usage-details-close", "mods/workspace-chrome/x.svg", "닫기", () => closeOverlay(props().overlay)))));
    for (const service of services) {
      const { state, windows, stale, running } = view(service);
      const on = !hidden.includes(service.id);
      const block = v_flex().gap(5).pb(8).border_b(1).border_color(t.border)
        .child(h_flex().items_center().gap(8)
          .child(Button.new(`kb-usage-show-${service.id}`).size(16).flex_none().flex().items_center().justify_center()
            .rounded(3).border(1).border_color(on ? t.accent : t.border).bg(on ? t.selected : "#00000000").cursor_pointer()
            .tooltip(on ? "하단 막대에서 숨기기" : "하단 막대에 표시").accessibility_label(`${service.name} 표시`)
            .on_click((_e, cx) => {
              setSetting("hidden", on ? [...hidden, service.id] : hidden.filter(id => id !== service.id));
              if (!on) cx.spawn(cx => collect(service, states.get(service.id), cx, this, true));
              cx.notify();
            })
            .when(on, el => el.child(svg("mods/workspace-chrome/check.svg").size(11))))
          .child(div().flex_1().font_semibold().child(service.name))
          .child(div().text_size(11).text_color(running ? t.accent : ["error", "timeout"].includes(state?.status) ? t.error ?? t.blocked : t.dim)
            .child(running ? "조회 중…" : labels[state?.status] ?? "조회 전"))
          .child(icon(t, `kb-usage-refresh-${service.id}`, running ? "mods/workspace-chrome/spinner.svg" : "mods/usage-bar/icons/refresh.svg",
            service.cacheOnly ? `${service.name}: 마지막으로 받은 값 다시 읽기 (계정 조회나 모델 요청 없음)` : `${service.name}만 새로고침`, cx => cx.spawn(cx => collect(service, states.get(service.id), cx, this, true)), { spin: running })));
      for (const quota of windows) {
        block.child(h_flex().items_center().gap(8)
          .child(div().w(36).flex_none().text_color(t.muted).child(duration(quota.minutes)))
          .child(meter(t, quota.usedPercent, 150))
          .child(div().w(40).flex_none().child(`${Math.round(quota.usedPercent)}%${stale ? "*" : ""}`))
          .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim)
            .child(quota.resetsAt ? `${remaining(quota.resetsAt)} 후` : "초기화 정보 없음")));
      }
      const note = reasons[service.id]?.[state?.status] ?? (!windows.length && service.detail);
      if (note) block.child(div().text_size(11).text_color(t.dim).child(note));
      block.child(div().text_size(10.5).text_color(t.dim).child([
        state?.success ? `${service.cacheOnly ? "마지막 수신" : "마지막 성공"} ${stamp(state.success.at)}` : service.cacheOnly ? "수신한 값 없음" : "성공한 조회 없음",
        state?.attempted && `${service.cacheOnly ? "확인" : "조회"} ${clock(state.attempted)}`, stale && "이전 데이터",
      ].filter(Boolean).join(" · ")));
      body.child(block);
    }
    return body.child(Button.new("kb-usage-countdowns").h_flex().items_center().gap(8).cursor_pointer()
      .accessibility_label("막대에 초기화까지 남은 시간 표시")
      .on_click((_e, cx) => { setSetting("countdowns", !countdowns()); cx.notify(); })
      .child(div().size(14).flex_none().flex().items_center().justify_center().rounded(3).border(1)
        .border_color(countdowns() ? t.accent : t.border).bg(countdowns() ? t.selected : "#00000000")
        .when(countdowns(), el => el.child(svg("mods/workspace-chrome/check.svg").size(10))))
      .child(div().text_size(11.5).text_color(t.muted).child("막대에 초기화까지 남은 시간 표시")))
      .child(div().text_size(10.5).text_color(t.dim).child("자동 확인: Claude 1분 · Codex 5분 · Gemini 10분 간격, 접힌 동안과 창이 숨겨진 동안 중지. Claude 값은 Claude Code가 응답할 때 들어옵니다."));
  }

  render(cx) {
    return this.role === "details" ? this.details(cx) : this.bar(cx);
  }
}
