#!/usr/bin/env node
// herdr-koboolean-toolkit installer. Node.js 18+.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  GRID_ID, LAYOUT, ROOT_ID, findNode,
} from "./features/terminal-grid/mods/terminal-grid/core.js";

import { GIT_LAYOUT, TOOLKIT_LAYOUT, STACK_ID, addRowMeter, buttonSide, toolkitBase, toolkitDesign, addGitPanels, addGitWidget, addToStatusRow, compactGridBar, hasGitPanels, installGrid, isIntegrated, removeFromStatusRow, removeGitPanels, removeGrid, unnestWindowDrag } from "./features/terminal-grid/mods/terminal-grid/integration.js";
import { STATUSLINE_MARKER, statusLineKind, windowsShell } from "./features/koboolean-usage/mods/usage-bar/protocol.mjs";
import { addBlock, removeBlock } from "./features/machine-login/mods/machine-login/login.js";
import { CATALOGS, DEFAULT_LANGUAGE, LANGUAGES, translate } from "./shared/i18n/index.js";

// Installer messages: English unless `--lang` says otherwise. This never changes the Toolkit's UI
// language (Herdr shared state), which people choose inside Herdr.
let language = DEFAULT_LANGUAGE;
export function setInstallerLanguage(code) {
  if (!Object.hasOwn(CATALOGS, code)) throw new Error(translate(language, "installer.error.unknownLanguage", { language: code, list: Object.keys(LANGUAGES).join(", ") }));
  language = code;
}
export const t = (key, params) => translate(language, key, params);
/** An error to show, translated: `code` names the catalog entry for errors raised elsewhere. */
const fail = (key, params) => new Error(t(key, params));

export const VERSION = "0.3.0";
const PROJECT = "herdr-koboolean-toolkit";
export const MIN_APP = "0.1.18";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHIPPED_LAYOUTS = ["main", "terminals", "win98"];
const LAYOUT_NAME = /^[a-zA-Z0-9_-]+$/;
/** Personal layouts `install --dock` gave a Usage Bar row (names checked again: the manifest is a file). */
const dockedLayouts = (manifest) => (manifest.features["usage-bar"]?.docked ?? []).filter((name) => LAYOUT_NAME.test(name));
/** The layouts a feature put its block in (`gitSlot`: git-tools, as manifests before 0.3.x said). */
const slotsOf = (entry) => [...new Set([...(entry?.slots ?? []), ...(entry?.gitSlot ? ["git-tools"] : [])])].filter((name) => LAYOUT_NAME.test(name));
// Written into mod folders by the app itself: never ours to copy or delete.
const APP_WRITTEN = new Set(["gpui-kit.d.ts", "herdr.d.ts", "jsconfig.json"]);

/** Mod files written per machine instead of copied: the repository's copy is only the default. */
const GENERATED = {
  "usage-bar": {
    "runtime.js": (kit) => `// Written by the ${PROJECT} installer for this machine. Run the installer's update to refresh it.\n`
      + `export const NODE = ${JSON.stringify(stableNode())};\n`
      + `export const INSTALLER = ${JSON.stringify(installerCommand(kit.source, kit.platform))};\n`,
  },
};

export const FEATURES = {
  "usage-bar": { mod: "usage-bar", source: "koboolean-usage" },
  "terminal-grid": { mod: "terminal-grid" },
  "git-tools": { mod: "terminal-grid" },
  "toolkit-layout": { mod: "terminal-grid" },
  "machine-login": { mod: "machine-login" },
};
/** What `all` installs: everything but the optional herdr-git integration (kept once installed). */
const CORE = ["usage-bar", "terminal-grid", "toolkit-layout", "machine-login"];
/** The layouts the Toolkit integrates with, by the feature that owns each. */
const LAYOUT_OF = { [GIT_LAYOUT]: GIT_LAYOUT, "toolkit-layout": TOOLKIT_LAYOUT };
const USAGE_SLOT = "tg-toolkit-usage";
/** The Toolkit layout's design (D18: the macOS git-tools look on every OS, `toolkitBase()`). */
const DESIGN = 18;
/** The features that are a Mod folder of their own. */
const MODS = ["usage-bar", "terminal-grid", "machine-login"];

// ---- small pure helpers --------------------------------------------------------------------

export function compareVersions(a, b) {
  const parts = (v) => String(v).match(/\d+/g)?.map(Number) ?? [];
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1;
  }
  return 0;
}

const text = (action) => (typeof action === "string" ? action : JSON.stringify(action));

/** Adds `wanted` to `keys` without taking a key the person already uses for something else.
 *  The grid's own section may shadow global keys (that is its purpose); a key already set
 *  inside that section to something else is left. Returns the added bindings for the manifest. */
export function mergeKeys(keys, wanted) {
  const out = structuredClone(keys ?? {}), added = [], lines = [];
  for (const [section, binds] of Object.entries(wanted)) {
    for (const [key, action] of Object.entries(binds)) {
      const now = out[section]?.[key];
      if (text(now) === text(action)) continue;
      const taken = now !== undefined ? section
        : section === "global" && out.terminal?.[key] !== undefined ? "terminal" : null;
      if (taken) {
        lines.push(`  ${t("installer.keys.taken", { key, action: text(out[taken][key]), section: taken })}`);
        continue;
      }
      (out[section] ??= {})[key] = action;
      added.push({ section, key, action });
    }
  }
  return { keys: out, added, lines };
}

/** Removes bindings this toolkit added, only where they still hold what it wrote. */
export function removeKeys(keys, added) {
  const out = structuredClone(keys ?? {});
  let removed = 0;
  for (const { section, key, action } of added ?? []) {
    if (out[section] && text(out[section][key]) === text(action)) {
      delete out[section][key];
      removed++;
      if (section !== "global" && section !== "terminal" && Object.keys(out[section]).length === 0) delete out[section];
    }
  }
  return { keys: out, removed };
}

/** Every layout block that shows `mod`: [{ layout, id }]. */
export function modReferences(layouts, mod) {
  const hits = [];
  const walk = (name, node) => {
    if (!node || typeof node !== "object") return;
    if (node.content?.mod === mod) hits.push({ layout: name, id: node.id ?? null });
    if (node.content?.pane?.header?.content?.mod === mod) hits.push({ layout: name, id: node.id ?? null });
    for (const child of [...(node.children ?? []), ...(node.floating ?? [])]) walk(name, child);
    if (node.header && typeof node.header === "object") walk(name, { content: node.header.content ?? node.header });
  };
  for (const [name, tree] of Object.entries(layouts)) walk(name, tree);
  return hits;
}

/** `tree` (a personal layout) with a Usage Bar row under everything else. Root-only fields
 *  stay on the root. Null when it already shows the bar. */
export function dockUsage(tree) {
  if (modReferences({ x: tree }, "usage-bar").length) return null;
  const next = structuredClone(tree);
  const bar = { id: "usage-bar", type: "block", size: { px: 28 }, content: { mod: "usage-bar" } };
  if (next.type === "column") {
    next.children = [...(next.children ?? []), bar];
    return next;
  }
  const inner = { id: `${next.id ?? "root"}-body`, type: next.type };
  for (const field of ["children", "content", "gap", "divider", "resizable", "padding", "active", "header"]) {
    if (next[field] !== undefined) { inner[field] = next[field]; delete next[field]; }
  }
  next.type = "column";
  next.children = [inner, bar];
  return next;
}

/** `tree` without the Usage Bar row `dockUsage` added, unwrapped again when dockUsage wrapped it.
 *  Null when there is no such row. */
