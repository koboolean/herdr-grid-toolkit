#!/usr/bin/env node
// Herdr Grid Toolkit installer (herdr-grid-toolkit). Node.js 18+.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  GRID_ID, LAYOUT, ROOT_ID, findNode,
} from "./features/terminal-grid/mods/terminal-grid/core.js";

import { GIT_LAYOUT, TOOLKIT_LAYOUT, EARLIER_TOOLKIT_LAYOUT, STACK_ID, addRowMeter, buttonSide, toolkitBase, toolkitDesign, addGitPanels, arrangeGitControls, compactGridBar, hasGitPanels, installGrid, threadHead, isIntegrated, removeFromStatusRow, removeGitPanels, removeGrid, unnestWindowDrag } from "./features/terminal-grid/mods/terminal-grid/integration.js";
import { addBlock, groupBlock, removeBlock } from "./features/machine-login/mods/machine-login/login.js";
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

export const VERSION = "0.5.0";
/** The name in messages (the repository's name). */
const PROJECT = "herdr-grid-toolkit";
/** The installer's own folder in the Herdr settings folder (manifest, backups), and the one it had under
 *  the product's earlier name (Herdr Koboolean Toolkit), moved once (`moveDataDir`). */
const DATA_DIR = "herdr-grid-toolkit";
const EARLIER_DATA_DIR = "herdr-koboolean-toolkit";
export const MIN_APP = "0.1.18";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHIPPED_LAYOUTS = ["main", "terminals", "win98"];
const LAYOUT_NAME = /^[a-zA-Z0-9_-]+$/;
/** Personal layouts `install --dock` gave a Usage Bar row before D22 (names checked again: the manifest is a file). */
const dockedLayouts = (manifest) => (manifest.features["usage-bar"]?.docked ?? []).filter((name) => LAYOUT_NAME.test(name));
/** The layouts a feature put its block in (`gitSlot`: git-tools, as manifests before 0.3.x said). */
const slotsOf = (entry) => [...new Set([...(entry?.slots ?? []), ...(entry?.gitSlot ? ["git-tools"] : [])])].filter((name) => LAYOUT_NAME.test(name));
// Written into mod folders by the app itself: never ours to copy or delete.
const APP_WRITTEN = new Set(["gpui-kit.d.ts", "herdr.d.ts", "jsconfig.json"]);

export const FEATURES = {
  "terminal-grid": { mod: "terminal-grid" },
  "git-tools": { mod: "terminal-grid" },
  "chat": { mod: "terminal-grid" },
  "toolkit-layout": { mod: "terminal-grid" },
  "machine-login": { mod: "machine-login" },
};
/** UX-09: Herdr's Chat example layout (herdr.dev/layouts/herdrdev/chat: `layouts/chat.json` and its Mod
 *  `chat`), optional and external like herdr-git: never downloaded, installed, copied or changed in what
 *  is its own. Feature, layout and Mod share the name. `install all` and `update all` put the Grid into
 *  it when it is here (`chatLayout()`), unless `uninstall chat` took it out (`declined` in the manifest). */
const CHAT = "chat";
/** What `all` installs: everything but the optional herdr-git integration (kept once installed). */
const CORE = ["terminal-grid", "toolkit-layout", "machine-login"];
/** The layouts the Toolkit integrates with, by the feature that owns each. */
const LAYOUT_OF = { [GIT_LAYOUT]: GIT_LAYOUT, [CHAT]: CHAT, "toolkit-layout": TOOLKIT_LAYOUT };
/** D22: the Toolkit's own Usage Bar (Mod `usage-bar`) is gone; Usage is a separate Mod's job. What an
 *  earlier install put in is taken out again (`retireUsage`): these names are kept for that only. */
const RETIRED = "usage-bar";
const USAGE_SLOT = "tg-toolkit-usage";
/** The files the Toolkit's statusLine command ran: kept while some statusLine may still run them. */
const STATUSLINE_FILES = ["collect.mjs", "protocol.mjs"];
/** What its collector wrote next to itself (`.claude-quota.json.<id>` temporaries too). */
const USAGE_CACHES = [".claude-quota.json", ".claude-account.json"];
const CACHE_LOCK = ".claude-quota.json.lock";
/** The collector took a lock this old as abandoned; a younger one may be in use. */
const LOCK_STALE = 5_000;
/** How long after the migration the marker for a collector that was already running stays. */
const LATE_WRITES = 10 * 60_000;
/** The Toolkit layout's design (D18: the macOS git-tools look on every OS, `toolkitBase()`). */
const DESIGN = 18;
/** The features that are a Mod folder of their own. */
const MODS = ["terminal-grid", "machine-login"];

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

/** `tree` without the Usage Bar row `install --dock` added before D22 (a root child `usage-bar`), unwrapped
 *  again when that wrapped the root in a column. Null when there is no such row. */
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

/** `tree` without the Usage Bar slot the Toolkit added before D22 (`tg-toolkit-usage`, in `status-row` or
 *  `toolkit-status`), or null when there is none. A usage-bar block under any other id isn't the Toolkit's. */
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
/** A path the manifest records in the installer's folder, after the rebrand move. Windows recorded
 *  originals with "\\" before D41: compared and rewritten with "/" (path.join takes both). */
function movedRel(rel) {
  if (typeof rel !== "string") return rel;
  const plain = rel.replaceAll("\\", "/"), from = `${EARLIER_DATA_DIR}/`;
  return plain.startsWith(from) ? `${DATA_DIR}/${plain.slice(from.length)}` : rel;
}
function movedOriginals(manifest) {
  for (const feature of Object.values(manifest.features ?? {})) {
    for (const rel of Object.keys(feature?.originals ?? {})) feature.originals[rel] = movedRel(feature.originals[rel]);
  }
}
/** D41: a path the manifest names, relative to a folder the installer writes in: nothing absolute and no
 *  `..`, split on "/" and "\" alike (Windows reads both, so `..\` would leave the folder). */
function unsafeRel(rel) {
  return typeof rel !== "string" || !rel || rel.split(/[\\/]/).includes("..")
    || path.isAbsolute(rel) || path.win32.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel);
}
/** Whether a process with this pid exists (EPERM: it does, owned by someone else). */
function processRuns(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error?.code === "EPERM"; }
}
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const exists = (file) => fs.existsSync(file);

