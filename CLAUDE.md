# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
npm test                                              # all tests (node --test, test/toolkit.test.js)
node --test --test-name-pattern="cellAt"              # one test by name
./install.sh install all [--lang ko] [--home DIR]     # install into Herdr (default home ~/.config/herdr-app)
./install.sh update terminal-grid machine-login       # reinstall Mods after a change (hot-reloads, no app restart)
./install.sh status
herdr-app check ~/.config/herdr-app/mods/terminal-grid   # check the INSTALLED copy, not the repo folder
herdr-app status                                      # running window: layout, overlays, errors
```

`install.ps1` (Windows) runs the same `install.mjs` (`.\install.ps1 install all`, ...). There is no build or lint step; Node 18+, no dependencies.

The Toolkit layout is the Toolkit's own design (D18, `toolkitBase()` in integration.js), not a copy of Herdr's `main`; its only OS difference is `buttonSide()` (Toolkit buttons right of the tab bar on macOS, left elsewhere, picked by the installer from `this.platform`). Keep all other layout code free of OS branches. A herdr-git `git-tools` built from Herdr 0.1.20's sheet `main` has no `git-tabs` row and stays unintegrated (a Usage Bar row an earlier version docked into it with `--dock` is taken out by the D22 migration, giving the file back). Herdr on Windows runs a `tab.new` argv as `powershell.exe -NoExit -Command "& 'a' 'b' ..."` (one string; the shell stays after the program ends), and its `foreground` is the program while it runs: see `loginMachine()`.

## Layout and install model

- `features/<feature>/mods/<mod>/` is copied by `install.mjs` into `<HERDR_HOME>/mods/<mod>/`. Mod IDs: `terminal-grid`, `machine-login` (the Usage Bar, Mod `usage-bar`, was removed in D22: see below). `git-tools` (herdr-git's layout, optional) and `toolkit-layout` (`layouts/koboolean-toolkit.json` in the Toolkit's own design, written once, rebuilt only with `--rebuild` (plus the one-time D18 move), never switched to) are not Mods: they are layouts the Grid is integrated into, with keys in their own `layout:<name>` section. `all` = `CORE` (toolkit-layout, terminal-grid, machine-login) plus integrations already installed; `update all` = installed features only. Machine Login blocks go only into layouts the Toolkit integrates (`slots` in the manifest; old manifests say `gitSlot`), never into an unintegrated `git-tools`.
- `shared/i18n/` is the single translation source. Herdr Mods cannot import outside their own folder and cannot import JSON, so the installer copies it into each Mod as `i18n/`. Consequence: `herdr-app check` fails on the repo Mod folders; check the installed ones.
- The installer tracks every file it wrote by hash in `herdr-koboolean-toolkit/manifest.json`, backs up before changing anything (`backups/<stamp>/`, Claude settings under `backups/claude/`), refuses to overwrite Mod files the user edited, and must stay idempotent (repeat install = no change, no new backup).
- `transaction()` snapshots every file a run may write (Mod files, the `i18n/` copies, manifest, keys, settings, layouts) and on an error puts them back, removes files and folders the run created and the empty `herdr-koboolean-toolkit/` it made for its lock. Preconditions that need no writes (e.g. `layouts/git-tools.json` for `git-tools`) are checked before the first copy. Add any new written path to its target list.
- `status` judges `git-tools` and `toolkit-layout` by their layout file and `isIntegrated()`, not by the `terminal-grid` Mod folder.
- Removing `toolkit-layout` compares `shapeKey()` (ids, types, contents; not sizes, hidden, active) of the layout without Toolkit nodes against the one recorded when built: hand edits keep the file unless `--force`. The layout on screen is never rebuilt or removed. Contents are compared with sorted keys and f32 numbers (`Math.fround`), because Herdr writes the file back that way after the Grid bar's `layout.set` (seen on Windows: `veil` 0.15 became 0.15000000596046448); manifests from before that recorded `shapeKey(..., { raw: true })` and are still accepted.
- Commands shown to the person (installer messages) take the installer from `installerCommand()` through a `{command}` placeholder: never write `./install.sh` or `install.ps1` into a catalog string.

## Herdr Mod runtime rules that shaped this code

Read `~/.config/herdr-app/AGENTS.md` and `herdr.d.ts` / `gpui-kit.d.ts` for the API. Non-obvious rules this code depends on:

- Module scope is shared by every copy of a Mod and outlives them. Closing a copy (layout switch, overlay close) cancels its pending host calls, and a cancelled task's promise never settles, so `finally` never runs. Any module-level "busy" flag must have an owner (released in the copy's `close()`) and an expiry. See `layoutWrite`/`writing()` in `terminal-grid/main.js`. A stuck latch here once froze the whole Grid command loop (and with it cmd-w, cmd-alt-arrows, cmd-alt-g in git-tools). Don't rely on it across a bar and its popup, though: on Windows a popup ran with its own module state and its own `localStorage`. What every copy must show goes through `shared()`. Herdr doesn't make `shared`/`setShared` atomic (whole-value writes; a race between copies was suspected but never reproduced).
- `localStorage` is per Mod *and props*, so a popup copy sees different storage than the bar. Settings every copy must see go in `shared()`/`setShared()` (`koboolean-toolkit.language`, `terminal-grid.state`). `setShared` re-renders every Mod.
- No `setTimeout`; use `cx.timer` / `cx.sleep`. Never keep a `cx` past its callback.
- Mods cannot draw over a terminal block or receive its presses; `on_window_mouse_move` / `on_window_mouse_up` on a Mod element do observe the whole window (including over terminals) with the element's window-space `bounds`.

## Terminal Grid (`features/terminal-grid/mods/terminal-grid/`)

- `core.js`: pure state and layout-tree functions (no Herdr imports), shared by the Mod, the installer and tests. State `{ preset, cells, removed, ratios, fonts, zoom }` lives in shared key `terminal-grid.state`, always passed through `normalize()`. A cell only *views* an existing terminal (`{ terminal: address }` block); nothing starts, moves or kills shells.
- `integration.js`: judges a layout by its nodes, never its name or the OS. The one active-tab block (`content.tab === "active"`, `main`) is wrapped in stack `tg-git-terminal-mode` (normal tab vs `tg-grid`) wherever it sits. Legacy layouts (herdr-git's `git-tabs` row, Herdr 0.1.18): the tab bar goes in stack `tg-tab-mode` (tabs vs Grid toolbar) and the mode button in `git-tabs`. Sheet layouts (Herdr 0.1.20 `main`, same on macOS and Windows; real Windows files in `test/fixtures/windows/`): the `sheet-tabs` block goes in stack `tg-tab-mode` too, kept as it is, and the mode button (and, in older layouts, herdr-git's widget and Git buttons) sits in the `toolkit-status` row above `work-bottom`, removed when empty. D9-2 (replaces D-U3, which kept the tab bar in Grid mode): normal tabs and the Grid toolbar never show together in either shape; the toolbar block has `window_drag` and draws Files/Changes and, when `window().buttons`, the window buttons (`window.minimize|maximize|close`). Sheet layouts from before this carried the toolbar inside the Grid (`inline`): `configureToolbar()` moves it out on the bar's next sync, keeping `normalFont`. Anything ambiguous (two active-tab blocks, no tab bar) throws before a write. The stack must not carry `window_drag` (nested `window_drag` made a title-bar double-click maximize twice). Its errors carry a `code` the installer translates.
- `main.js`: one class, many roles from `props().role` (`bar`, `controls`, `header`, `empty`, `picker`, `presets`, `cell-actions`, `measure`). Only the long-lived `bar` copy writes the layout: `queueSync` → `sync` → `writeLayout`, which shells out to `herdr-app do layout.set` (JS host arguments are limited to 16 nesting levels). Transient copies (popups, headers) only `save()` state; the bar reconciles the tree. Hovering must not write state, layout or files.
- In git-tools, key bindings such as `cmd-w` and `cmd-alt-arrows` are routed to `terminal-grid.*` commands handled by the bar's `nextCommand()` loop, so that loop must never block. Direction keys: every global key bound to `pane.go:<dir>` is routed in the layout's own section (Herdr's Windows keymap uses `alt-arrows` and `alt-h/j/k/l`, macOS `cmd-alt-arrows`); the bindings decide, never the OS (D14).
- D9: the bar leaves the Grid when the selected space/tab (`focused()`) changes to a tab's pane (`pane` set). D9-1: also when the space/tab stay but the keyboard moves from a Grid cell (no `pane`) to a tab's pane while that cell's terminal still exists (re-picking the shown agent). Herdr 0.1.20 has no click or selection event for Mods: re-picking the shown space changes nothing (BLOCKED_UPSTREAM), nor does re-picking the shown agent while no Grid cell has had the keyboard. A `focused()` of null is skipped, never stored as a selection (D16 hardening). D23: only a change between two looks taken in Grid mode counts (`selectionOnGrid`): the bar renders only when Herdr redraws it, so its last look may be from normal mode before a space changed with no frame between (locked screen, hidden window, a command); that once made the Grid leave on its first frame. The Grid button, its shortcut and `terminal-grid.toggle` share `switchMode()`: in Grid back to normal, a saved state (`terminal-grid.state` in shared state) straight back, none yet the rows-and-columns picker; sizes change from the toolbar's `tg-presets`.
- Drag & drop: drags start only on a header title; each header/empty copy reports its window box during a drag and `cellAt()` maps the pointer to a whole cell (header + terminal area). `t` is the theme in this file; the translator is `tx`.

## Usage removed (D22)

- The Toolkit has no Usage Bar and measures no AI usage: that is an external Usage Mod's job (never a dependency, never installed, read or refreshed by the Toolkit, and Toolkit `update`/`uninstall` never touch it). Don't add usage code, slots for usage Mods or compatibility shims back; D8, D12, D13 and D20 are SUPERSEDED_BY_REMOVAL.
- What stays is only the migration of earlier installs, `retireUsage()` in install.mjs, run by every install/update and by `uninstall usage-bar|claude-statusline|all` (`retire()`). Order: the Claude Code statusLine first (`releaseStatusLine`: only the exact command `install claude-statusline` wrote for *this* home, `linkedCollector()`, is the Toolkit's; a wrapped one comes back from `claude-statusline.json`; settings backed up to `backups/claude/`), then the Toolkit's blocks (`tg-toolkit-usage` via `removeUsageSlot`, `--dock` rows via `undockUsage`), its files by manifest hash (recorded originals of an earlier Usage Mod written back, edited files left), the collector's caches (`.claude-quota.json`, `.claude-account.json`, temporaries; the lock only when older than 5 s), the Mod folder only when nothing but app-written files is left.
- Claude Code (2.x) re-reads `settings.json` at once: verified on macOS with four running sessions (a harmless extra argument appeared in every session's statusLine process within a second). So once the statusLine is restored, no session runs `collect.mjs`. When it can't be restored (settings not JSON, not writable, or a command of the person's own still naming the collector: `runsCollector`), `collect.mjs`/`protocol.mjs` and the caches stay, recorded with `pending` in the manifest entry, and the next run retries. Never add a stub collector.
- Shared-state keys the Usage Bar wrote (`koboolean-usage.*`, the external Mod's `usage-bar.snapshot`) are left; Herdr owns `shared.json`.
- Do not copy code or assets from the earlier third-party Usage Bar (no redistribution license; see THIRD_PARTY.md). Restoring its files from a person's own backup during migration is the only contact.

## herdr-git, optional (D17)

- Never required. `gitSource()` (install.mjs) takes herdr-git as usable only with its Mod in `mods/git-tools` that passes `herdr-app check` and its `git-tools` layout holding `git-log` and panel-body's git views; `gitPanels()` then copies those nodes (herdr-git's own ids, so its Mod finds them) into the Toolkit layout, authored hidden (a hidden block whose Mod is missing stays hidden, so the layout survives herdr-git's removal), and takes them out on the next install/update when herdr-git is gone (`toolkit-layout.git` in the manifest holds the original `changes`/`files` contents). Never copy herdr-git code or write its `git-tools` layout.
- Buttons: block `tg-git-buttons` (Grid Mod, role `git`) right before `tg-bar`: in the D18 top row `toolkit-top`, in `toolkit-status` in older sheet layouts. They run herdr-git's own steps (`layout.select panel-body changes` + `layout.show panel`; `layout.toggle git-log`), skip Changes while Herdr's tab bar shows one (`workspace.panels`), and hide when `mods/git-tools/mod.json` can't be read (checked at start and once a minute). `fitGit()` resizes the block to what it shows (`layout.resize`, only on change).
- D21: herdr-git's branch widget is its own public view (`{ mod: "git-tools", props: { view: "vcs-widget" } }`, block `git-vcs-widget`, from its git-tools layout when it has one), placed right before `tg-git-buttons`, authored `hidden`; the Grid Mod's `git` copy shows/hides it with herdr-git's Mod (same check as the buttons), and `measureRow`/`topRoom` size it (240, 140, 0 px: Git labels give way first, then the widget's width, the widget, the Git buttons, the mode buttons). `addGitWidget()` adds just that node to layouts that got the panels before D21. It follows the focused terminal or Grid cell through herdr-git's own `whereFocused()`, like its panels. Herdr's tab bar draws Files and Changes in one block, so the widget can't sit between them.
- herdr-git on native Windows fails for local folders (`exec("env", ...)`, no `env` on PATH); remote folders work. Its limit, not ours.

## Toolkit layout design (D18, D19)

- `toolkitBase()`: the macOS git-tools look from Herdr's shipped Mods only (workspace-chrome brand/footer, spaces, agents, tabs, pane, files, changes, workspace-status), Herdr 0.1.18 `main` placement. Top row `toolkit-top` = `tabs` (later in stack `tg-tab-mode`) + the Toolkit's blocks (`buttonSide`); bottom row `status-row` = Herdr's `status` alone. Herdr 0.1.20's `tabs` draws the Windows window buttons at its own right end and takes nothing after them (BLOCKED_UPSTREAM for right-hand placement on Windows); never copy or replace it.
- Migration (`migrateToolkit`, `settleMigration` in install.mjs) was approved for D18 only: an earlier-design layout still as built (`ownToolkit`) moves once, carrying Grid, sizes, Git panel state and root fields; hand-edited ones are kept; new Herdr errors after the write throw so `transaction()` restores. Manifest `toolkit-layout.design` = 18. Don't add more automatic rebuilds.
- D19: Mods aren't re-rendered on a window resize, so the 0 px tall `tg-top-meter` (role `measure`, axis `row`) under the top row reports its width; `measureRow` → `topRoom()` decides Git labels/icons/hidden (`terminal-grid.top-room` in shared state) and the mode block's 0/60 px, writing only on change, so the tab bar keeps `+`, Files/Changes and the window buttons whole. The Grid toolbar keeps Files/Changes and window buttons in a `flex_none` group (`tg-bar-fixed`); its tools shrink first.
- Pane gaps (a sheet option) doesn't exist in this design; leave the setting alone.

## Machine Login (`features/machine-login/mods/machine-login/`)

- `login.js` is pure (shared with the installer and tests); `main.js` is the sidebar block `toolkit-machine-login` under Spaces in git-tools. It lists machines in `needs_login` from `hc machine ls --json` (15 s, 3 s while a login runs) and runs `hc machine login <name>` with `tab.new` in a *local* space. The machine name only ever travels as argv (`$1` of a fixed `/bin/sh` script; Windows runs hc directly, and `terminals()` then shows it inside PowerShell's `-Command "& 'hc' 'machine' 'login' '<name>'"`, which `loginMachine()` also recognises; the tab stays at a PowerShell prompt after hc ends).
- A copy only starts once its block has shown, so the block is never `hidden`: with no rows it is resized to 0 px. Login terminals are found again from `terminals()` argv (verified on Herdr 0.1.20: exact argv array; `hc ls --json` itself omits argv); no stored state. Click claims follow the owner + expiry latch rule. `hc()` has no timeout or cancel: only the latest check's answer counts (generation) and at most two checks stay unanswered.

## i18n

`shared/i18n/locales/en.js` is the reference catalog; `ko.js` must have the same keys and `{placeholders}`. Feature code uses semantic keys only; tests fail on hard-coded Korean in feature code, missing keys, or placeholder mismatches. The installer translates with `--lang`, which never changes the UI language. README.md (English) and README.ko.md (Korean) must stay in sync.

## Tests

`test/toolkit.test.js` loads Mod `main.js` files in a `vm` context with imports stripped and Herdr host functions stubbed (`loadMod`, `gridHarness`, `dragHarness`, `loginHarness`, `renderTexts`); the i18n module is injected automatically. When a Mod starts importing a new host function, add it to the relevant harness bindings. Installer tests use temporary homes via `fixture()` / `standalone()`, each with its own `CLAUDE_CONFIG_DIR` (never the real Claude settings); `preD22Usage()` builds what an install before D22 left (files, manifest, slots, statusLine, caches) and `oldUsageSlot()` the slot it added.

The suite runs on Windows too: use `fileURLToPath(new URL(...))`, never `.pathname` (it gives `/C:/...`); keep one PATH key in a child env (Windows spells it `Path`); Windows keeps no POSIX mode bits and creates symlinks only with Developer Mode or admin rights. Only tests that need `/bin/sh` or PowerShell may skip by platform.

## Git policy (this repository)

## Verification policy

- Verify UI yourself first: Herdr's CLI (`herdr-app status|ls|shot|do`), the layout files and, on Windows, real mouse and keyboard input through Win32 from PowerShell (verification only, never in product code). Ask the person only for what can't be driven, and keep their reports apart from what was observed.
- Leave the person's setup as it was in use: the Toolkit installed, its layout active, their settings, terminals and machine connections untouched. Restore any setting changed for a check; never close their terminals or the window.
- Never repeat a real Machine Login, type a password, or disconnect a machine to test.
- Official Herdr APIs and documented commands only; when one is missing, record it (BLOCKED_UPSTREAM) instead of working around it.

- `git add`, `commit` and `push` are allowed once the work is done and verified (`npm test` passes, and for Mod changes the installed copies pass `herdr-app check`); no separate approval is needed per commit.
- Commit only files that belong to the current task; never sweep in someone's unrelated local changes. One commit per logical unit (e.g. docs separate from code fixes). Commit messages in English.
- Never rewrite history: no force push, `reset` of published commits, `rebase` or amending pushed commits.
- Creating tags or publishing releases needs the user's explicit approval.
- If verification fails or a serious defect is unresolved, do not commit or push; report instead.
