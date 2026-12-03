import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { appHome, checking, exec, theme, window as appWindow } from "herdr";

const services = [
  { id: "claude", name: "Claude Code", interval: 60_000, detail: "Claude Code 상태 줄의 5시간·7일 데이터" },
  { id: "codex", name: "Codex", interval: 300_000, detail: "Codex App Server · ChatGPT 계정 제한" },
  { id: "gemini", name: "Gemini CLI", interval: 600_000, detail: "모델·세션 통계는 Gemini CLI의 /stats model에서 확인" },
];
const states = new Map();
const labels = {
  loading: "조회 중", missing: "CLI 미설치", auth: "인증 필요", unsupported: "조회 미지원",
  timeout: "시간 초과", error: "일시적 조회 실패", "no-data": "데이터 없음",
};
const duration = minutes => minutes === 10080 ? "7일" : minutes % 60 === 0 ? `${minutes / 60}시간` : `${minutes}분`;
const localTime = ms => new Date(ms).toLocaleString();
const cacheKey = id => `koboolean-usage:v1:${id}`;

function readCache(id) {
  try {
    const cache = JSON.parse(localStorage.getItem(cacheKey(id)));
    return Number.isSafeInteger(cache?.at) && Array.isArray(cache?.windows) &&
      cache.windows.every(window => Number.isFinite(window?.usedPercent) &&
        Number.isSafeInteger(window?.minutes)) ? cache : null;
  } catch { return null; }
}

async function collect(service, state, cx) {
  if (state.running || Date.now() < state.next) return;
  state.running = true;
  state.attempted = Date.now();
  cx.notify();
  try {
    const command = await exec("node", [`${appHome()}/mods/usage-bar/collect.mjs`, service.id], { timeout: 14000 });
    if (command.code !== 0) throw new Error();
    const data = JSON.parse(command.stdout);
    state.status = data.status;
    if (data.status === "ok" && data.windows?.length) {
      state.success = { at: data.at, windows: data.windows };
      localStorage.setItem(cacheKey(service.id), JSON.stringify(state.success));
    } else if (["auth", "unsupported", "missing", "no-data"].includes(data.status)) {
      state.success = null;
      localStorage.removeItem(cacheKey(service.id));
    }
  } catch { state.status = "error"; }
  finally {
    const failed = ["error", "timeout"].includes(state.status);
    state.failures = failed ? state.failures + 1 : 0;
    state.next = Date.now() + service.interval * Math.min(8, 2 ** state.failures);
    state.running = false;
    cx.notify();
  }
}

export default class KobooleanUsage extends View {
  init(_props, cx) {
    if (checking()) return;
    for (const service of services) {
      if (!states.has(service.id)) states.set(service.id, {
        running: false, next: 0, failures: 0, status: "loading", success: readCache(service.id),
      });
    }
    const refresh = cx => {
      if (!appWindow()?.visible) return;
      for (const service of services) cx.spawn(cx => collect(service, states.get(service.id), cx));
    };
    cx.timer.after(100, refresh);
    cx.timer.every(15000, refresh);
  }

  render() {
    const t = theme();
    return h_flex().id("koboolean-usage").size_full().items_center().gap(8).px(6).overflow_hidden()
      .children(services.map(service => {
        const state = states.get(service.id);
        const now = Date.now();
        const windows = state?.success?.windows.filter(quota => !quota.resetsAt || quota.resetsAt * 1000 > now) ?? [];
        const stale = windows.length && (state.status !== "ok" || now - state.success.at > service.interval * 2);
        const summary = windows.length
          ? windows.map(quota => `${duration(quota.minutes)} ${Math.round(quota.usedPercent)}%`).join(" · ")
          : state?.running ? "조회 중" : "N/A";
        const detail = [
          service.name, service.detail,
          ...(windows.length ? windows.map(quota => `${duration(quota.minutes)} 사용 ${quota.usedPercent}% · 초기화 ${quota.resetsAt ? localTime(quota.resetsAt * 1000) : "N/A"}`) : []),
          state?.success && `마지막 성공 ${localTime(state.success.at)}`,
          state?.attempted && `조회 시도 ${localTime(state.attempted)}`,
          stale && "오래된 캐시", labels[state?.status] ?? (windows.length ? "정상" : "데이터 없음"),
          service.id === "claude" && !windows.length && "상태 줄 연동 후 실제 세션 데이터가 필요합니다.",
        ].filter(Boolean).join("\n");
        return div().id(`kb-usage-${service.id}`).min_w(0).truncate()
          .text_size(11).text_color(stale ? t.muted : t.foreground)
          .tooltip(detail).accessibility_label(detail)
          .child(`${service.name} ${summary}${stale ? " *" : ""}`);
      }));
  }
}