function writeWhole(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp-${process.pid}`;
  // D65: a file replaced keeps its mode (0600 stays 0600); its temporary is made owner-only, so the
  // content is never readable by more people than the file was. Windows has no POSIX modes (D45 as is).
  const mode = process.platform !== "win32" && exists(file) ? fs.statSync(file).mode & 0o777 : null;
  fs.rmSync(temp, { force: true });
  fs.writeFileSync(temp, data, mode === null ? undefined : { mode: 0o600 });
  try {
    if (mode !== null) fs.chmodSync(temp, mode);
    fs.renameSync(temp, file);
  } catch (error) {
    // D45: refused (on Windows a read-only file can't be replaced): the file stays, no temporary left by it.
    fs.rmSync(temp, { force: true });
    throw error;
  }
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


// ---- the Claude Code statusLine of earlier versions (D22: only taken out) ---------------------------
// Before D22, `install claude-statusline` set Claude Code's statusLine to the Usage Bar's collector,
// keeping a statusLine that was there in claude-statusline.json and running it alongside.

export const CLAUDE_LINK = "claude-statusline";

export function claudeSettingsFile(env = process.env) {
  return path.join(env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "settings.json");
}

/** The collector a statusLine `command` runs when it is exactly what `install claude-statusline` wrote
 *  (`"node" "…/collect.mjs" claude-statusline`, after `& ` for PowerShell), else null. */
export function linkedCollector(command) {
  return /^(?:& )?"[^"]+" "([^"]+)" claude-statusline$/.exec(String(command).trim())?.[1] ?? null;
}

/** The installer as a command that works from any folder, for messages: PowerShell on Windows, sh
 *  elsewhere. Single quotes, so nothing in the path is expanded. */
/** D30: the command that shows layout `name` (Herdr's `layout.switch`), as the person can paste it. On
 *  Windows the installer can't tell which shell ran it (install.ps1 only starts node), and Windows
 *  PowerShell 5.1 drops inner double quotes from a native command's argument, so both verified forms are
 *  given, each with its shell; elsewhere the one form. The installer itself never switches layouts. */
export function layoutSwitchCommand(name, platform = process.platform) {
  const plain = `herdr-app do layout.switch '{"name":"${name}"}'`;
  if (platform !== "win32") return plain;
  return t("installer.layout.switchWindows", { powershell: `herdr-app do layout.switch '{\\"name\\":\\"${name}\\"}'`, bash: plain });
}

export function installerCommand(source, platform = process.platform) {
  if (platform === "win32") return `& '${path.win32.join(source, "install.ps1").replace(/'/g, "''")}'`;
  return `cd '${source.replace(/'/g, "'\\''")}' && ./install.sh`;
}

const plainObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** D59: what the installer reads from its manifest, checked before anything is changed. The shapes
 *  every earlier version wrote pass (features without files, `gitSlot`, `slots`); anything else stops
 *  the run with the file named. Never repaired or reset here. */
