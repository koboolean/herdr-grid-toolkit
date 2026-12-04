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

import en from "./locales/en.js";
import ko from "./locales/ko.js";

export const DEFAULT_LANGUAGE = "en";
/** Shown in their own language whatever is selected. */
export const LANGUAGES = Object.freeze({ en: "English", ko: "한국어" });
/** Herdr shared-state key every Toolkit Mod reads (one setting for the whole Toolkit). */
export const LANGUAGE_KEY = "grid-toolkit.language";
/** The same setting under the product's earlier name: read while the new key has none, never removed
 *  (a copy of an earlier Mod may still be running until Herdr reloads it). */
export const EARLIER_LANGUAGE_KEY = "koboolean-toolkit.language";
/** Terminal Grid's earlier key: honoured only when someone set it explicitly. */
export const LEGACY_LANGUAGE_KEY = "terminal-grid.lang";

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
    /** Stores the language read from an earlier key under the current one, once: only while the
     *  current key has no valid value, so a language chosen since is never overwritten. */
    adopt() {
      if (Object.hasOwn(CATALOGS, read?.() ?? "")) return false;
      const old = legacy();
      if (!Object.hasOwn(CATALOGS, old ?? "")) return false;
      write?.(old);
      return true;
    },
  };
}