export function undockUsage(tree) {
  const at = (tree.children ?? []).findIndex((child) => child.id === "usage-bar" && child.content?.mod === "usage-bar");
  if (at < 0) return null;
  const next = structuredClone(tree);
  next.children.splice(at, 1);
  const [inner] = next.children;
  if (next.children.length === 1 && inner.id === `${next.id ?? "root"}-body`) {
    delete next.children;
    const { id: _id, ...fields } = inner;
    Object.assign(next, fields);
  }
  return next;
}

/** Layout `tree` with a Usage Bar slot: in herdr-git's `status-row` (layouts from Herdr 0.1.18),
 *  else in the Toolkit's bottom row (sheet layouts). Null when the layout already shows a Usage Bar
 *  anywhere (a `--dock` row included: one bar per layout) or has no place for one. */
export function usageSlot(tree) {
  if (modReferences({ x: tree }, "usage-bar").length) return null;
  if (findNode(tree, USAGE_SLOT)) throw fail("installer.error.usageIdConflict");
  const next = structuredClone(tree);
  const block = { id: USAGE_SLOT, type: "block", size: { weight: 1.35 }, content: { mod: "usage-bar" } };
  const row = findNode(next, "status-row");
  if (row?.type === "row") { row.children.unshift(block); return next; }
  return addToStatusRow(next, block, { first: true }) ? next : null;
}

/** `tree` without the Usage Bar slot `usageSlot` added (null when there is none). */
export function removeUsageSlot(tree) {
  const next = structuredClone(tree);
  const row = findNode(next, "status-row");
  const before = JSON.stringify(next);
  if (row?.children) row.children = row.children.filter((child) => child.id !== USAGE_SLOT || child.content?.mod !== "usage-bar");
  removeFromStatusRow(next, USAGE_SLOT);
  return JSON.stringify(next) === before ? null : next;
}

/** The structure of a layout, without what clicks change (sizes, shown/hidden, the stack child,
 *  looks): what the Toolkit layout was built as, to tell a hand edit apart before deleting it.
 *  Herdr writes a layout back after `layout.set` (the Grid bar does that) with its own key order and
 *  f32 numbers (`0.15` -> `0.15000000596046448`), so contents are compared in that form. `raw`: the
 *  form manifests recorded before that (0.3.0 as first released). */
export function shapeKey(tree, { raw = false } = {}) {
  const canon = (value) => raw ? value : Array.isArray(value) ? value.map(canon)
    : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, canon(value[key])]))
    : typeof value === "number" ? Math.fround(value) : value;
  const walk = (node) => [node.id ?? null, node.type ?? null, canon(node.content ?? null), (node.children ?? []).map(walk)];
  return crypto.createHash("sha256").update(JSON.stringify(walk(tree))).digest("hex").slice(0, 16);
}

/** The Toolkit layout as built: `tree` without herdr-git's panels (`git`: what was recorded when they
 *  went in), the Grid, the Usage Bar slot and the Machine Login block. */
function bareToolkit(tree, git) {
  let bare = (git && removeGitPanels(tree, git)) || tree;
  bare = isIntegrated(bare) ? removeGrid(bare, TOOLKIT_LAYOUT) : bare;
  bare = removeUsageSlot(bare) ?? bare;
  return removeBlock(bare) ?? bare;
}

/** True when the Toolkit layout `tree` is still as the installer built it (`own`: its manifest entry),
 *  apart from what clicks change: hand edits make it the person's own. `main`: Herdr's main layout, for
 *  manifests that recorded a raw shape. */
function ownToolkit(tree, own, main) {
  try {
    const bare = bareToolkit(tree, own.git);
    return shapeKey(bare) === own.shape || shapeKey(bare, { raw: true }) === own.shape
      // A manifest with a raw shape whose file Herdr has written back: judged against the `main`
      // it was built from, while that main is unchanged.
      || Boolean(main && shapeKey(main, { raw: true }) === own.shape && shapeKey(bare) === shapeKey(main));
  } catch { return false; }   // changed beyond reading
}

const sized = (node) => ({ ...(node?.size && { size: node.size }), ...(node && { hidden: Boolean(node.hidden) }) });
const ROOT_DESIGN = new Set(["id", "type", "children", "options", "cloned_from", ...Object.keys(toolkitBase())]);

/** D18, once per Toolkit layout: `built` (the new design, Grid in) given what the person set in `old`
 *  (the earlier sheet design): sidebar and side panel sizes and visibility, the Grid as it stands (its
 *  cells, sizes, the mode shown, the toolbar's saved font) and root fields Herdr or the Grid keep there
 *  (`font_size`, `link_handlers`...). The sheet's own options (Pane gaps) have no place in this design.
 *  Returns the tree and the Git panel's state, which goes back once herdr-git's panels are in. */
export function migrateToolkit(old, built) {
  const next = structuredClone(built);
  for (const [key, value] of Object.entries(old)) if (!ROOT_DESIGN.has(key)) next[key] = structuredClone(value);
  for (const id of ["sidebar", "panel"]) {
    const from = findNode(old, id), to = findNode(next, id);
    if (!from || !to) continue;
    if (from.size) to.size = structuredClone(from.size);
    if (from.hidden) to.hidden = true; else delete to.hidden;
  }
  const body = findNode(old, "panel-body"), toBody = findNode(next, "panel-body");
  if (body?.active && toBody?.children?.some((child) => child.id === body.active)) toBody.active = body.active;
  const grid = findNode(old, GRID_ID), stack = findNode(old, STACK_ID);
  const toStack = findNode(next, STACK_ID);
  if (grid && toStack) {
    toStack.children = toStack.children.map((child) => child.id === GRID_ID ? structuredClone(grid) : child);
    if (stack?.active) toStack.active = stack.active;
    const tabStack = findNode(old, "tg-tab-mode"), toTabs = findNode(next, "tg-tab-mode");
    if (tabStack?.active && toTabs?.children?.some((child) => child.id === tabStack.active)) toTabs.active = tabStack.active;
    const props = findNode(old, "tg-grid-toolbar")?.content?.props, toBar = findNode(next, "tg-grid-toolbar");
    if (props && toBar) toBar.content.props = { ...structuredClone(props), role: "controls" };
  }
  const log = findNode(old, "git-log");
  return { tree: next, gitLog: log ? { ...sized(log), ...(log.active && { active: log.active }) } : null };
}

// ---- files -------------------------------------------------------------------------------------

const hash = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 16);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const exists = (file) => fs.existsSync(file);

function writeWhole(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(temp, data);
  fs.renameSync(temp, file);
}
const writeJson = (file, value) => writeWhole(file, JSON.stringify(value, null, 2) + "\n");

function listFiles(dir, base = dir) {
  if (!exists(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "__pycache__") return [];
    if (entry.isDirectory()) return listFiles(full, base);
    const rel = path.relative(base, full).split(path.sep).join("/");
    return APP_WRITTEN.has(rel) || /\.test\.m?js$/.test(rel) ? [] : [rel];
  });
}

export function resolveHome(options = {}, env = process.env) {
  const fallback = path.join(os.homedir(), ".config", "herdr-app");
  const xdg = env.XDG_CONFIG_HOME && path.join(env.XDG_CONFIG_HOME, "herdr-app");
  const roaming = process.platform === "win32" && env.APPDATA && path.join(env.APPDATA, "herdr-app");
  return path.resolve(options.home ?? env.HERDR_APP_HOME ??
    (xdg || [fallback, roaming].find((candidate) => candidate && exists(path.join(candidate, "layouts"))) || fallback));
}