export function manifestProblem(manifest) {
  if (!plainObject(manifest)) return "not a JSON object";
  if (manifest.features !== undefined && !plainObject(manifest.features)) return "\"features\" is not an object";
  if (manifest.backups !== undefined && !(Array.isArray(manifest.backups) && manifest.backups.every((item) => typeof item === "string"))) return "\"backups\" is not a list of folders";
  if (manifest.declined !== undefined && !(Array.isArray(manifest.declined) && manifest.declined.every((item) => typeof item === "string"))) return "\"declined\" is not a list of features";
  for (const [name, entry] of Object.entries(manifest.features ?? {})) {
    if (!plainObject(entry)) return `feature "${name}" is not an object`;
    for (const key of ["files", "originals", "git"]) {
      if (entry[key] !== undefined && !plainObject(entry[key])) return `"${name}.${key}" is not an object`;
    }
    for (const key of ["keys", "displaced", "slots"]) {
      if (entry[key] !== undefined && !Array.isArray(entry[key])) return `"${name}.${key}" is not a list`;
    }
    if (Object.values(entry.files ?? {}).some((hash) => typeof hash !== "string")) return `"${name}.files" has an entry that is not a hash`;
    if (Object.values(entry.originals ?? {}).some((file) => file !== null && typeof file !== "string")) return `"${name}.originals" has an entry that is not a path`;
    if (entry.gitSlot !== undefined && typeof entry.gitSlot !== "string") return `"${name}.gitSlot" is not a name`;
  }
  return null;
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
  constructor({ home, source = HERE, app = true, force = false, keys = true, log = console.log, platform = process.platform, env = process.env } = {}) {
    Object.assign(this, { home, source, app, force, keys, log, platform, env });
    this.own = path.join(home, DATA_DIR);
    this.earlier = path.join(home, EARLIER_DATA_DIR);
    this.legacy = path.join(home, "herdr-toolkit");
    this.manifestFile = path.join(this.own, "manifest.json");
    this.backedUp = null;
  }

  manifest() {
    // Before the first run of this version moves it (`moveDataDir`), `status` reads the earlier folder.
    const file = [this.manifestFile, path.join(this.earlier, "manifest.json"), path.join(this.legacy, "manifest.json")].find(exists);
    let manifest;
    try {
      manifest = file ? readJson(file) : { version: VERSION, features: {}, backups: [] };
    } catch (error) {
      // D29: on Windows a manifest another program holds open can't be read (EBUSY, seen before the
      // rebrand move ran). Said in the person's language with the system's code and text kept; nothing
      // was written yet. Never taken for a missing manifest. Any other error (bad JSON...) stays as it is.
      if (error instanceof SyntaxError) throw fail("installer.error.badManifest", { path: file, detail: error.message });
      if (error?.code !== "EBUSY") throw error;
      throw Object.assign(fail("installer.error.manifestInUse", { path: file, code: error.code, detail: error.message }), { code: error.code, cause: error });
    }
    const problem = manifestProblem(manifest);
    if (problem) throw fail("installer.error.badManifest", { path: file, detail: problem });
    manifest.features ??= {};
    // D41: a move run before D41 on Windows left "\\" originals pointing into the earlier folder.
    if (file === this.manifestFile && !exists(this.earlier)) movedOriginals(manifest);
    for (const root of [this.legacy, this.earlier, this.own]) {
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

  claudePaths(env = this.env) {
    return {
      settings: claudeSettingsFile(env),
      wrap: path.join(this.own, "claude-statusline.json"),
      collect: path.join(this.home, "mods", RETIRED, "collect.mjs"),
    };
  }

  /** none | toolkit | user | unsupported | missing (no Claude Code settings folder) | invalid.
   *  `toolkit` only for the statusLine that runs this home's collector: another home's isn't ours. */
  claudeLink(env = this.env) {
    const { settings, collect } = this.claudePaths(env);
    if (!exists(path.dirname(settings))) return { kind: "missing", settings };
    if (!exists(settings)) return { kind: "none", settings, value: {} };
    let value;
    try { value = readJson(settings); } catch { return { kind: "invalid", settings }; }
    const line = value?.statusLine;
    const kind = line === undefined || line === null ? "none"
      : typeof line !== "object" || line.type !== "command" || typeof line.command !== "string" ? "unsupported"
      // Only the command as the Toolkit wrote it, for this home: one the person built around it is theirs.
      : this.fold(linkedCollector(line.command) ?? "") === this.fold(collect) ? "toolkit" : "user";
    return { kind, settings, value };
  }

  /** A path as compared here: forward slashes (JSON-escaped backslashes too), any case on Windows. */
  fold(value) { return (this.platform === "win32" ? String(value).toLowerCase() : String(value)).replace(/\\\\|\\/g, "/"); }

  /** True when `text` (a whole settings file) names this home's collector anywhere. */
  runsCollector(text) { return this.fold(text).includes(this.fold(this.claudePaths().collect)); }

  /** Puts back the statusLine Claude Code had before the Toolkit's (`link`: a `toolkit` claudeLink()): the
   *  one it ran alongside, else none. Every other setting stays; the file is backed up first. */
  unlinkClaude(link) {
    const { wrap } = this.claudePaths();
    const wrapped = exists(wrap) ? readJson(wrap).original ?? null : null;
    const backup = this.claudeBackup(link.settings);
    const next = structuredClone(link.value);
    if (wrapped) next.statusLine = wrapped; else delete next.statusLine;
    writeJsonAtomic(link.settings, next);
    if (exists(wrap)) fs.rmSync(wrap);
    this.log(`  ${t(wrapped ? "installer.claude.unlinkedRestored" : "installer.claude.unlinked", { backup })}`);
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
    return { code: r.error?.code === "ENOENT" ? 127 : r.status ?? 1, out: r.stdout ?? "", err: r.error ? r.error.message : r.stderr ?? "", signal: r.signal ?? null };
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
    for (const mod of [...MODS, RETIRED]) {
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

  /** Rebrand: the installer's folder `herdr-koboolean-toolkit/` becomes `herdr-grid-toolkit/`, once and
   *  whole (manifest, every backup as it is), before anything else in the run. Only the manifest's own
   *  references into it (the backup list, recorded originals) are rewritten. If that fails the folder goes
   *  back. Both folders there: nothing is merged or overwritten; the run stops and says so. */
  moveDataDir() {
    if (!exists(this.earlier)) return;
    if (exists(this.own)) {
      // Left empty by something else (a run that made it and stopped): nothing to keep in it.
      if (fs.readdirSync(this.own).length) throw fail("installer.error.bothDataDirs", { earlier: this.earlier, current: this.own });
      fs.rmdirSync(this.own);
    }
    if (exists(path.join(this.earlier, "install.lock"))) throw fail("installer.error.dataDirBusy", { path: this.earlier });
    try {
      fs.renameSync(this.earlier, this.own);
    } catch (error) {
      // A file in it held open by another program: nothing moved (a rename is all or nothing). Said in
      // the person's language, with the system's own code and text kept.
      // Windows refuses the rename with EPERM while a file in the folder is open (seen with a backup
      // held), but EPERM can also be permissions: the message names both. Any other error stays as it is.
      if (error?.code !== "EBUSY" && error?.code !== "EPERM") throw error;
      const key = error.code === "EBUSY" ? "installer.error.dataDirInUse" : "installer.error.dataDirMoveDenied";
      throw Object.assign(fail(key, { path: this.earlier, code: error.code, detail: error.message }), { code: error.code, cause: error });
    }
    try {
      if (exists(this.manifestFile)) {
        const manifest = readJson(this.manifestFile);
        manifest.backups = (manifest.backups ?? []).map(movedRel);
        movedOriginals(manifest);
        writeJson(this.manifestFile, manifest);
      }
    } catch (error) {
      fs.renameSync(this.own, this.earlier);
      throw error;
    }
    this.log(`  ${t("installer.data.moved", { from: this.earlier, to: this.own })}`);
  }

  /** D43: takes install.lock, holding who has it (pid, host). A lock left by a run that ended without
   *  removing it (killed, crashed) is taken over only when its process is known gone: written by this
   *  host and its pid no longer runs. Anything else (a live pid, another host, an older lock with no
   *  owner) stops the run and says how to clear it. */
  lock(file) {
    const locked = (at = file) => fail("installer.error.locked", { path: at });
    const mine = this.lockOwner();
    const take = () => {
      const fd = fs.openSync(file, "wx", 0o600);
      fs.writeSync(fd, mine);
      return fd;
    };
    try {
      return take();
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    }
    let raw = "", owner = null;
    try { raw = fs.readFileSync(file, "utf8"); owner = JSON.parse(raw); } catch { /* empty or not ours: unknown */ }
    const known = Number.isInteger(owner?.pid) && owner.pid > 0 && owner.host === os.hostname();
    if (!known || processRuns(owner.pid)) throw locked();
    // D48: a lock is removed only by the run that made it, or by the one run holding the takeover
    // (`install.lock.takeover`, made with "wx"), and that run removes only the ended lock it read, still
    // there unchanged: its owner is gone and nobody else removes it, so no lock another run made is ever
    // moved or removed. A takeover left by a run that stopped there is never cleared automatically.
    const guard = `${file}.takeover`;
    let held;
    try {
      held = fs.openSync(guard, "wx", 0o600);
    } catch (error) {
      if (["EEXIST", "EPERM", "EACCES", "EBUSY"].includes(error?.code)) throw locked(guard);
      throw error;
    }
    try {
      fs.writeSync(held, mine);
      let now = null;
      try { now = fs.readFileSync(file, "utf8"); } catch (error) { if (error?.code !== "ENOENT") throw locked(); }
      if (now !== null) {
        if (now !== raw) throw locked();         // another run took it over first
        fs.rmSync(file);
      }
      let fd;
      try { fd = take(); } catch (error) {
        if (["EEXIST", "EPERM", "EACCES", "EBUSY"].includes(error?.code)) throw locked();   // another run got in first
        throw error;
      }
      this.log(`  ${t("installer.lockStale", { path: file, pid: owner.pid })}`);
      return fd;
    } finally {
      fs.closeSync(held);
      fs.rmSync(guard, { force: true });
    }
  }

  lockOwner() { return JSON.stringify({ pid: process.pid, host: os.hostname() }); }

  /** D48: a run lets go of its own lock only; one that isn't its own (never expected) stays. */
  unlock(fd, file) {
    fs.closeSync(fd);
    let now = null;
    try { now = fs.readFileSync(file, "utf8"); } catch { /* gone */ }
    if (now === this.lockOwner()) fs.rmSync(file);
  }

  /** D41: a recorded original is read back over a Mod's file, so it is taken only from the installer's
   *  backups; one anywhere else stops the run before anything is written. */
  checkOriginals(manifest) {
    const roots = [this.own, this.earlier, this.legacy].map((root) => path.join(root, "backups") + path.sep);
    for (const feature of Object.values(manifest.features ?? {})) {
      for (const rel of Object.values(feature?.originals ?? {})) {
        const file = unsafeRel(rel) ? null : path.resolve(this.home, rel);
        if (!file || !roots.some((root) => file.startsWith(root))) throw fail("installer.error.invalidManifest");
      }
    }
  }

  /** The home must be a folder. A file there is said as such (not ENOTDIR); a missing one stops before
   *  anything is made in it (D64: the lock folder below once created it, and a failed run left it). */
  checkHome({ needed = true } = {}) {
    if (exists(this.home) && !fs.statSync(this.home).isDirectory()) throw fail("installer.error.homeNotFolder", { home: this.home });
    if (needed && !exists(this.home)) throw fail("installer.error.noHome", { home: this.home });
  }

  transaction(operation, { restore = false } = {}) {
    this.checkHome();
    this.moveDataDir();
    const ownCreated = !exists(this.own);
    fs.mkdirSync(this.own, { recursive: true, mode: 0o700 });
    const lock = path.join(this.own, "install.lock");
    const fd = this.lock(lock);
    this.backedUp = null;
    try {
      const manifest = this.manifest();
      this.checkOriginals(manifest);
      const targets = new Set([this.manifestFile, path.join(this.home, "keys.json"),
        path.join(this.home, "settings.json"), path.join(this.home, "layouts", `${LAYOUT}.json`),
        path.join(this.home, "layouts", `${GIT_LAYOUT}.json`), path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`),
        path.join(this.home, "layouts", `${CHAT}.json`)]);
      for (const name of [EARLIER_TOOLKIT_LAYOUT, ...dockedLayouts(manifest), ...slotsOf(manifest.features[RETIRED]), ...slotsOf(manifest.features["machine-login"])]) targets.add(path.join(this.home, "layouts", `${name}.json`));
      if (restore) for (const name of Object.keys(this.layouts())) targets.add(path.join(this.home, "layouts", `${name}.json`));
      const i18n = listFiles(path.join(this.source, "shared", "i18n")).map((rel) => `i18n/${rel}`);
      for (const name of MODS) {
        const mod = FEATURES[name].mod;
        const source = path.join(this.source, "features", FEATURES[name].source ?? name, "mods", mod);
        for (const file of [...listFiles(source), ...i18n, ...Object.keys(manifest.features[name]?.files ?? {})]) {
          if (unsafeRel(file)) throw fail("installer.error.invalidManifest");
          targets.add(path.join(this.home, "mods", mod, file));
        }
      }
      const retired = manifest.features[RETIRED] ?? (manifest.usageRetired ? {} : null);
      if (retired) {
        // Its files (and earlier ones put back over them), its caches and lock, Claude Code's settings.
        const dir = path.join(this.home, "mods", RETIRED);
        for (const file of Object.keys(retired.files ?? {})) {
          if (unsafeRel(file)) throw fail("installer.error.invalidManifest");
          targets.add(path.join(dir, file));
        }
        for (const name of [...USAGE_CACHES, CACHE_LOCK, ...this.cacheTemporaries()]) targets.add(path.join(dir, name));
        const claude = this.claudePaths();
        targets.add(claude.settings);
        targets.add(claude.wrap);
      }
      const before = new Map([...targets].map((file) => [file, exists(file) ? fs.readFileSync(file) : null]));
      const modes = new Map([...before.keys()].filter((file) => before.get(file)).map((file) => [file, fs.statSync(file).mode & 0o777]));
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
          if (data !== null && !current?.equals(data)) { writeWhole(file, data); fs.chmodSync(file, modes.get(file)); }
        }
        for (const dir of [...created].sort((a, b) => b.length - a.length)) {
          if (exists(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
        }
        throw error;
      }
    } finally {
      this.unlock(fd, lock);
      // Only the lock was in it: a run that changed nothing leaves no folder of ours behind.
      if (ownCreated && !fs.readdirSync(this.own).length) fs.rmdirSync(this.own);
    }
  }

  /** Writes layouts/grid-toolkit.json in the Toolkit's own design (D18, `toolkitBase()`), once:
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
    this.log(`  ${t(rebuild && entry ? "installer.layout.rebuilt" : "installer.layout.created", { layout: TOOLKIT_LAYOUT, backup, switch: layoutSwitchCommand(TOOLKIT_LAYOUT, this.platform) })}`);
  }

  /** Rebrand: the Toolkit layout is `grid-toolkit` now. One the installer made as `koboolean-toolkit` is
   *  copied once, as it stands (the Grid, sizes, herdr-git's and other Mods' blocks, hand edits), with
   *  only the title changed; its key section is copied too. Herdr's own clicks for it (layouts/.state/)
   *  aren't Herdr's to hand over without switching layouts (`layout.clone` shows the copy), so they start
   *  from the file. The earlier layout is never switched away from or removed while it is shown: once
   *  another layout shows, a later run removes it with the Toolkit's own keys there, unless it was
   *  changed since it was copied (structure, as `bareToolkit` sees it), when it stays and is reported. */
  moveLayout(manifest) {
    const own = manifest.features["toolkit-layout"];
    if (!own) return;
    const earlier = path.join(this.home, "layouts", `${EARLIER_TOOLKIT_LAYOUT}.json`);
    const current = path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`);
    const from = `layout:${EARLIER_TOOLKIT_LAYOUT}`, to = `layout:${TOOLKIT_LAYOUT}`;
    if (!own.earlier && exists(earlier)) {
      // A grid-toolkit.json the installer didn't make is the person's: never overwritten or merged.
      if (exists(current)) throw fail("installer.error.notOurLayout", { layout: TOOLKIT_LAYOUT });
      const tree = readJson(earlier);
      this.backup();
      writeJson(current, tree.title === "Koboolean Toolkit" ? { ...tree, title: "Grid Toolkit" } : tree);
      const keysFile = path.join(this.home, "keys.json");
      const keys = exists(keysFile) ? readJson(keysFile) : null;
      if (keys?.[from]) {
        const section = { ...keys[from], ...(keys[to] ?? {}) };   // a key set for grid-toolkit already wins
        if (JSON.stringify(section) !== JSON.stringify(keys[to])) writeJson(keysFile, { ...keys, [to]: section });
        own.keys = [...(own.keys ?? []), ...(own.keys ?? []).filter((binding) => binding.section === from)
          .filter((binding) => section[binding.key] === binding.action && !keys[to]?.[binding.key])
          .map((binding) => ({ ...binding, section: to }))];
      }
      const login = manifest.features["machine-login"];
      if (login?.slots) login.slots = [...new Set(login.slots.map((name) => name === EARLIER_TOOLKIT_LAYOUT ? TOOLKIT_LAYOUT : name))];
      own.earlier = { layout: EARLIER_TOOLKIT_LAYOUT, shape: this.earlierShape(tree, own) };
      this.log(`  ${t("installer.layout.renamed", { from: EARLIER_TOOLKIT_LAYOUT, layout: TOOLKIT_LAYOUT, switch: layoutSwitchCommand(TOOLKIT_LAYOUT, this.platform) })}`);
      return;   // just copied: it is the one on screen, if any, until the person switches
    }
    if (!own.earlier) return;
    if (exists(earlier)) {
      const state = this.appState();
      if (state.running !== true || state.layout === EARLIER_TOOLKIT_LAYOUT) {
        this.log(`  ${t("installer.layout.earlierShown", { from: EARLIER_TOOLKIT_LAYOUT, layout: TOOLKIT_LAYOUT })}`);
        return;
      }
      let same = false;
      try { same = this.earlierShape(readJson(earlier), own) === own.earlier.shape; } catch { /* unreadable: keep */ }
      if (!same) {
        this.log(`  ${t("installer.layout.earlierKept", { path: earlier })}`);
        return;
      }
      this.backup();
      fs.rmSync(earlier);
    }
    // The Toolkit's own keys in the earlier section go with it; anything else there stays.
    const keysFile = path.join(this.home, "keys.json");
    const mine = (own.keys ?? []).filter((binding) => binding.section === from);
    if (mine.length && exists(keysFile)) {
      const keys = readJson(keysFile);
      const next = removeKeys(keys, mine).keys;
      if (JSON.stringify(next) !== JSON.stringify(keys)) { this.backup(); writeJson(keysFile, next); }
    }
    own.keys = (own.keys ?? []).filter((binding) => binding.section !== from);
    delete own.earlier;
    this.log(`  ${t("installer.layout.earlierRemoved", { from: EARLIER_TOOLKIT_LAYOUT })}`);
  }

  /** The earlier layout's structure without what the Toolkit and use change in it (`bareToolkit`). */
  earlierShape(tree, own) {
    try { return shapeKey(bareToolkit(tree, own.git)); } catch { return null; }
  }

  /** The Machine Login slot of the Toolkit layout forgotten: it goes in again below. */
  unslot(manifest) {
    const slots = manifest.features["machine-login"]?.slots;
    if (slots) manifest.features["machine-login"].slots = slots.filter((layout) => layout !== TOOLKIT_LAYOUT);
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
    if (!isIntegrated(tree)) { this.backup(); writeJson(file, localized(() => installGrid(tree, layoutName, { headed: feature === CHAT }))); }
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
    const from = path.join(this.source, "features", feature, "mods", FEATURES[feature].mod);
    const to = path.join(this.home, "mods", FEATURES[feature].mod);
    const files = {};
    let changed = 0;
    // The Toolkit's single i18n source goes into every Mod as i18n/ (a Mod can't import outside its folder).
    const shared = path.join(this.source, "shared", "i18n");
    const sources = [...listFiles(from).map((rel) => [rel, path.join(from, rel)]),
      ...listFiles(shared).map((rel) => [`i18n/${rel}`, path.join(shared, rel)])];
    for (const [rel, file] of sources) {
      const data = fs.readFileSync(file);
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
          originals[rel] = path.relative(this.home, original).split(path.sep).join("/");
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

  /** A usage-bar Mod is installed here (another one: the Toolkit's own is gone since D22). */
  hasUsageBar() { return exists(path.join(this.home, "mods", RETIRED, "main.js")); }

  check(feature) {
    if (!this.app) return null;
    const r = this.herdr(["check", path.join(this.home, "mods", FEATURES[feature].mod)]);
    if (r.code === 127 && this.force) return null;
    if (r.code !== 0) throw fail("installer.check.failed", { mod: FEATURES[feature].mod, output: `${r.out}${r.err}` });
    this.log(`  ${t("installer.check.passed", { mod: FEATURES[feature].mod })}`);
    return true;
  }

  /** Adds `feature`'s block (Machine Login) to `layoutName` once, recorded in its slots. */
  slot(manifest, feature, layoutName) {
    const file = path.join(this.home, "layouts", `${layoutName}.json`);
    if (!exists(file)) return;
    const tree = readJson(file);
    // D33: a block an earlier version put straight under Spaces goes into its column, once;
    // D50: one under Spaces in that column goes above it, once.
    const next = addBlock(tree) ?? groupBlock(tree);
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

  /** UX-09: what `layouts/chat.json` is. `chat`: Herdr's Chat example (its Mod installed, its Thread
   *  title heading the one active-tab block; `integrable`: the Grid is in it or can go in). `none`: no
   *  such file. `plain`: another layout of that name, or Chat without its Mod, nothing of the Grid in
   *  it. `other`: the Grid is in it but it is no longer that shape (or can't be read): left alone. */
  chatLayout() {
    const file = path.join(this.home, "layouts", `${CHAT}.json`);
    if (!exists(file)) return { file, state: "none" };
    let tree;
    try { tree = readJson(file); } catch { return { file, state: "other" }; }
    const mod = exists(path.join(this.home, "mods", CHAT, "main.js"));
    if (!mod || threadHead(tree)?.content?.mod !== CHAT) return { file, state: isIntegrated(tree) ? "other" : "plain" };
    let integrable = isIntegrated(tree);
    if (!integrable) try { installGrid(tree, CHAT, { headed: true }); integrable = true; } catch { /* an id of the Grid's is taken */ }
    return { file, tree, state: "chat", integrable };
  }

  /** UX-09: Chat is gone (its layout removed, or another layout has its name): what the Toolkit keeps
   *  for it goes, its keys in `layout:chat` and its manifest entry. Nothing of Chat's is touched. */
  forgetChat(manifest) {
    const entry = manifest.features[CHAT];
    if (!entry) return;
    const keysFile = path.join(this.home, "keys.json");
    if (entry.keys?.length && exists(keysFile)) {
      const keys = readJson(keysFile);
      const cleaned = removeKeys(keys, entry.keys).keys;
      if (JSON.stringify(cleaned) !== JSON.stringify(keys)) { this.backup(); writeJson(keysFile, cleaned); }
    }
    delete manifest.features[CHAT];
    this.log(`  ${t("installer.chat.gone", { layout: CHAT })}`);
  }

  /** `bulk`: `install all` / `update all` (the optional Chat layout is taken when it is here). */
  install(names, { rebuild = false, bulk = false } = {}) {
    return this.transaction(() => {
      this.preflight();
      const manifest = this.manifest();
      // D22: whatever is asked, an earlier install's Usage Bar goes first.
      this.retireUsage(manifest);
      // Rebrand: the Toolkit layout under its earlier id becomes grid-toolkit (and goes once not in use).
      this.moveLayout(manifest);
      const configured = new Set(names);
      // Checked before any file is written: the integration needs the layout, other features don't.
      if (configured.has(GIT_LAYOUT) && !exists(path.join(this.home, "layouts", `${GIT_LAYOUT}.json`))) {
        throw fail("installer.error.noGitTools");
      }
      // UX-09, also before any write: named, Chat must be here; with `all` it is taken when it is here
      // and left when it isn't, and what was kept for a Chat that is gone is dropped.
      const chat = this.chatLayout();
      const chatOurs = Boolean(manifest.features[CHAT]);
      if (!bulk && configured.has(CHAT)) {
        if (chat.state !== "chat") throw fail("installer.error.noChat", { layout: CHAT });
        manifest.declined = (manifest.declined ?? []).filter((name) => name !== CHAT);
        if (!manifest.declined.length) delete manifest.declined;
      } else if (bulk) {
        const wanted = configured.has("terminal-grid") && (chatOurs || !manifest.declined?.includes(CHAT));
        if (wanted && chat.state === "chat" && chat.integrable && (chatOurs || !isIntegrated(chat.tree))) configured.add(CHAT);
        else configured.delete(CHAT);
        if (chatOurs && (chat.state === "none" || chat.state === "plain")) this.forgetChat(manifest);
        else if (wanted && chat.state === "chat" && !configured.has(CHAT)) this.log(`  ${t("installer.chat.skipped", { layout: CHAT })}`);
      }
      if (configured.has(GIT_LAYOUT) || configured.has(CHAT) || configured.has("toolkit-layout")) configured.add("terminal-grid");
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
      for (const feature of [GIT_LAYOUT, CHAT, "toolkit-layout"]) {
        if (!configured.has(feature)) continue;
        const fresh = feature === CHAT && !isIntegrated(chat.tree);
        this.integrateGrid(manifest, feature);
        if (fresh) this.log(`  ${t("installer.chat.added", { layout: CHAT, switch: layoutSwitchCommand(CHAT, this.platform) })}`);
      }
      // Machine Login goes into every layout the Toolkit integrates with, also when that layout comes
      // later. Other layouts (herdr-git's git-tools unless integrated) are left.
      // (Chat has no Spaces list, so no place for it: not asked.)
      const layouts = Object.keys(LAYOUT_OF).filter((feature) => feature !== CHAT && manifest.features[feature]).map((feature) => LAYOUT_OF[feature]);
      if (configured.has("machine-login") || manifest.features["machine-login"]) {
        for (const layoutName of layouts) this.slot(manifest, "machine-login", layoutName);
      }
      if (manifest.features["toolkit-layout"]) this.gitPanels(manifest);
      if (this.migrated) this.settleMigration(errorsBefore);
      this.saveManifest(manifest);
      return manifest;
    });
  }

  /** herdr-git, when it is here (D17): its installed Mod and its own git-tools layout holding its
   *  panels, taken from there as they are. Null otherwise: a clone of its repository alone or a Mod
   *  without its layout is no herdr-git. Whether its Mod loads is `gitLoads()`'s question. */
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
    // Its branch widget (D21), as its git-tools layout has it on macOS; built the same where it hasn't.
    const widget = findNode(tree, "git-vcs-widget");
    return { log, changes, files, ...(widget?.content?.mod === "git-tools" && { widget }) };
  }

  /** herdr-git's Mod loads (`herdr-app check`). D66: asked only before the layout would change for it,
   *  and a check that doesn't pass is said and leaves the layout as it is: it is no sign herdr-git is
   *  gone (one such answer, while its Mod and layout were there, once took the panels out of a layout
   *  in use, and the next run put them back closed). */
  gitLoads() {
    if (!this.app) return true;
    const r = this.herdr(["check", path.join(this.home, "mods", "git-tools")]);
    if (r.code === 0) return true;
    // How it ended goes with what it said: a check killed by a signal says nothing itself.
    const output = [r.signal ? `signal ${r.signal}` : `exit ${r.code}`, `${r.out}${r.err}`.trim()].filter(Boolean).join(", ");
    this.log(`  ${t("installer.git.notLoaded", { layout: TOOLKIT_LAYOUT, output })}`);
    return false;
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
      if (!added || !this.gitLoads()) return;
      this.backup();
      writeJson(file, added.tree);
      entry.git = added.original;
      this.log(`  ${t("installer.git.added", { layout: TOOLKIT_LAYOUT })}`);
    } else if (source && hasGitPanels(tree)) {
      // D21/D26: herdr-git's controls in order (Changes, branch widget, Git): the widget added to a layout
      // that got the panels before it existed, the Git button given its own block. Nothing else moves.
      const next = arrangeGitControls(tree, source);
      if (!next || !this.gitLoads()) return;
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

  /** `uninstall usage-bar` / `uninstall claude-statusline` alone (D22): only the earlier Usage Bar goes. */
  retire() {
    return this.transaction(() => {
      const manifest = this.manifest();
      const before = JSON.stringify([manifest.features, manifest.usageRetired]);
      this.retireUsage(manifest);
      if (JSON.stringify([manifest.features, manifest.usageRetired]) !== before) this.saveManifest(manifest);
      return manifest;
    });
  }

  /** `.claude-quota.json.<id>`: what the collector was writing when it stopped (it renames them in). */
  cacheTemporaries() {
    const dir = path.join(this.home, "mods", RETIRED);
    try { return fs.readdirSync(dir).filter((name) => name.startsWith(`${USAGE_CACHES[0]}.`) && name !== CACHE_LOCK); }
    catch { return []; }
  }

  /** D22: takes out what an earlier install's Usage Bar put in, the Toolkit's own and nothing else, in
   *  this order: Claude Code's statusLine (Claude Code reads its settings again at once, verified on
   *  2.x: no session runs the collector after this), the Usage Bar blocks the Toolkit added and its
   *  `--dock` rows, its Mod files (files of an earlier Usage Mod it had replaced go back), the caches
   *  its collector wrote. A statusLine the person set, another Usage Mod's blocks and files, and files
   *  changed since the Toolkit wrote them are left. While some statusLine may still run the collector
   *  (settings that aren't JSON or can't be written, a command of the person's own calling it), the
   *  files it runs and its caches stay, still recorded (`pending`), and the next run tries again. */
  retireUsage(manifest) {
    const entry = manifest.features[RETIRED];
    if (!entry) { if (manifest.usageRetired) this.sweepLate(manifest); return; }
    const at = Date.now();
    const held = this.releaseStatusLine();
    for (const layoutName of slotsOf(entry)) {
      const file = path.join(this.home, "layouts", `${layoutName}.json`);
      const next = exists(file) ? removeUsageSlot(readJson(file)) : null;
      if (!next) continue;
      this.backup();
      writeJson(file, next);
      this.log(`  ${t("installer.usage.blockRemoved", { layout: layoutName })}`);
    }
    for (const layoutName of dockedLayouts(manifest)) {
      const file = path.join(this.home, "layouts", `${layoutName}.json`);
      const next = exists(file) ? undockUsage(readJson(file)) : null;
      if (!next) continue;
      this.backup();
      writeJson(file, next);
      this.log(`  ${t("installer.usage.blockRemoved", { layout: layoutName })}`);
    }
    delete entry.slots; delete entry.gitSlot; delete entry.docked;

    const dir = path.join(this.home, "mods", RETIRED);
    const kept = {}, restored = [];
    let removed = 0;
    for (const [rel, owned] of Object.entries(entry.files ?? {})) {
      const file = path.join(dir, rel);
      if (!exists(file)) continue;
      if (held && STATUSLINE_FILES.includes(rel)) { kept[rel] = owned; continue; }
      if (hash(fs.readFileSync(file)) !== owned) {
        // Changed since the Toolkit wrote it (by the person or another installer): theirs now.
        this.log(`  ${t("installer.usage.edited", { path: file })}`);
        continue;
      }
      this.backup();
      const original = entry.originals?.[rel] ? path.join(this.home, entry.originals[rel]) : null;
      if (original && exists(original)) { writeWhole(file, fs.readFileSync(original)); restored.push(rel); continue; }
      if (original) {
        // Never removed without its original back (D41): it stays, the person's now.
        this.log(`  ${t("installer.usage.originalMissing", { path: original })}`);
        continue;
      }
      fs.rmSync(file);
      removed++;
    }
    // Folders its files were in, now empty (i18n/, icons/); the Mod folder itself only when nothing but
    // what herdr-app check writes is left there.
    for (const rel of Object.keys(entry.files ?? {})) {
      for (let sub = path.dirname(path.join(dir, rel)); sub.startsWith(dir + path.sep); sub = path.dirname(sub)) {
        if (exists(sub) && !fs.readdirSync(sub).length) fs.rmdirSync(sub);
      }
    }

    const cachesLeft = !held && !this.sweepCaches();
    if (exists(dir) && !restored.length && !Object.keys(kept).length && !cachesLeft
        && fs.readdirSync(dir).every((name) => APP_WRITTEN.has(name))) {
      fs.rmSync(dir, { recursive: true });
    }

    if (removed || restored.length) this.log(`  ${t("installer.usage.removed", { count: removed + restored.length })}`);
    if (restored.length) {
      this.log(`  ${t("installer.usage.restored", { files: restored.join(", ") })}`);
      const check = this.app ? this.herdr(["check", dir]) : null;
      if (check && check.code !== 0) this.log(`  ${t("installer.usage.checkFailed", { output: `${check.out}${check.err}`.trim() })}`);
    }
    const placed = modReferences(this.layouts(), RETIRED).map((ref) => ref.layout);
    if (placed.length && !this.hasUsageBar()) this.log(`  ${t("installer.usage.stillPlaced", { layouts: [...new Set(placed)].join(", ") })}`);
    if (held || cachesLeft) {
      manifest.features[RETIRED] = { files: kept, pending: held ?? "cache", version: entry.version };
      if (held) this.log(`  ${t(`installer.usage.held.${held}`, { path: this.claudePaths().settings, files: Object.keys(kept).join(", ") || "-", command: `${installerCommand(this.source, this.platform)} update all`, error: this.claudeError ?? "" })}`);
    } else {
      delete manifest.features[RETIRED];
      // A collector already running when this ran can still write its cache after it (seen: the old
      // collect.mjs, loaded before, finishing its payload into a folder an earlier Mod keeps). Later runs
      // take that out too, written in the time such a collector has (`sweepLate`).
      manifest.usageRetired = at;
    }
  }

  /** After the migration (`usageRetired`: when it ran): caches a collector that was already running wrote
   *  since. Neither a file's name nor its time makes it the Toolkit's, so they are taken out only while
   *  mods/usage-bar holds nothing but such files (no Mod there that could own them). With another Mod's
   *  files there, everything stays: its caches may have the same names, and its data comes first. The
   *  marker goes then, or once LATE_WRITES is over; a marker without a time (`true`) just goes. */
  sweepLate(manifest) {
    const at = manifest.usageRetired;
    if (typeof at !== "number") { delete manifest.usageRetired; return; }
    if (this.otherModFiles()) { delete manifest.usageRetired; return; }
    if (this.sweepCaches({ from: at }) && Date.now() > at + LATE_WRITES) delete manifest.usageRetired;
  }

  /** True when mods/usage-bar holds a file that is neither a collector cache (or its lock or temporary)
   *  nor one Herdr writes itself: another Mod is there. */
  otherModFiles() {
    const dir = path.join(this.home, "mods", RETIRED);
    let names = [];
    try { names = fs.readdirSync(dir); } catch { return false; }
    const caches = new Set([...USAGE_CACHES, CACHE_LOCK, ...this.cacheTemporaries()]);
    return names.some((name) => !caches.has(name) && !APP_WRITTEN.has(name));
  }

  /** Removes the caches the Toolkit's collector writes in mods/usage-bar (and a lock it left); with
   *  `from`/`to`, only those last written in that time. False when its lock is younger than LOCK_STALE:
   *  a collector may be writing, so they stay for the next run. */
  sweepCaches({ from = -Infinity, to = Infinity } = {}) {
    const dir = path.join(this.home, "mods", RETIRED);
    if (!exists(dir)) return true;
    const lock = path.join(dir, CACHE_LOCK);
    if (exists(lock) && Date.now() - fs.statSync(lock).mtimeMs < LOCK_STALE) {
      this.log(`  ${t("installer.usage.cacheBusy")}`);
      return false;
    }
    const caches = [...USAGE_CACHES, CACHE_LOCK, ...this.cacheTemporaries()].filter((name) => {
      const file = path.join(dir, name);
      if (!exists(file)) return false;
      const written = fs.statSync(file).mtimeMs;
      return written >= from && written <= to;
    });
    if (!caches.length) return true;
    this.backup();
    for (const name of caches) fs.rmSync(path.join(dir, name));
    this.log(`  ${t("installer.usage.cachesRemoved", { count: caches.length })}`);
    return true;
  }

  /** Takes the Toolkit's statusLine out of Claude Code's settings (backed up; a statusLine it ran
   *  alongside goes back). Returns null when nothing there runs this home's collector any more, else
   *  why something may: invalid | write | reference. */
  releaseStatusLine() {
    const link = this.claudeLink();
    if (link.kind === "missing") return null;
    if (link.kind === "invalid") return "invalid";
    if (link.kind === "toolkit") {
      this.backup();
      try { this.unlinkClaude(link); } catch (error) { this.claudeError = error.message; return "write"; }
    } else if (exists(this.claudePaths().wrap)) {
      fs.rmSync(this.claudePaths().wrap);   // the person changed it since: nothing of ours to put back
    }
    let raw = "";
    try { raw = fs.readFileSync(link.settings, "utf8"); } catch { /* none */ }
    return this.runsCollector(raw) ? "reference" : null;
  }

  /** `retire`: an earlier install's Usage Bar goes too, first (`uninstall all`, `uninstall usage-bar`). */
  uninstall(names, { retire = false } = {}) {
    return this.transaction(() => {
      const manifest = this.manifest();
      if (retire) this.retireUsage(manifest);
      const selected = new Set(names);
      if (selected.has("terminal-grid") && manifest.features[GIT_LAYOUT] && !selected.has(GIT_LAYOUT)) {
        throw fail("installer.error.removeGitToolsFirst");
      }
      if (selected.has("terminal-grid") && manifest.features[CHAT] && !selected.has(CHAT)) {
        throw fail("installer.error.removeChatFirst");
      }
      if (selected.has("terminal-grid") && manifest.features["toolkit-layout"] && !selected.has("toolkit-layout")) {
        throw fail("installer.error.removeLayoutFirst");
      }
      const own = manifest.features["toolkit-layout"];
      const earlierFile = path.join(this.home, "layouts", `${EARLIER_TOOLKIT_LAYOUT}.json`);
      // D42: no run since the rebrand moved it: the Toolkit's layout is still the one under its earlier name.
      const unmoved = Boolean(own && !own.earlier && !exists(path.join(this.home, "layouts", `${TOOLKIT_LAYOUT}.json`)) && exists(earlierFile));
      const ownName = unmoved ? EARLIER_TOOLKIT_LAYOUT : TOOLKIT_LAYOUT;
      const ownFile = path.join(this.home, "layouts", `${ownName}.json`);
      if (own && selected.has("toolkit-layout") && exists(ownFile)) {
        // Checked before anything changes: the shown layout can't be taken away, and hand edits stay.
        const state = this.appState();
        if (state.running && state.layout === ownName) throw fail("installer.error.layoutActive", { layout: ownName });
        const main = path.join(this.home, "layouts", "main.json");
        let same = false;
        try { same = ownToolkit(readJson(ownFile), own, exists(main) ? readJson(main) : null); } catch { /* unreadable */ }
        if (!same && !this.force) throw fail("installer.error.layoutChanged", { path: ownFile });
      }
      // The layout under the product's earlier name, still there after the move: not while it is shown.
      if (own?.earlier && selected.has("toolkit-layout") && exists(earlierFile)) {
        const state = this.appState();
        if (state.running && state.layout === EARLIER_TOOLKIT_LAYOUT) throw fail("installer.error.layoutActive", { layout: EARLIER_TOOLKIT_LAYOUT });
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
      // UX-09: out of Chat's layout goes only what the Toolkit put in; a layout that is gone, or no
      // longer has the Grid, has nothing to take out. `all` stays free to take Chat again later.
      const chatEntry = manifest.features[CHAT];
      if (chatEntry && selected.has(CHAT)) {
        const file = path.join(this.home, "layouts", `${CHAT}.json`);
        let tree = null;
        try { tree = readJson(file); } catch { /* gone or unreadable */ }
        if (tree && isIntegrated(tree)) writeJson(file, localized(() => removeGrid(tree, CHAT)));
        if (keys) keys = removeKeys(keys, chatEntry.keys ?? []).keys;
        delete manifest.features[CHAT];
        if (!selected.has("terminal-grid")) manifest.declined = [...new Set([...(manifest.declined ?? []), CHAT])];
      }
      if (own && selected.has("toolkit-layout")) {
        if (exists(ownFile)) fs.rmSync(ownFile);   // the backup above keeps it
        if (own.earlier && exists(earlierFile)) {
          // As the move would: only as copied, unless --force (the backup above keeps it either way).
          if (this.force || this.earlierShape(readJson(earlierFile), own) === own.earlier.shape) fs.rmSync(earlierFile);
          else this.log(`  ${t("installer.layout.earlierKept", { path: earlierFile })}`);
        }
        if (keys) keys = removeKeys(keys, own.keys).keys;
        delete manifest.features["toolkit-layout"];
        if (manifest.features["machine-login"]) manifest.features["machine-login"].slots = slotsOf(manifest.features["machine-login"]).filter((layout) => layout !== ownName);
      }
      for (const name of ["terminal-grid", "machine-login"]) {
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
          const next = removeBlock(tree);
          if (next) writeJson(file, next);
        }
        const references = modReferences(this.layouts(), FEATURES[name].mod);
        if (references.length) {
          throw fail("installer.error.modLinked", { layouts: [...new Set(references.map((ref) => ref.layout))].join(", ") });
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
      const tree = JSON.parse(raw.toString("utf8").replace(/^\uFEFF/, ""));
      if (isIntegrated(tree) && !exists(path.join(this.home, "mods", "terminal-grid", "integration.js"))) continue;
      if (modReferences({ restored: tree }, "usage-bar").length && !this.hasUsageBar()) continue;
      if (modReferences({ restored: tree }, "machine-login").length && !exists(path.join(this.home, "mods", "machine-login", "main.js"))) continue;
      writeWhole(target, raw);
    }
    this.log(t("installer.restored", { from }));
  }

  status() {
    this.checkHome({ needed: false });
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
      // Rebrand: installed under the earlier id and not moved yet (the next install or update moves it).
      const unmoved = name === "toolkit-layout" && entry && integrated === null && exists(path.join(this.home, "layouts", `${EARLIER_TOOLKIT_LAYOUT}.json`));
      const state = unmoved ? t("installer.status.moveLayout", { from: EARLIER_TOOLKIT_LAYOUT, command: `${installerCommand(this.source, this.platform)} update all` })
        : name === CHAT && !integrated ? t(manifest.declined?.includes(CHAT) ? "installer.status.chatDeclined" : this.chatLayout().state === "chat" ? "installer.status.chatUpdate" : "installer.status.chatNone", { command: `${installerCommand(this.source, this.platform)} install chat` })
        : layoutName && integrated === null ? t(name === GIT_LAYOUT ? "installer.status.noGitLayout" : "installer.status.noLayout", { layout: layoutName })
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
    // Rebrand: the Toolkit layout under its earlier id, until the person has switched to grid-toolkit.
    const moved = manifest.features["toolkit-layout"]?.earlier;
    if (moved && exists(path.join(this.home, "layouts", `${EARLIER_TOOLKIT_LAYOUT}.json`))) {
      this.log(`${"".padEnd(14)} ${t("installer.status.earlierLayout", { from: EARLIER_TOOLKIT_LAYOUT, layout: TOOLKIT_LAYOUT })}`);
    }
    // D22: an earlier install's Usage Bar, until an update has taken it out.
    if (manifest.features[RETIRED]) this.log(`${RETIRED.padEnd(14)} ${t("installer.status.usageRetired", { command: `${installerCommand(this.source, this.platform)} update all` })}`);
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
    else if (arg === "--dock") options.dock = argv[++i] ?? "";   // removed in D22: only to say so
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
  return Object.keys(FEATURES).filter((name) => names.includes(name));
}

export function main(argv, env = process.env) {
  // Language first, so even an argument error is in the language asked for.
  const at = argv.indexOf("--lang");
  if (at >= 0) setInstallerLanguage(argv[at + 1]);
  const options = parseArgs(argv);
  const kit = new Toolkit({ home: resolveHome(options, env), app: options.app, force: options.force, keys: options.keys, env });
  switch (options.command) {
    case "install":
    case "update": {
      // D22: the Toolkit no longer has a Usage Bar or a Claude Code statusLine of its own.
      if (options.names.includes(RETIRED) || options.names.includes(CLAUDE_LINK) || options.dock !== undefined) {
        throw fail("installer.usage.gone", { command: `${installerCommand(kit.source, kit.platform)} update all` });
      }
      const known = Object.keys(kit.manifest().features);
      const installed = known.filter((name) => FEATURES[name]);
      const bulk = !options.names.length || options.names.includes("all");
      // `update all` updates what is installed: it never adds a new layout to an existing setup (one
      // with only an earlier Usage Bar included: that is taken out, nothing is added).
      const names = bulk && options.command === "update" && known.length
        ? Object.keys(FEATURES).filter((name) => installed.includes(name)) : featureNames(options.names, true, installed);
      kit.install(names, { rebuild: options.rebuild, bulk });
      console.log(t("installer.install.success", { switch: layoutSwitchCommand(TOOLKIT_LAYOUT, kit.platform) }));
      break;
    }
    case "uninstall": {
      // `usage-bar` and `claude-statusline` stay as names here only to take an earlier install's out.
      const aliases = [RETIRED, CLAUDE_LINK];
      const all = options.names.includes("all");
      const names = options.names.filter((name) => !aliases.includes(name));
      const retire = all || names.length < options.names.length;
      if (names.length) kit.uninstall(featureNames(names, false, Object.keys(kit.manifest().features)), { retire });
      else if (retire) kit.retire();
      else featureNames(names, false);   // names nothing: says what can be named
      break;
    }
    case "restore":
      kit.restore(options.names[0] ?? null);
      break;
    case "backup":
      kit.transaction(() => kit.backup());
      break;
    case "status":
      kit.status();
      break;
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
