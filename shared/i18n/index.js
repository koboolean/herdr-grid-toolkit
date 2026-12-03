// Toolkit i18n: one small module shared by the installer and every Toolkit Mod.
//
// Herdr 0.1.18 has no locale or translation API for Mods, and a Mod can only import files inside
// its own folder (no JSON imports). So this folder is the single source: the installer copies it
// into each Mod as `i18n/`, and the installer imports it directly.
//
// Kept apart on purpose, so a future Herdr language API can replace one part without touching
// feature code:
//   - which language   resolveLanguage(value)            (policy: en | ko, English fallback)
//   - where it lives   createI18n({ read, write })        (storage is injected by the caller)
//   - what it says     translate(language, key, params)  (catalogs in ./locales)
//   - how values look  format.*                          (no Intl: the Mod runtime has no ko locale)

import en from "./locales/en.js";
import ko from "./locales/ko.js";

export const DEFAULT_LANGUAGE = "en";
/** Shown in their own language whatever is selected. */
export const LANGUAGES = Object.freeze({ en: "English", ko: "한국어" });
/** Herdr shared-state key every Toolkit Mod reads (one setting for the whole Toolkit). */
export const LANGUAGE_KEY = "koboolean-toolkit.language";
/** Terminal Grid's earlier key: honoured only when someone set it explicitly. */
export const LEGACY_LANGUAGE_KEYS = Object.freeze(["terminal-grid.lang"]);

export const CATALOGS = Object.freeze({ en, ko });

export function resolveLanguage(value) {
  return typeof value === "string" && Object.hasOwn(CATALOGS, value) ? value : DEFAULT_LANGUAGE;
}

function pick(entry, params) {
  if (entry && typeof entry === "object") {
    const count = Number(params?.count);
    // English plural rule; Korean catalogs use plain strings.
    return entry[count === 1 ? "one" : "other"] ?? entry.other;
  }
  return entry;
}

/** The text for `key`, from `language`, else English. A key no catalog has gives "" (never the key). */
export function translate(language, key, params = {}) {
  const text = pick(CATALOGS[resolveLanguage(language)][key], params) ?? pick(en[key], params);
  if (typeof text !== "string") return "";
  return text.replace(/\{(\w+)\}/g, (match, name) => (Object.hasOwn(params, name) ? String(params[name]) : match));
}

/** `read()` returns the stored language value (or undefined); `write(code)` stores one. */
export function createI18n({ read, write, legacy = () => undefined } = {}) {
  const language = () => {
    const stored = read?.();
    if (Object.hasOwn(CATALOGS, stored ?? "")) return stored;
    const old = legacy();
    return Object.hasOwn(CATALOGS, old ?? "") ? old : DEFAULT_LANGUAGE;
  };
  return {
    language,
    languages: LANGUAGES,
    setLanguage(code) {
      const next = resolveLanguage(code);
      if (next !== read?.()) write?.(next);
      return next;
    },
    t: (key, params) => translate(language(), key, params),
    format: bind(language),
  };
}

// ---- formatting ----------------------------------------------------------------------------------
// Local time zone (Date getters). Korean keeps the Toolkit's 24-hour clock; English uses 12-hour.

const two = (n) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const format = {
  time(language, ms, { seconds = false } = {}) {
    const d = new Date(ms);
    const s = seconds ? `:${two(d.getSeconds())}` : "";
    if (resolveLanguage(language) === "ko") return `${two(d.getHours())}:${two(d.getMinutes())}${s}`;
    const h = d.getHours() % 12 || 12;
    return `${h}:${two(d.getMinutes())}${s} ${d.getHours() < 12 ? "AM" : "PM"}`;
  },
  dateTime(language, ms) {
    const d = new Date(ms);
    const time = format.time(language, ms);
    return resolveLanguage(language) === "ko"
      ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${time}`
      : `${MONTHS[d.getMonth()]} ${d.getDate()}, ${time}`;
  },
  /** A whole number of minutes as the largest two units: "2h 15m" / "2시간 15분". */
  duration(language, minutes) {
    const left = Math.max(0, Math.round(minutes));
    const days = Math.floor(left / 1440), hours = Math.floor((left % 1440) / 60), mins = left % 60;
    const [d, h, m] = resolveLanguage(language) === "ko" ? ["일 ", "시간 ", "분"] : ["d ", "h ", "m"];
    if (days) return `${days}${d}${hours}${h}`.trim();
    if (hours) return `${hours}${h}${mins}${m}`.trim();
    return `${mins}${m}`.trim();
  },
  /** A usage window by its length: "5h" / "5시간", "7d" / "7일". */
  window(language, minutes) {
    const ko = resolveLanguage(language) === "ko";
    if (minutes % 1440 === 0) return `${minutes / 1440}${ko ? "일" : "d"}`;
    if (minutes % 60 === 0) return `${minutes / 60}${ko ? "시간" : "h"}`;
    return `${minutes}${ko ? "분" : "m"}`;
  },
  relative(language, ms, now = Date.now()) {
    const minutes = Math.max(0, Math.round((now - ms) / 60_000));
    if (minutes < 1) return translate(language, "time.justNow");
    if (minutes < 60) return translate(language, "time.minutesAgo", { count: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return translate(language, "time.hoursAgo", { count: hours });
    return translate(language, "time.daysAgo", { count: Math.round(hours / 24) });
  },
  percent(_language, value) {
    return `${Math.round(Number(value) || 0)}%`;
  },
};

function bind(language) {
  return Object.fromEntries(Object.entries(format).map(([name, fn]) => [name, (...args) => fn(language(), ...args)]));
}