// ---- Claude Code statusLine link ------------------------------------------------------------------
// Claude.ai plan limits reach a program only through the statusLine command's stdin. Linking edits
// one key of the person's Claude Code settings, so it runs only when asked by name
// (`install claude-statusline`), keeps a unique backup each time, and wraps a statusLine that is
// already there instead of replacing it: that command still runs and still draws the line.

export const CLAUDE_LINK = STATUSLINE_MARKER;

export function claudeSettingsFile(env = process.env) {
  return path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "settings.json");
}

/** The statusLine command: absolute node and collect.mjs, quoted (spaces), forward slashes
 *  (Claude Code runs it through Git Bash or PowerShell on Windows, through sh elsewhere). */
export function claudeCommand(node, collect, powershell = false) {
  const slash = (p) => p.replace(/\\/g, "/");
  // PowerShell (Windows without Git Bash) runs a quoted path only after its call operator `&`,
  // which Git Bash and sh reject: the form follows the shell Claude Code will use.
  return `${powershell ? "& " : ""}"${slash(node)}" "${slash(collect)}" ${CLAUDE_LINK}`;
}

/** The installer as a command that works from any folder, for the Usage Bar's copy buttons:
 *  PowerShell on Windows, sh elsewhere. Single quotes, so nothing in the path is expanded. */
export function installerCommand(source, platform = process.platform) {
  if (platform === "win32") return `& '${path.win32.join(source, "install.ps1").replace(/'/g, "''")}'`;
  return `cd '${source.replace(/'/g, "'\\''")}' && ./install.sh`;
}

/** `node` as the shell finds it (a stable link such as /opt/homebrew/bin/node), not the versioned
 *  path the running process resolved to, which a package upgrade removes. */
export function stableNode(env = process.env, platform = process.platform, fallback = process.execPath) {
  const names = platform === "win32" ? ["node.exe", "node.cmd"] : ["node"];
  for (const dir of String(env.PATH ?? env.Path ?? "").split(path.delimiter).filter(Boolean)) {
    for (const name of names) {
      const candidate = path.join(dir, name);
      try { fs.accessSync(candidate, fs.constants.X_OK); if (fs.statSync(candidate).isFile()) return candidate; } catch { /* next */ }
    }
  }
  return fallback;
}

function writeJsonAtomic(file, value) {
  const text = JSON.stringify(value, null, 2) + "\n";
  const mode = exists(file) ? fs.statSync(file).mode & 0o777 : 0o600;
  const temporary = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(temporary, text, { mode, flag: "wx" });
  try { fs.chmodSync(temporary, mode); fs.renameSync(temporary, file); }
  finally { if (exists(temporary)) fs.rmSync(temporary, { force: true }); }
}

/** Local time as YYYYMMDD-HHMMSS, the name of a backup. */
function timestamp(now = new Date()) {
  const two = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
}

/** Runs a git-tools integration step; its coded errors come back in the installer's language. */
function localized(step) {
  try { return step(); }
  catch (error) { throw error.code ? Object.assign(fail(`installer.error.${error.code}`, error.params), { code: error.code }) : error; }
}

// ---- the installer -------------------------------------------------------------------------------

export class Toolkit {
  constructor({ home, source = HERE, app = true, force = false, keys = true, log = console.log, platform = process.platform } = {}) {
    Object.assign(this, { home, source, app, force, keys, log, platform });
    this.own = path.join(home, PROJECT);
    this.legacy = path.join(home, "herdr-toolkit");
    this.manifestFile = path.join(this.own, "manifest.json");
    this.backedUp = null;
  }

  manifest() {
    const file = exists(this.manifestFile) ? this.manifestFile : path.join(this.legacy, "manifest.json");
    const manifest = exists(file) ? readJson(file) : { version: VERSION, features: {}, backups: [] };
    for (const root of [this.legacy, this.own]) {
      const backupsDir = path.join(root, "backups");
      if (!exists(backupsDir)) continue;
      const backups = fs.readdirSync(backupsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && exists(path.join(backupsDir, entry.name, "layouts")))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((entry) => `${path.basename(root)}/backups/${entry.name}`);
      manifest.backups = [...new Set([...(manifest.backups ?? []), ...backups])];
    }
    return manifest;
  }
  saveManifest(manifest) { writeJson(this.manifestFile, { ...manifest, version: VERSION }); }

  claudePaths(env = process.env) {
    return {
      settings: claudeSettingsFile(env),
      wrap: path.join(this.own, "claude-statusline.json"),
      collect: path.join(this.home, "mods", "usage-bar", "collect.mjs"),
    };
  }

  /** none | toolkit | user | unsupported | missing (no Claude Code settings folder) | invalid */
  claudeLink(env = process.env) {
    const { settings } = this.claudePaths(env);
    if (!exists(path.dirname(settings))) return { kind: "missing", settings };
    if (!exists(settings)) return { kind: "none", settings, value: {} };
    let value;
    try { value = readJson(settings); } catch { return { kind: "invalid", settings }; }
    return { kind: statusLineKind(value), settings, value };
  }

  linkClaude({ env = process.env, node = stableNode(env) } = {}) {
    const paths = this.claudePaths(env);
    const state = this.claudeLink(env);
    if (state.kind === "missing") { this.log(`  ${t("installer.claude.skipped", { folder: path.dirname(paths.settings) })}`); return "skipped"; }
    if (state.kind === "invalid") throw fail("installer.claude.invalidJson", { path: paths.settings });
    if (state.kind === "unsupported") throw fail("installer.claude.unsupportedLine");
    if (!exists(paths.collect)) throw fail("installer.claude.needUsage");
    const powershell = this.platform === "win32" && windowsShell("", env, exists)[0] === "powershell.exe";
    const command = claudeCommand(node, paths.collect, powershell);
    const next = structuredClone(state.value);
    if (state.kind === "toolkit" && next.statusLine.command === command) { this.log(`  ${t("installer.claude.upToDate")}`); return "unchanged"; }
    const backup = this.claudeBackup(paths.settings);
    if (state.kind === "user") {
      // Keep the person's line: collect.mjs runs it with the same input and passes its output on.
      writeJsonAtomic(paths.wrap, { original: state.value.statusLine, settings: paths.settings, at: new Date().toISOString() });
      this.log(`  ${t("installer.claude.wrapping", { command: state.value.statusLine.command })}`);
    }
    next.statusLine = { ...(state.kind === "toolkit" ? next.statusLine : state.value.statusLine ?? {}), type: "command", command };
    writeJsonAtomic(paths.settings, next);
    this.log(`  ${t("installer.claude.linked", { backup: backup ?? t("installer.claude.noFile") })}`);
    return "linked";
  }

  unlinkClaude({ env = process.env } = {}) {
    const paths = this.claudePaths(env);
    const state = this.claudeLink(env);
    const wrapped = exists(paths.wrap) ? readJson(paths.wrap).original : null;
    if (state.kind !== "toolkit") {
      // The person changed it since: theirs now, nothing of ours to take out.
      if (exists(paths.wrap)) fs.rmSync(paths.wrap);
      if (state.kind !== "missing") this.log(`  ${t("installer.claude.notOurs")}`);
      return "untouched";
    }
    const backup = this.claudeBackup(paths.settings);
    const next = structuredClone(state.value);
    if (wrapped) next.statusLine = wrapped; else delete next.statusLine;
    writeJsonAtomic(paths.settings, next);
    if (exists(paths.wrap)) fs.rmSync(paths.wrap);
    this.log(`  ${t(wrapped ? "installer.claude.unlinkedRestored" : "installer.claude.unlinked", { backup })}`);
    return "unlinked";
  }

  claudeBackup(settings) {
    if (!exists(settings)) return null;
    const stamp = timestamp();
    const dir = path.join(this.own, "backups", "claude");
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    let file = path.join(dir, `settings-${stamp}.json`);
    for (let n = 2; exists(file); n++) file = path.join(dir, `settings-${stamp}-${n}.json`);
    fs.copyFileSync(settings, file, fs.constants.COPYFILE_EXCL);
    return file;
  }


  herdr(args) {
    if (!this.app) return { code: 127, out: "", err: "herdr-app not called (--no-app)" };
    const r = spawnSync("herdr-app", args, { timeout: 15000, encoding: "utf8", env: { ...process.env, HERDR_APP_HOME: this.home } });
    return { code: r.error?.code === "ENOENT" ? 127 : r.status ?? 1, out: r.stdout ?? "", err: r.error ? r.error.message : r.stderr ?? "" };
  }

  /** { version, running, layout } of the app this home belongs to; nulls when it can't be asked. */
  appState() {
    const v = this.herdr(["--version"]);
    const version = v.code === 0 ? v.out.match(/\d+\.\d+\.\d+/)?.[0] ?? null : null;
    const s = version ? this.herdr(["status"]) : { code: 1 };
    let layout = null;
    if (s.code === 0) { try { layout = JSON.parse(s.out).layout ?? null; } catch { /* not running */ } }
    const missingSocket = /No such file or directory|os error 2\b/.test(s.err ?? "");
    return { version, running: s.code === 0 ? true : missingSocket ? false : null, layout };
  }

  preflight() {
    if (!exists(this.home) || !exists(path.join(this.home, "layouts"))) {
      throw fail("installer.error.noHome", { home: this.home });
    }
    const state = this.appState();
    this.appVersion = state.version;
    if (!this.app) return state;
    if (!state.version) {
      if (!this.force) throw fail("installer.error.noHerdr");
      this.log(`  ${t("installer.warning.noHerdr")}`);
    } else if (compareVersions(state.version, MIN_APP) < 0) {
      if (!this.force) throw fail("installer.error.oldHerdr", { version: state.version, minimum: MIN_APP });
      this.log(`  ${t("installer.warning.oldHerdr", { version: state.version, minimum: MIN_APP })}`);
    } else {
      this.log(`  ${t("installer.herdrVersion", { version: state.version, minimum: MIN_APP })}`);
    }
    return state;
  }

  backup() {
    if (this.backedUp) return this.backedUp;
    const stamp = timestamp();
    let dir = path.join(this.own, "backups", stamp);
    for (let n = 2; exists(dir); n++) dir = path.join(this.own, "backups", `${stamp}-${n}`);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    fs.mkdirSync(path.join(dir, "layouts"), { mode: 0o700 });
    for (const name of ["keys.json", "settings.json", "shared.json"]) {
      if (exists(path.join(this.home, name))) fs.copyFileSync(path.join(this.home, name), path.join(dir, name));
    }
    for (const name of fs.readdirSync(path.join(this.home, "layouts"))) {
      if (name.endsWith(".json")) fs.copyFileSync(path.join(this.home, "layouts", name), path.join(dir, "layouts", name));
    }
    for (const mod of MODS) {
      const source = path.join(this.home, "mods", mod);
      if (exists(source)) {
        fs.cpSync(source, path.join(dir, "installed-mods", mod), { recursive: true, verbatimSymlinks: true });
      }
    }
    for (const root of [this.legacy, this.own]) {
      const file = path.join(root, "manifest.json");
      if (!exists(file)) continue;
      const target = path.join(dir, path.basename(root));
      fs.mkdirSync(target);
      fs.copyFileSync(file, path.join(target, "manifest.json"));
    }
    this.log(`  ${t("installer.backup", { path: dir })}`);
    return (this.backedUp = dir);
  }

  transaction(operation, { dock, restore = false } = {}) {
    const ownCreated = !exists(this.own);
    fs.mkdirSync(this.own, { recursive: true, mode: 0o700 });
    const lock = path.join(this.own, "install.lock");
    const fd = fs.openSync(lock, "wx", 0o600);
    this.backedUp = null;
    try {
      const manifest = this.manifest();
      const targets = new Set([this.manifestFile, path.join(this.home, "keys.json"),
        path.join(this.home, "settings.json"), path.join(this.home, "layouts", `${LAYOUT}.json`),
        path.join(this.home, "layouts", `${GIT_LAYOUT}.json`), path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`)]);
      if (dock && !LAYOUT_NAME.test(dock)) throw fail("installer.error.invalidLayout");
      if (dock) targets.add(path.join(this.home, "layouts", `${dock}.json`));
      for (const name of dockedLayouts(manifest)) targets.add(path.join(this.home, "layouts", `${name}.json`));
      if (restore) for (const name of Object.keys(this.layouts())) targets.add(path.join(this.home, "layouts", `${name}.json`));
      const i18n = listFiles(path.join(this.source, "shared", "i18n")).map((rel) => `i18n/${rel}`);
      for (const name of MODS) {
        const mod = FEATURES[name].mod;
        const source = path.join(this.source, "features", FEATURES[name].source ?? name, "mods", mod);
        for (const file of [...listFiles(source), ...i18n, ...Object.keys(manifest.features[name]?.files ?? {})]) {
          if (file.split("/").includes("..") || path.isAbsolute(file)) throw fail("installer.error.invalidManifest");
          targets.add(path.join(this.home, "mods", mod, file));
        }
      }
      const before = new Map([...targets].map((file) => [file, exists(file) ? fs.readFileSync(file) : null]));
      // Folders a failed run created for those files go too, deepest first; earlier ones stay.
      const created = new Set();
      for (const file of targets) {
        for (let dir = path.dirname(file); dir.startsWith(this.home + path.sep) && !exists(dir); dir = path.dirname(dir)) created.add(dir);
      }
      try {
        return operation();
      } catch (error) {
        for (const [file, data] of before) {
          const current = exists(file) ? fs.readFileSync(file) : null;
          if (data === null && current !== null) fs.rmSync(file);
          if (data !== null && !current?.equals(data)) writeWhole(file, data);
        }
        for (const dir of [...created].sort((a, b) => b.length - a.length)) {
          if (exists(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
        }
        throw error;
      }
    } finally {
      fs.closeSync(fd);
      fs.rmSync(lock);
      // Only the lock was in it: a run that changed nothing leaves no folder of ours behind.
      if (ownCreated && !fs.readdirSync(this.own).length) fs.rmdirSync(this.own);
    }
  }

  /** Writes layouts/koboolean-toolkit.json in the Toolkit's own design (D18, `toolkitBase()`), once:
   *  later updates keep it as it is unless `rebuild`. Never switches to it. A layout of the earlier
   *  design (a copy of Herdr's sheet `main`) that is still as built moves to this design once, keeping
   *  what the person set (`migrateToolkit`); one edited by hand is left as it is and reported. */
  toolkitLayout(manifest, { rebuild = false } = {}) {
    const file = path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`);
    const entry = manifest.features["toolkit-layout"];
    if (exists(file) && !entry) throw fail("installer.error.notOurLayout", { layout: TOOLKIT_LAYOUT });
    if (exists(file) && !rebuild) return this.migrateToolkit(manifest, file);
    if (exists(file)) {
      const state = this.appState();
      if (state.running && state.layout === TOOLKIT_LAYOUT) throw fail("installer.error.layoutActive", { layout: TOOLKIT_LAYOUT });
    }
    const base = toolkitBase();
    const tree = localized(() => installGrid(base, TOOLKIT_LAYOUT, { side: buttonSide(this.platform) }));
    const backup = this.backup();
    writeJson(file, tree);
    const own = (manifest.features["toolkit-layout"] ??= { keys: [] });
    Object.assign(own, { herdr: this.appVersion ?? null, base: "toolkit", design: DESIGN, shape: shapeKey(base) });
    delete own.git;
    this.unslot(manifest);
    this.log(`  ${t(rebuild && entry ? "installer.layout.rebuilt" : "installer.layout.created", { layout: TOOLKIT_LAYOUT, backup })}`);
  }

  /** The Usage Bar and Machine Login slots of the Toolkit layout forgotten: they go in again below. */
  unslot(manifest) {
    for (const name of ["usage-bar", "machine-login"]) {
      const slots = manifest.features[name]?.slots;
      if (slots) manifest.features[name].slots = slots.filter((layout) => layout !== TOOLKIT_LAYOUT);
    }
  }

  /** D18: the Toolkit layout of the earlier design into this one, once (explicitly approved for D18
   *  only; later designs never rebuild a person's layout on update). Backed up first; any failure,
   *  here or in Herdr loading the result, puts every file back (`transaction`). */
  migrateToolkit(manifest, file) {
    const own = manifest.features["toolkit-layout"];
    const old = readJson(file);
    if (toolkitDesign(old)) {
      if (own.design !== DESIGN) own.design = DESIGN;
      return;
    }
    const main = path.join(this.home, "layouts", "main.json");
    if (!ownToolkit(old, own, exists(main) ? readJson(main) : null)) {
      this.log(`  ${t("installer.layout.migrateKept", { layout: TOOLKIT_LAYOUT, command: installerCommand(this.source, this.platform) })}`);
      return;
    }
    const base = toolkitBase();
    const moved = migrateToolkit(old, localized(() => installGrid(base, TOOLKIT_LAYOUT, { side: buttonSide(this.platform) })));
    const backup = this.backup();
    writeJson(file, moved.tree);
    Object.assign(own, { herdr: this.appVersion ?? own.herdr ?? null, base: "toolkit", design: DESIGN, shape: shapeKey(base) });
    delete own.git;
    this.unslot(manifest);
    this.migrated = { gitLog: moved.gitLog };
    this.log(`  ${t("installer.layout.migrated", { layout: TOOLKIT_LAYOUT, backup })}`);
  }

  /** After a migration: the Git panel as it was, and Herdr still showing the layout without errors
   *  (when it runs and shows it). A new error throws, so the transaction puts the old files back. */
  settleMigration(errorsBefore) {
    const file = path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`);
    const carried = this.migrated?.gitLog;
    if (carried) {
      const tree = readJson(file);
      const log = findNode(tree, "git-log");
      if (log) {
        if (carried.size) log.size = carried.size;
        if (carried.hidden) log.hidden = true; else delete log.hidden;
        if (carried.active && log.children?.some((child) => child.id === carried.active)) log.active = carried.active;
        writeJson(file, tree);
      }
    }
    if (!this.app || errorsBefore === null) return;
    for (let i = 0; i < 6; i++) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
      const after = this.appErrors();
      if (after === null) return;
      const fresh = after.filter((error) => !errorsBefore.includes(error));
      if (fresh.length) throw fail("installer.error.migrateFailed", { layout: TOOLKIT_LAYOUT, errors: fresh.join("; ") });
    }
  }

  /** Herdr's current errors as text, or null when it isn't running or doesn't say. */
  appErrors() {
    const r = this.herdr(["status"]);
    if (r.code !== 0) return null;
    try { return (JSON.parse(r.out).errors ?? []).map((error) => typeof error === "string" ? error : JSON.stringify(error)); }
    catch { return null; }
  }

  /** Puts the Terminal Grid into the layout `feature` owns (git-tools or the Toolkit layout) and
   *  binds its keys in that layout's section. */
  integrateGrid(manifest, feature) {
    const layoutName = LAYOUT_OF[feature];
    const file = path.join(this.home, "layouts", `${layoutName}.json`);
    if (!exists(file)) throw fail("installer.error.noGitTools");
    const tree = readJson(file);
    if (isIntegrated(tree) && !manifest.features[feature]?.keys) throw fail("installer.error.otherGrid", { layout: layoutName });
    if (!isIntegrated(tree)) { this.backup(); writeJson(file, localized(() => installGrid(tree, layoutName))); }
    else if ([compactGridBar(tree), unnestWindowDrag(tree), addRowMeter(tree)].some(Boolean)) { this.backup(); writeJson(file, tree); }
    const entry = (manifest.features[feature] ??= { keys: [] });
    entry.keys ??= [];
    entry.version = VERSION;
    if (!this.keys) return;
    const keysFile = path.join(this.home, "keys.json");
    const keys = exists(keysFile) ? readJson(keysFile) : {};
    // A toggle key from before the Grid lived in git-tools moves into git-tools' section.
    const legacy = feature === GIT_LAYOUT ? manifest.features["terminal-grid"]?.keys ?? [] : [];
    const oldToggle = legacy.filter((binding) => binding.section === "global" && binding.action === `layout.switch:${LAYOUT}`);
    const cleaned = removeKeys(keys, oldToggle).keys;
    const section = `layout:${layoutName}`;
    const toggle = this.platform === "darwin" ? "cmd-alt-g" : "ctrl-shift-g";
    const mine = {};
    if (cleaned.global?.[toggle] !== undefined || cleaned.terminal?.[toggle] !== undefined) {
      this.log(`  ${t("installer.keys.kept", { key: toggle })}`);
    } else {
      mine[toggle] = "terminal-grid.toggle";
    }
    // Grid cells aren't panes, so plain pane.go can't move between them: every key the person uses for
    // pane.go goes to the Grid's own direction command. The bindings decide, not the OS: Herdr's macOS
    // keymap uses cmd-alt-arrows, its Windows keymap alt-arrows and alt-h/j/k/l.
    for (const [key, action] of Object.entries(cleaned.global ?? {})) {
      const direction = /^pane\.go:(left|right|up|down)$/.exec(text(action))?.[1];
      if (direction && cleaned.terminal?.[key] === undefined) mine[key] = `terminal-grid.direction-${direction}-pane`;
    }
    for (const [key, action] of Object.entries(cleaned.global ?? {})) {
      if (cleaned.terminal?.[key] === undefined && cleaned[section]?.[key] === undefined &&
          (action === "tab.close" || action === "pane.close")) {
        mine[key] = action === "tab.close" ? "terminal-grid.safe-tab-close" : "terminal-grid.safe-pane-close";
      }
    }
    const merged = mergeKeys(cleaned, { [section]: mine });
    for (const line of merged.lines) this.log(line);
    if (JSON.stringify(merged.keys) !== JSON.stringify(keys)) { this.backup(); writeJson(keysFile, merged.keys); }
    entry.keys.push(...merged.added);
    entry.displaced = [...(entry.displaced ?? []), ...oldToggle.filter(({section, key, action}) => keys[section]?.[key] === action)];
  }

  layouts() {
    const out = {};
    for (const name of fs.readdirSync(path.join(this.home, "layouts"))) {
      if (!name.endsWith(".json")) continue;
      try { out[name.slice(0, -5)] = readJson(path.join(this.home, "layouts", name)); } catch { /* invalid: not ours to judge */ }
    }
    return out;
  }

  /** Copies a feature's mod folder. Files of an earlier install that the source no longer has
   *  are removed; files the toolkit never wrote are left. Returns { changed, files }. */
  copyMod(feature, previous = {}, originals = {}) {
    const from = path.join(this.source, "features", FEATURES[feature].source ?? feature, "mods", FEATURES[feature].mod);
    const to = path.join(this.home, "mods", FEATURES[feature].mod);
    const files = {};
    let changed = 0;
    // The Toolkit's single i18n source goes into every Mod as i18n/ (a Mod can't import outside its folder).
    const shared = path.join(this.source, "shared", "i18n");
    const sources = [...listFiles(from).map((rel) => [rel, path.join(from, rel)]),
      ...listFiles(shared).map((rel) => [`i18n/${rel}`, path.join(shared, rel)])];
    for (const [rel, file] of sources) {
      const generated = GENERATED[feature]?.[rel];
      const data = generated ? Buffer.from(generated(this)) : fs.readFileSync(file);
      files[rel] = hash(data);
      const target = path.join(to, rel);
      if (exists(target)) {
        const current = fs.readFileSync(target);
        if (previous[rel] && previous[rel] !== hash(current) && hash(current) !== files[rel]) {
          throw fail("installer.error.editedMod", { path: target });
        }
        if (!previous[rel] && !originals[rel]) {
          const backup = this.backup();
          const original = path.join(backup, "mods", FEATURES[feature].mod, rel);
          writeWhole(original, current);
          originals[rel] = path.relative(this.home, original);
        }
        if (hash(current) === files[rel]) continue;
      }
      if (!changed) this.backup();
      writeWhole(target, data);
      changed++;
    }
    for (const rel of Object.keys(previous)) {
      if (files[rel] || !exists(path.join(to, rel))) continue;
      const target = path.join(to, rel);
      if (hash(fs.readFileSync(target)) !== previous[rel]) throw fail("installer.error.editedMod", { path: target });
      this.backup();
      if (originals[rel]) writeWhole(target, fs.readFileSync(path.join(this.home, originals[rel])));
      else fs.rmSync(target);
      changed++;
    }
    return { changed, files };
  }

  hasUsageSource() { return exists(path.join(this.source, "features", FEATURES["usage-bar"].source, "mods", "usage-bar", "main.js")); }

  hasUsageBar() { return exists(path.join(this.home, "mods", "usage-bar", "main.js")); }

  check(feature) {
    if (!this.app) return null;
    const r = this.herdr(["check", path.join(this.home, "mods", FEATURES[feature].mod)]);
    if (r.code === 127 && this.force) return null;
    if (r.code !== 0) throw fail("installer.check.failed", { mod: FEATURES[feature].mod, output: `${r.out}${r.err}` });
    this.log(`  ${t("installer.check.passed", { mod: FEATURES[feature].mod })}`);
    return true;
  }

  /** Adds `feature`'s block (Usage Bar or Machine Login) to `layoutName` once, recorded in its slots. */
  slot(manifest, feature, layoutName) {
    const file = path.join(this.home, "layouts", `${layoutName}.json`);
    if (!exists(file)) return;
    const tree = readJson(file);
    const next = feature === "usage-bar" ? usageSlot(tree) : addBlock(tree);
    if (!next) {
      if (!modReferences({ x: tree }, FEATURES[feature].mod).length) this.log(`  ${t("installer.slot.noPlace", { feature, layout: layoutName })}`);
      return;
    }
    this.backup();
    writeJson(file, next);
    const entry = manifest.features[feature];
    entry.slots = [...new Set([...slotsOf(entry), layoutName])];
    delete entry.gitSlot;
  }

  install(names, { dock = null, rebuild = false } = {}) {
    if (names.includes("usage-bar") && !this.hasUsageSource()) {
      throw fail("installer.error.usageSource");
    }
    return this.transaction(() => {
      this.preflight();
      const manifest = this.manifest();
      const configured = new Set(names);
      // Checked before any file is written: the integration needs the layout, other features don't.
      if (configured.has(GIT_LAYOUT) && !exists(path.join(this.home, "layouts", `${GIT_LAYOUT}.json`))) {
        throw fail("installer.error.noGitTools");
      }
      if (configured.has(GIT_LAYOUT) || configured.has("toolkit-layout")) configured.add("terminal-grid");
      for (const name of MODS) {
        if (!configured.has(name)) continue;
        const entry = (manifest.features[name] ??= {});
        entry.originals ??= {};
        const copied = this.copyMod(name, entry.files, entry.originals);
        entry.files = copied.files;
        entry.version = VERSION;
        this.check(name);
      }
      const errorsBefore = this.app && configured.has("toolkit-layout") ? this.appErrors() : null;
      this.migrated = null;
      if (configured.has("toolkit-layout")) this.toolkitLayout(manifest, { rebuild });
      for (const feature of [GIT_LAYOUT, "toolkit-layout"]) if (configured.has(feature)) this.integrateGrid(manifest, feature);
      // The Usage Bar and Machine Login go into every layout the Toolkit integrates with, also
      // when that layout comes later. Other layouts (herdr-git's git-tools unless integrated) are left.
      const layouts = Object.keys(LAYOUT_OF).filter((feature) => manifest.features[feature]).map((feature) => LAYOUT_OF[feature]);
      for (const feature of ["usage-bar", "machine-login"]) {
        if (!configured.has(feature) && !manifest.features[feature]) continue;
        for (const layoutName of layouts) this.slot(manifest, feature, layoutName);
      }
      if (manifest.features["toolkit-layout"]) this.gitPanels(manifest);
      if (this.migrated) this.settleMigration(errorsBefore);
      if (dock) this.dock(dock, manifest);
      this.saveManifest(manifest);
      return manifest;
    }, { dock });
  }

  /** herdr-git, when it is usable here (D17): its installed Mod, which loads (`herdr-app check`), and
   *  its own git-tools layout holding its panels, taken from there as they are. Null otherwise: a clone
   *  of its repository alone, a Mod without its layout or one that doesn't load is no herdr-git. */
  gitSource() {
    const mod = path.join(this.home, "mods", "git-tools");
    const layoutFile = path.join(this.home, "layouts", `${GIT_LAYOUT}.json`);
    if (!exists(path.join(mod, "main.js")) || !exists(path.join(mod, "mod.json")) || !exists(layoutFile)) return null;
    let tree;
    try { tree = readJson(layoutFile); } catch { return null; }
    const log = findNode(tree, "git-log");
    const panel = findNode(tree, "panel-body")?.children ?? [];
    const view = (id) => panel.find((child) => child.id === id && child.content?.mod === "git-tools")?.content ?? null;
    const changes = view("changes"), files = view("files");
    if (log?.type !== "stack" || !log.children?.some((child) => child.content?.mod === "git-tools") || !changes || !files) return null;
    if (this.app && this.herdr(["check", mod]).code !== 0) return null;
    // Its branch widget (D21), as its git-tools layout has it on macOS; built the same where it hasn't.
    const widget = findNode(tree, "git-vcs-widget");
    return { log, changes, files, ...(widget?.content?.mod === "git-tools" && { widget }) };
  }

  /** Puts herdr-git's panels and the Git buttons into the Toolkit layout when herdr-git is usable, and
   *  takes them out again when it no longer is. Recorded in the manifest (`toolkit-layout.git`). */
  gitPanels(manifest) {
    const file = path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`);
    if (!exists(file)) return;
    const entry = manifest.features["toolkit-layout"];
    const tree = readJson(file);
    const source = this.gitSource();
    if (source && !hasGitPanels(tree)) {
      const added = addGitPanels(tree, source);
      if (!added) return;
      this.backup();
      writeJson(file, added.tree);
      entry.git = added.original;
      this.log(`  ${t("installer.git.added", { layout: TOOLKIT_LAYOUT })}`);
    } else if (source && hasGitPanels(tree)) {
      // D21: a layout that got herdr-git's panels before the branch widget existed gets the widget only.
      const next = addGitWidget(tree, source);
      if (!next) return;
      this.backup();
      writeJson(file, next);
      this.log(`  ${t("installer.git.widgetAdded", { layout: TOOLKIT_LAYOUT })}`);
    } else if (!source && entry.git && hasGitPanels(tree)) {
      this.backup();
      writeJson(file, removeGitPanels(tree, entry.git));
      delete entry.git;
      this.log(`  ${t("installer.git.removed", { layout: TOOLKIT_LAYOUT })}`);
    }
  }

  dock(layoutName, manifest) {
    const file = path.join(this.home, "layouts", `${layoutName}.json`);
    if (SHIPPED_LAYOUTS.includes(layoutName)) throw fail("installer.error.shippedLayout", { layout: layoutName });
    if (!exists(file)) throw fail("installer.error.noLayoutFile", { layout: layoutName });
    const next = dockUsage(readJson(file));
    if (!next) { this.log(`  ${t("installer.dock.already", { layout: layoutName })}`); return; }
    this.backup();
    writeJson(file, next);
    const docked = ((manifest.features["usage-bar"] ??= {}).docked ??= []);
    if (!docked.includes(layoutName)) docked.push(layoutName);
    this.log(`  ${t("installer.dock.added", { layout: layoutName })}`);
  }

  uninstall(names) {
    return this.transaction(() => {
      const manifest = this.manifest();
      const selected = new Set(names);
      if (selected.has("terminal-grid") && manifest.features[GIT_LAYOUT] && !selected.has(GIT_LAYOUT)) {
        throw fail("installer.error.removeGitToolsFirst");
      }
      if (selected.has("terminal-grid") && manifest.features["toolkit-layout"] && !selected.has("toolkit-layout")) {
        throw fail("installer.error.removeLayoutFirst");
      }
      const own = manifest.features["toolkit-layout"];
      const ownFile = path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`);
      if (own && selected.has("toolkit-layout") && exists(ownFile)) {
        // Checked before anything changes: the shown layout can't be taken away, and hand edits stay.
        const state = this.appState();
        if (state.running && state.layout === TOOLKIT_LAYOUT) throw fail("installer.error.layoutActive", { layout: TOOLKIT_LAYOUT });
        const main = path.join(this.home, "layouts", "main.json");
        let same = false;
        try { same = ownToolkit(readJson(ownFile), own, exists(main) ? readJson(main) : null); } catch { /* unreadable */ }
        if (!same && !this.force) throw fail("installer.error.layoutChanged", { path: ownFile });
      }
      this.backup();
      const keysFile = path.join(this.home, "keys.json");
      let keys = exists(keysFile) ? readJson(keysFile) : null;
      const entry = manifest.features[GIT_LAYOUT];
      if (entry && selected.has(GIT_LAYOUT)) {
        const file = path.join(this.home, "layouts", `${GIT_LAYOUT}.json`);
        writeJson(file, localized(() => removeGrid(readJson(file))));
        if (keys) {
          keys = removeKeys(keys, entry.keys).keys;
          if (!selected.has("terminal-grid") && exists(path.join(this.home, "layouts", `${LAYOUT}.json`))) {
            for (const {section, key, action} of entry.displaced ?? []) {
              if (keys[section]?.[key] === undefined) (keys[section] ??= {})[key] = action;
            }
          }
        }
        delete manifest.features[GIT_LAYOUT];
      }
      if (own && selected.has("toolkit-layout")) {
        if (exists(ownFile)) fs.rmSync(ownFile);   // the backup above keeps it
        if (keys) keys = removeKeys(keys, own.keys).keys;
        delete manifest.features["toolkit-layout"];
        for (const name of ["usage-bar", "machine-login"]) {
          if (manifest.features[name]) manifest.features[name].slots = slotsOf(manifest.features[name]).filter((layout) => layout !== TOOLKIT_LAYOUT);
        }
      }
      for (const name of ["terminal-grid", "usage-bar", "machine-login"]) {
        const feature = manifest.features[name];
        if (!selected.has(name) || !feature) continue;
        if (name === "terminal-grid") {
          const file = path.join(this.home, "layouts", `${LAYOUT}.json`);
          const tree = exists(file) ? readJson(file) : null;
          if (tree?.id === ROOT_ID && feature.keys?.length) {
            const state = this.appState();
            if (state.running && state.layout === LAYOUT) throw fail("installer.error.oldGridOpen");
            fs.rmSync(file);
          }
          if (keys) keys = removeKeys(keys, feature.keys).keys;
        }
        for (const layoutName of name === "terminal-grid" ? [] : slotsOf(feature)) {
          const file = path.join(this.home, "layouts", `${layoutName}.json`);
          if (!exists(file)) continue;
          const tree = readJson(file);
          const next = name === "machine-login" ? removeBlock(tree) : removeUsageSlot(tree);
          if (next) writeJson(file, next);
        }
        for (const docked of name === "usage-bar" ? dockedLayouts(manifest) : []) {
          const file = path.join(this.home, "layouts", `${docked}.json`);
          const next = exists(file) ? undockUsage(readJson(file)) : null;
          if (next) writeJson(file, next);
        }
        const references = modReferences(this.layouts(), FEATURES[name].mod);
        if (references.length && name === "usage-bar") {
          // Claim of ownership starts with the toolkit's installation. Mounted slots may
          // belong to the user. Restore the pre-update Mod where one was captured.
          const completeOriginal = ["main.js", "mod.json"].every((rel) => feature.originals?.[rel]);
          if (!completeOriginal) throw fail("installer.error.usageLinked");
        } else if (references.length) {
          throw fail("installer.error.modLinked", { layouts: references.map((ref) => ref.layout).join(", ") });
        }
        for (const [rel, ownedHash] of Object.entries(feature.files ?? {})) {
          const file = path.join(this.home, "mods", FEATURES[name].mod, rel);
          if (!exists(file) || hash(fs.readFileSync(file)) !== ownedHash) continue;
          if (feature.originals?.[rel]) writeWhole(file, fs.readFileSync(path.join(this.home, feature.originals[rel])));
          else fs.rmSync(file);
        }
        delete manifest.features[name];
      }
      if (keys && JSON.stringify(keys) !== JSON.stringify(readJson(keysFile))) writeJson(keysFile, keys);
      this.saveManifest(manifest);
      return manifest;
    });
  }

  /** Puts keys.json, settings.json and layouts/*.json back from a backup (default: the oldest,
   *  the state before this toolkit first changed anything). Backs up the present state first. */
  restore(which = null) {
    return this.transaction(() => this.restoreSettings(which), { restore: true });
  }

  restoreSettings(which) {
    const manifest = this.manifest();
    // Oldest first by time stamp, and only backups still on disk (a folder may have been deleted).
    const list = (manifest.backups ?? []).filter((rel) => exists(path.join(this.home, rel, "layouts")))
      .sort((a, b) => path.basename(a).localeCompare(path.basename(b), "en", { numeric: true }));
    if (!list.length) throw fail("installer.error.noBackups");
    const rel = which ? list.find((item) => item === which || item.endsWith(`/${which}`)) : list[0];
    if (!rel) throw fail("installer.error.noBackup", { name: which, list: list.join(", ") });
    const from = path.join(this.home, rel);
    this.backup();
    for (const name of ["keys.json", "settings.json"]) {
      if (exists(path.join(from, name))) fs.copyFileSync(path.join(from, name), path.join(this.home, name));
    }
    for (const name of fs.readdirSync(path.join(from, "layouts"))) {
      if (name === `${LAYOUT}.json` && !exists(path.join(this.home, "mods", "terminal-grid"))) continue;
      const target = path.join(this.home, "layouts", name);
      if (!exists(target) || SHIPPED_LAYOUTS.includes(name.slice(0, -5))) continue;
      const raw = fs.readFileSync(path.join(from, "layouts", name));
      const tree = JSON.parse(raw);
      if (isIntegrated(tree) && !exists(path.join(this.home, "mods", "terminal-grid", "integration.js"))) continue;
      if (modReferences({ restored: tree }, "usage-bar").length && !this.hasUsageBar()) continue;
      if (modReferences({ restored: tree }, "machine-login").length && !exists(path.join(this.home, "mods", "machine-login", "main.js"))) continue;
      writeWhole(target, raw);
    }
    this.log(t("installer.restored", { from }));
  }

  status() {
    const manifest = this.manifest(), state = this.appState();
    this.log(t("installer.status.home", { home: this.home }));
    const connection = state.running === null ? t("installer.status.unknown")
      : state.running ? t("installer.status.running", { layout: state.layout ?? "?" }) : t("installer.status.notRunning");
    this.log(t("installer.status.herdr", { version: state.version ?? t("installer.status.notFound"), connection }));
    this.log(t("installer.status.toolkit", { version: VERSION, minimum: MIN_APP }));
    const integratedIn = (layoutName) => {   // null: no such layout (or one that can't be read)
      try { return isIntegrated(readJson(path.join(this.home, "layouts", `${layoutName}.json`))); } catch { return null; }
    };
    for (const [name, feature] of Object.entries(FEATURES)) {
      const entry = manifest.features[name];
      // git-tools and the Toolkit layout are integrations into a layout, not Mod folders: judge them by it.
      const layoutName = LAYOUT_OF[name];
      const integrated = layoutName ? integratedIn(layoutName) : null;
      const present = layoutName ? integrated : exists(path.join(this.home, "mods", feature.mod));
      const state = layoutName && integrated === null ? t(name === GIT_LAYOUT ? "installer.status.noGitLayout" : "installer.status.noLayout", { layout: layoutName })
        : layoutName && !integrated ? t("installer.status.notIntegrated", { layout: layoutName })
        : entry ? t("installer.status.installed", { version: entry.version })
        : present ? t("installer.status.present") : t("installer.status.notInstalled");
      this.log(`${name.padEnd(14)} ${state}`);
    }
    const ownFile = path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`);
    let panels = false;
    try { panels = hasGitPanels(readJson(ownFile)); } catch { /* no Toolkit layout */ }
    const usable = exists(path.join(this.home, "mods", "git-tools", "main.js"));
    this.log(`${"herdr-git".padEnd(14)} ${t(panels ? "installer.status.gitIn" : usable ? "installer.status.gitUpdate" : "installer.status.gitNone", { layout: TOOLKIT_LAYOUT })}`);
    this.log(t("installer.status.backups", { list: (manifest.backups ?? []).length ? manifest.backups.join(", ") : t("installer.status.none") }));
    return manifest;
  }
}

// ---- command line --------------------------------------------------------------------------------

export function parseArgs(argv) {
  const options = { command: argv[0] ?? "install", names: [], force: false, app: true, keys: true };
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--force") options.force = true;
    else if (arg === "--no-app") options.app = false;
    else if (arg === "--no-keys") options.keys = false;
    else if (arg === "--home") options.home = argv[++i];
    else if (arg === "--dock") options.dock = argv[++i];
    else if (arg === "--rebuild") options.rebuild = true;
    else if (arg === "--lang") options.lang = argv[++i];
    else if (arg.startsWith("--")) throw fail("installer.error.unknownOption", { option: arg });
    else options.names.push(arg);
  }
  return options;
}

/** The features to act on, in install order. `all` (or nothing, for install) is the core set plus the
 *  optional integrations already `installed` (herdr-git's git-tools is never added by `all` itself). */
export function featureNames(names, fallbackAll, installed = []) {
  const all = Object.keys(FEATURES).filter((name) => CORE.includes(name) || installed.includes(name));
  if (!names.length) {
    if (fallbackAll) return all;
    throw fail("installer.error.nameUninstall");
  }
  if (names.includes("all")) return all;
  for (const name of names) if (!FEATURES[name]) throw fail("installer.error.unknownFeature", { name, list: Object.keys(FEATURES).join(", ") });
  // usage-bar first, so a grid installed in the same run finds it.
  return Object.keys(FEATURES).filter((name) => names.includes(name));
}

export function main(argv, env = process.env) {
  // Language first, so even an argument error is in the language asked for.
  const at = argv.indexOf("--lang");
  if (at >= 0) setInstallerLanguage(argv[at + 1]);
  const options = parseArgs(argv);
  const kit = new Toolkit({ home: resolveHome(options, env), app: options.app, force: options.force, keys: options.keys });
  switch (options.command) {
    case "install":
    case "update": {
      if (options.names.includes(CLAUDE_LINK)) {
        options.names = options.names.filter(name => name !== CLAUDE_LINK);
        // The other features first, with every option and its value as given.
        if (options.names.length) main(argv.filter((arg) => arg !== CLAUDE_LINK), env);
        kit.linkClaude({ env });
        break;
      }
      const installed = Object.keys(kit.manifest().features).filter((name) => FEATURES[name]);
      const bulk = !options.names.length || options.names.includes("all");
      // `update all` updates what is installed: it never adds a new layout to an existing setup.
      const requested = bulk && options.command === "update" && installed.length
        ? Object.keys(FEATURES).filter((name) => installed.includes(name)) : featureNames(options.names, true, installed);
      const names = bulk && !kit.hasUsageSource() ? requested.filter(name => name !== "usage-bar") : requested;
      if (bulk && names.includes("usage-bar")) {
        kit.install(names.filter(name => name !== "usage-bar"), { rebuild: options.rebuild });
        try { kit.install(["usage-bar"], { dock: options.dock ?? null }); }
        catch (error) { throw fail("installer.install.usageFailed", { error: error.message }); }
      } else kit.install(names, { dock: options.dock ?? null, rebuild: options.rebuild });
      console.log(t("installer.install.success"));
      if (names.includes("usage-bar") && kit.claudeLink(env).kind !== "toolkit" && kit.claudeLink(env).kind !== "missing") {
        console.log(t("installer.install.claudeHint", { command: `${installerCommand(kit.source, kit.platform)} install ${CLAUDE_LINK}` }));
      }
      break;
    }
    case "uninstall": {
      const all = options.names.includes("all");
      // Removing the Usage Bar removes the collect.mjs the statusLine runs: take the link out first.
      if (all || options.names.includes(CLAUDE_LINK) || options.names.includes("usage-bar")) kit.unlinkClaude({ env });
      const names = options.names.filter(name => name !== CLAUDE_LINK);
      if (names.length) kit.uninstall(featureNames(names, false, Object.keys(kit.manifest().features)));
      break;
    }
    case "restore":
      kit.restore(options.names[0] ?? null);
      break;
    case "backup":
      kit.transaction(() => kit.backup());
      break;
    case "status": {
      kit.status();
      const link = kit.claudeLink(env).kind;
      console.log(`  ${t("installer.status.claude", { state: t(`installer.claude.${link}`) })}`);
      break;
    }
    default:
      throw fail("installer.error.unknownCommand", { command: options.command });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`${PROJECT}: ${error.message}`);
    process.exit(1);
  }
}
