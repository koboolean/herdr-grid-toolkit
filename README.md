[English](README.md) | [한국어](README.ko.md)

# herdr-koboolean-toolkit

A local toolkit that adds a Cross-Space Terminal Grid, an AI Usage Bar and a Machine Login button to Herdr. It brings its own layout, **Koboolean Toolkit**, built from Herdr's default layout, and can also integrate with herdr-git's `git-tools` layout. Existing shells and agents are shown as Herdr's own terminal blocks.

[GitHub repository](https://github.com/koboolean/herdr-koboolean-toolkit)

## Requirements

- Herdr 0.1.18 or later and Node.js 18 or later. Open Herdr once before installing, so it writes `layouts/main.json`.
- [herdr-git](https://github.com/ukkiee/herdr-git) is **optional**: install it only if you want the Toolkit inside its `git-tools` layout too.
- Before installing, check `herdr-app --version`, `hc --version` and `herdr-app status`.
- On Windows: Node.js (for example `winget install OpenJS.NodeJS.LTS`). Git for Windows is needed for herdr-git, and Claude Code runs a statusLine through its Git Bash when it is there. See [Windows](#windows).

## Install and update

| Task | macOS | Windows PowerShell |
|---|---|---|
| Install | `./install.sh install all` | `.\install.ps1 install all` |
| Update | `./install.sh update all` | `.\install.ps1 update all` |
| Status | `./install.sh status` | `.\install.ps1 status` |
| Backup | `./install.sh backup` | `.\install.ps1 backup` |
| Restore settings | `./install.sh restore BACKUP_NAME` | `.\install.ps1 restore BACKUP_NAME` |
| Add the Toolkit layout to an existing setup | `./install.sh install toolkit-layout` | `.\install.ps1 install toolkit-layout` |
| Rebuild the Toolkit layout from Herdr's current main | `./install.sh install toolkit-layout --rebuild` | `.\install.ps1 install toolkit-layout --rebuild` |
| Integrate with herdr-git's git-tools (optional) | `./install.sh install git-tools` | `.\install.ps1 install git-tools` |
| Remove the Grid integration from git-tools | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |
| Link Claude Code usage | `./install.sh install claude-statusline` | `.\install.ps1 install claude-statusline` |
| Unlink Claude Code usage | `./install.sh uninstall claude-statusline` | `.\install.ps1 uninstall claude-statusline` |

`install all` installs the Toolkit layout (`toolkit-layout`), the Terminal Grid Mod, the Usage Bar and Machine Login; herdr-git is not needed. It adds the `git-tools` integration only when that is already installed. `update all` updates **what is installed** and never adds a feature: an existing `git-tools` setup stays as it is and gets no new layout until you run `install toolkit-layout`. With nothing installed yet, `update all` works like `install all`. Name features to install them one by one: `toolkit-layout`, `terminal-grid`, `usage-bar`, `machine-login`, `git-tools`. `uninstall all` removes everything the Toolkit installed (never herdr-git itself). A layout that already used a Usage Bar keeps the same Mod ID, and `uninstall usage-bar` restores the entry file that was there before.

Use `--home` or `HERDR_APP_HOME` for another Herdr settings folder. The installer prints the backup it makes before each change, and restoring brings layouts and key bindings back.

Backups are kept under `herdr-koboolean-toolkit/backups/` in the settings folder; manifests and backups of the earlier `herdr-toolkit` name are read too. `restore BACKUP_NAME` restores keys, settings and personal layouts. Mod files and shared-state snapshots are kept in each backup, and removing a feature restores an earlier Usage Bar entry file. `status` shows the app connection and the current layout.

`restore` without a name uses the oldest backup still on disk, which is the state before the Toolkit first changed anything. A backup is made only when something changes, and `restore` backs up the present state first, so repeating it keeps going back to the same state. Limits: if you delete the oldest backup folder, the next oldest one is used and it no longer means "before the Toolkit"; restore puts back only `keys.json`, `settings.json` and personal layouts that still exist (Mod files, `shared.json` and Claude Code settings are not restored, and layouts made later are not removed); and it doesn't remove installed features, so use `uninstall` for that.

To add a Usage Bar row at the bottom of another personal layout, use `--dock LAYOUT` (`./install.sh install usage-bar --dock mine` for `layouts/mine.json`). Herdr's shipped layouts (`main`, `terminals`, `win98`) are refused. The row is added once and recorded in the manifest, and `uninstall usage-bar` takes it out again.

## The Toolkit layout and herdr-git

`install all` (or `install toolkit-layout`) writes `layouts/koboolean-toolkit.json`, shown as **Koboolean Toolkit**, as a personal copy of Herdr's own `main` on this computer with the Toolkit added. Herdr's shipped layouts are read-only and replaced on every start, so the Toolkit never edits `main` itself. The new layout is not switched to: pick it with Ctrl+Shift+L (or `herdr-app do layout.switch '{"name":"koboolean-toolkit"}'`). It starts at default sizes and options, since your clicks and Settings > Look choices on `main` aren't copied.

- Updates keep the layout as it is, even after Herdr updates `main`. `install toolkit-layout --rebuild` builds it again from the current `main`; the previous file goes into the backup first, so hand edits there aren't lost. Rebuilding or removing it is refused while it is the layout on screen.
- `uninstall toolkit-layout` removes the file and its keys. If you changed its structure by hand (added or removed blocks), it is kept, and `--force` removes it anyway after a backup; sizes, folds and the Grid's own state don't count as changes.
- The Toolkit works with two layout shapes, told apart by their nodes, not by the OS: Herdr 0.1.20's **sheet** layout (`sheet-tabs`, `sheet-side`, `sheet` and `work-bottom`; the same `main` on macOS and Windows), and herdr-git's `git-tools` made from Herdr 0.1.18 (`git-tabs`, `work-body/main`, `status-row`). In a sheet layout, the Grid button and the Usage Bar share a 28 px row above `work-bottom`. In both shapes, normal tabs and the Grid toolbar never show together: in Grid mode the Grid toolbar takes the tab bar's place (Herdr's tab bar block itself is kept and comes back when you leave), with Files/Changes and, where the system draws none, the window's minimize, maximize and close buttons; it drags the window like the tab bar. This replaces the earlier decision (D-U3) to keep the tab bar in Grid mode, which showed two toolbars at once. A layout with more than one active-tab block, no tab bar or no single Spaces list is refused before anything is written.
- herdr-git is optional. `install git-tools` integrates the Grid into its layout (either shape), and the Usage Bar and Machine Login then go there too; herdr-git's Git panel (`git-work`, `git-log`, its panel views) is left alone. Without `install git-tools`, the Toolkit never touches `git-tools`. A Usage Bar row already added with `--dock` stays where it is, and a layout never gets a second Usage Bar.

## Windows

Checked on Windows 11 with Herdr 0.1.20 and hc 0.1.23 (details under [Verified and not verified](#verified-and-not-verified)). `.\install.ps1 install all` there builds the Koboolean Toolkit layout from Herdr's Windows `main` without herdr-git and without switching to it; the Grid, the Usage Bar and Machine Login run in it, and an existing herdr-git `git-tools` with a docked Usage Bar is left as it is. Claude Code usage: `.\install.ps1 install claude-statusline` (see [Linking Claude Code](#linking-claude-code)).

## Language

The Toolkit's default language is English, and Korean is also available. When nothing is set, or the value isn't supported, English is used.

- **Toolkit UI:** choose `English | 한국어` at the bottom of the Grid size popup (the grid icon) or of the Usage Bar details popup (click a service chip). Terminal Grid and the Usage Bar share one setting (Herdr shared state `koboolean-toolkit.language`) and switch at once, without restarting Herdr. Grid layout, ratios, font sizes, Usage Bar folding and visibility, the usage cache and the Claude link are left as they are.
- **Installer:** pick its message language with `--lang en|ko` (`./install.sh install all --lang ko`, `.\install.ps1 status --lang ko`). It defaults to English and never changes the Toolkit UI language.
- Updating from an earlier version without a language setting shows English. If you had explicitly set Terminal Grid's earlier language value (`terminal-grid.lang`), it keeps being used. Repeated installs and updates never overwrite the language setting.
- Times use your local time zone: English uses a 12-hour clock (`Dec 3, 9:21 PM`), Korean a 24-hour clock (`12월 3일 21:21`). Space, tab and shell names, service names (Claude Code, Codex, Gemini CLI), commands and settings keys are never translated.

Herdr 0.1.18 has no language setting or translation API for Mods, so the Toolkit keeps its own. If Herdr adds an official language setting, a System option and the official language source will be considered.

## Terminal Grid

1. Click the grid icon (in the bottom row of the Toolkit layout, or in herdr-git's `git-tabs` row). Move the pointer over 1–10 rows and 1–10 columns and click to apply. The Grid toolbar changes the arrangement too.
2. In an empty cell, the add button searches spaces, tabs and terminals by name. In a narrow cell, the ellipsis button opens the cell's actions.
3. Drag the borders between cells to change row heights and the column widths within a row. The even-split button restores them.
4. Fonts follow the terminal area and split ratios. `−` and `+` set 7–32 px, and `↺` goes back to the automatic size.
5. The terminal icon brings the tab list back. When the key is free, `Cmd+Alt+G` on macOS or `Ctrl+Shift+G` on Windows toggles the Grid. In the Grid, every key you use for moving between panes (`pane.go`) moves between cells instead: `Cmd+Alt+arrows` in Herdr's macOS keymap, `Alt+arrows` and `Alt+H/J/K/L` in its Windows keymap.
6. Picking a space, an agent or a tab in the sidebar or tab bar while the Grid shows leaves the Grid and shows what you picked; the Grid's cells stay for the next time. Herdr gives Mods no event for those clicks, so the Grid reacts to what they change: the selected space or tab, or the keyboard moving from a Grid cell to the pane of the agent already shown (picking that agent again leaves the Grid too). Picking the space already shown changes nothing Herdr reports, so it keeps the Grid; use the Grid button or its shortcut. Focusing a Grid cell, folding or resizing the sidebar, menus, status changes, a cell whose terminal ended and the Usage Bar never leave it.

Shrinking the Grid remembers the slots that are no longer visible and brings them back when it grows again. Rows and columns, size ratios and manual fonts are kept per arrangement. Switching modes never changes where a shell lives or its PID.

### Moving cells and irregular layouts

Drag a cell by its header title and drop it on another cell: on its header, anywhere over its terminal, or anywhere in an empty cell. Dropping on an assigned cell swaps the two; dropping on an empty cell moves the terminal there and empties the cell it came from. Drags start only from headers, so text selection, scrolling and mouse input in terminals work as usual. While dragging, an empty target cell is highlighted as a whole with `Move here`, and an assigned target cell's header is highlighted with `Swap terminals`. Dropping outside the Grid or pressing Escape cancels. Herdr's API doesn't let a Mod draw over a terminal block, so an assigned cell's highlight is shown on its header.

The `+` in the middle of an empty cell opens the terminal picker. An assigned cell's `×` unassigns its terminal, and a second `×` removes the empty cell; the last empty cell always stays. The other cells of the row grow into the space, and when a row is empty the remaining rows take its height. The toolbar's add-cell button restores removed slots one by one, or pick a full rectangle again with the rows-and-columns picker.

With removed cells, the toolbar shows how many cells are left. Cell IDs follow the slots of the original rows-and-columns arrangement and don't change when cells are removed or moved within it. Placement, removed slots, split sizes and manual font sizes are stored in Herdr's local shared state. Each placed shell is checked against its current space, tab, pane and machine.

## AI Usage Bar

| Service | Shows | Authentication and source |
|---|---|---|
| Claude Code | The account's 5-hour and 7-day limits, reset times, when values were last received | Your existing `claude auth status` and the `rate_limits` Claude Code passes to a statusLine (claude.ai Pro and Max). Before linking: `Setup required`; after linking, before the first reply: `Waiting for data` |
| OpenAI Codex | The limit windows the service reports, usage and reset times | Your existing ChatGPT login and the App Server's `account/rateLimits/read`. With an API key only, account limits are N/A |
| Google Gemini CLI | Whether the CLI is installed; usage is `Not supported` | `gemini --version`. Gemini CLI has no command that reports usage limits; see `/stats model` in a running Gemini CLI |

`‹`/`›` on the left folds and unfolds the usage area. While folded, or while the window is hidden, automatic checks pause; unfolding checks only the services that are due. Refresh on the right checks Codex and Gemini again and re-reads the last values Claude Code sent. The icon spins while a check runs, and each service runs one check at a time. Clicking a service chip opens a popup with per-service bars, time left until reset, last update or receipt, per-service refresh, visibility, the remaining-time option and the language choice. As the bar gets narrower it drops remaining time, then bars, then long service and window names; what is dropped stays in tooltips and the popup. Failed checks back off per service, and the last good values are marked `*`. The Toolkit never sends a model request to check usage.

### Linking Claude Code

The only official way Claude Code hands personal plan limits to another program is the standard input of a statusLine command; no separate query command or public API is documented. So Claude Code's `settings.json` needs one statusLine entry, and the installer changes it only when asked by name (`install all` leaves Claude's settings alone and only prints a hint).

- Before a change, a uniquely named backup goes to `herdr-koboolean-toolkit/backups/claude/settings-<time>.json`. Other settings and the file's permissions are kept; the file is written to a temporary file and then replaced.
- An existing statusLine is wrapped, not removed: your command still runs with the same input and still draws the line, and the Toolkit only saves the limits from that input. Your command is kept in `herdr-koboolean-toolkit/claude-statusline.json`. A statusLine that isn't a command, or a settings file that isn't valid JSON, is left untouched and the link stops.
- Without an existing statusLine, the Toolkit's command prints nothing, so Claude Code's status line stays empty as before.
- `uninstall claude-statusline` (and `uninstall usage-bar`, `uninstall all`) restores the earlier statusLine only while the current one is the Toolkit's. If you changed it since, it is left as it is.
- The command records the absolute `node` from PATH and the path of `collect.mjs`, quoted, with forward slashes. `status` shows the link state.
- On Windows Claude Code runs a statusLine through Git Bash when Git for Windows is installed, else through PowerShell. The installer writes the form that shell accepts (PowerShell needs its call operator: `& "node" ...`), and your own wrapped statusLine runs through that same shell, never cmd.exe. Git Bash is `CLAUDE_CODE_GIT_BASH_PATH` when that names an existing `bash.exe`, else the `bin\bash.exe` of the Git whose `git.exe` is on PATH; a `bash.exe` in System32 is WSL's and is never used. If you install or remove Git for Windows later, run `install claude-statusline` again.

Values arrive when Claude Code finishes a reply. With several sessions, the most recently received values win, and an older payload never replaces a newer one. While Claude Code isn't used, the last received values stay; after 15 minutes they are marked `*` in a warning color and the tooltip says `Stale data (received … ago)`. Refresh does not check the account again.

**Several computers.** The limits belong to your Claude account, but Claude Code hands them only to the statusLine on the computer where it runs, so a computer where you aren't using Claude Code would keep its last value. The Usage Bar therefore also reads the Claude cache of every connected Herdr machine (`hc machine ls`) once a minute with Herdr's remote file read, and shows the newest one. The tooltip names the machine it came from. It is used only when that machine's Toolkit recorded the same Claude account: each collector keeps a one-way key of `claude auth status`'s account (`.claude-account.json` beside the cache, a hash, never the email or org id), and a machine without one, or with another account, is never used. Whole caches are compared by when Claude Code sent them, never by the highest value, so a reset shows at once; a time far in the future is ignored. Refresh reads them at once too, without waiting for the minute; it can't make a machine's cache newer than its Claude Code last sent. When this computer signs out, can't tell its account, or signs in to another account, remote values stop at once, and a cache received before a machine's account changed is treated as the earlier account's. Each machine has at most one read waiting (two if one never answers), and a slow or unreachable machine never holds up this computer's own values. The cache is looked for in the machine's home under `.config/herdr-app` or, on Windows, `AppData/Roaming/herdr-app`; a Toolkit installed under another `HERDR_APP_HOME` there isn't found. Both computers need this version of the Toolkit. [Claude Code status line](https://code.claude.com/docs/en/statusline) · [Codex App Server](https://developers.openai.com/codex/app-server/) · [Gemini CLI commands](https://geminicli.com/docs/reference/commands/)

## Machine Login

When a machine you added with `hc machine add` needs a login, Herdr shows `needs a login: run hc machine login <name>` with Copy. Machine Login adds a row under Spaces in the sidebar (of the Toolkit layout, and of `git-tools` when integrated) for each such machine, with a **Login** button that runs that command for you:

- It runs in a new tab of a space on this computer, even when the shown space is on another machine (with no local space, a new one is made), and that terminal gets the focus. You type the password or code into `hc` there; the Toolkit never reads, stores or passes it.
- The machine name comes from `hc machine ls` and is passed as an argument, never inside a shell command. Names `hc` wouldn't give (outside `a-z 0-9 . _ -`) are refused.
- On success the terminal closes by itself. If the login fails or you press Ctrl+C, the message and `hc`'s exit code stay on screen until you press Enter. While it runs the row says `Logging in…` and the button becomes **Open**, which shows the same terminal: one machine never gets a second login terminal.
- Only machines in `needs_login` get a row. Connected machines, this computer and unreachable machines (a network problem a login wouldn't fix) don't. If `hc machine ls` doesn't answer, a row shows `Status unknown` rather than guessing. With no row the block is 0 px high.
- The state is checked every 15 seconds (as the Spaces sidebar does), every 3 seconds while a login runs and for 2 minutes after a click, and at once when a login terminal closes. Herdr has no machine-state event for Mods. Only the latest check's answer counts; one unanswered for 30 seconds shows `Status unknown`, and since a Mod can't cancel `hc`, at most two unanswered checks are ever left running.
- In Grid mode it first switches back to the tab view (as the Grid's "go to source" does) and opens the terminal once that's done. Cells and Grid settings are kept; it doesn't return to the Grid afterwards.
- On Windows there is no `/bin/sh`, so `hc machine login <name>` runs directly. Herdr 0.1.20 on Windows starts a tab's command as `powershell.exe -NoExit -Command "& 'hc' 'machine' 'login' '<name>'"`: the login is recognised in that form while `hc` runs in front, and when it ends its messages stay above a PowerShell prompt and the tab stays open until you close it.

`uninstall machine-login` removes only its sidebar block and Mod files.

## Troubleshooting

- If the toggle button doesn't appear, check `./install.sh status` for what is installed and the current layout, and the `errors` of `herdr-app status`. For `git-tools`, `status` tells a missing `layouts/git-tools.json`, a layout without the Grid, and the integration apart.
- An install that fails changes nothing: files it wrote are put back or removed, including the copied `i18n/` files and folders it made. A backup it made before failing stays (it holds the state before the run). A `git-tools` install without `layouts/git-tools.json` stops before writing anything; features that don't need it still install.
- If a Usage Bar service shows `Setup required`, `Waiting for data`, `Not supported` or similar, its tooltip and the details popup say why and what to do. When a command fixes it, the popup shows the whole command (it works from any folder) with a Copy button.
- If every Usage Bar service shows `Node.js not found` (or `Refresh failed` on 0.3.0 and earlier), Herdr could not start Node.js. Herdr opened from the Dock or Finder does not get the PATH your shell profile builds, so a Node.js installed through nvm, fnm, volta or asdf is invisible to it. The installer records the absolute path of the Node.js it ran with in the installed `mods/usage-bar/runtime.js`; run `./install.sh update usage-bar` after first installing, and again after removing that Node.js version.
- Run `herdr-app check` on the installed Mod folders (`<HERDR_HOME>/mods/terminal-grid`, `.../usage-bar`). Their translations (`i18n/`) are copied from the repository's `shared/i18n` at install time.

## Verified and not verified

- On macOS with Herdr 0.1.18, commands verified 4×5 and 3+2 irregular layouts, swapping, moving and restoring shells, shrinking and growing, and returning to the earlier tab. Test shells in two separate spaces confirmed PTY input and output, unchanged PIDs and PTY size changes when cells grow.
- 10×10 is the limit inherited from earlier Herdr 0.1.18 macOS checks; readability depends on the window size. Herdr's font API applies to the layout root, so the Grid font can also affect open Files and Changes previews. Back in normal mode, the layout's earlier font returns.
- Real mouse and keyboard events on macOS verified Grid buttons, picker hover, whole-cell drag and drop, text copy and paste, Usage Bar buttons, switching between English and Korean, the Light, Dark and System themes, and maximizing and restoring the window by double-clicking the top bar in both modes.
- Machine Login on macOS with Herdr 0.1.20: a real login from the sidebar button (a machine that needed a login after its Tailscale connection was stopped and restored) was verified by the user. Checked on the installed Mod: its 0 px block runs and checks every 15 seconds, and `terminals()` reports each terminal's exact `argv`, which finds login terminals again. Exit codes, Ctrl+C, names, duplicate clicks, Grid mode, a remote shown space and late or missing `hc` answers are covered by tests with synthetic machines, terminals and a fake `hc`, not each tried in the app. Linux and Windows have not been verified.
- Restoring after an app restart and SSH have not been verified.
- Windows 11, Herdr 0.1.20, hc 0.1.23, Node.js 26, Git for Windows: `npm test` passes (the `/bin/sh`-only Machine Login wrapper test is skipped). In the app, the Usage Bar docked in `git-tools` showed Claude Code's 5-hour and 7-day values received through the statusLine, and Codex and Gemini CLI as `Not installed` (looked up on `PATH` × `PATHEXT`). A real Claude Code session ran the linked statusLine through Git Bash (bash 5.2, `MSYSTEM=MINGW64`). A failed `install all` left the settings folder unchanged. That was before the Toolkit layout existed. Not verified on Windows yet: the Toolkit layout, the sheet-layout Grid and Machine Login, `install all` without herdr-git (all tested only against the real Windows layout files in `test/fixtures/windows/`), Claude usage read from other machines, a real Claude Code session on a Windows without Git Bash (the PowerShell form is tested by running the same command lines), themes, the Korean UI and display scaling.
- Windows 11, Herdr 0.1.20, hc 0.1.23, after the standalone change: `npm test` passes (the `/bin/sh`-only test is skipped). On the existing herdr-git setup with a docked Usage Bar, `update all` updated only the installed Usage Bar and changed no layout, key or setting. `install all` made `koboolean-toolkit.json` from the Windows `main` without switching to it, added only its own key section, left `main`, `git-tools`, its dock, settings and the Claude statusLine unchanged, and a repeat changed nothing and made no backup. Through Herdr's commands and window captures: the layout shows the sheet sidebar, the tab bar with the window's own buttons, and the bottom row with the Usage Bar and the Grid button; the Grid enters and leaves (`terminal-grid.toggle`, the action of `Ctrl+Shift+G`) with the tab bar kept; selecting another space or another tab leaves it, while hiding and showing the sidebar and `pane.go` don't. `uninstall toolkit-layout` is refused while the layout is shown, and otherwise removes only that layout and its key section; `install toolkit-layout` and `--rebuild` (with a backup) didn't switch layouts. After `app.restart` the layouts, all terminals including a running Claude Code session, the machine connection, settings and the Mods were as before and the Grid still switched. Machine Login stayed hidden with the machine connected; Windows' form of a login terminal was taken from a real tab (`hc get`), and found by tests. Claude usage: this computer's values show; the other machine's cache (same account) was read but older, so it was rightly not shown. Not verified on Windows: real mouse and keyboard input in the Grid (cells, drag, direction keys), Pane gaps, the Usage Bar's tooltip and repeated refresh clicks, a real login and the rail form (no machine needed a login), themes and display scaling.
- macOS, Herdr 0.1.20, after the standalone change: `npm test` passes (the PowerShell-only test is skipped). On the existing herdr-git setup, `update all` changed no layout, key or setting and added no layout; the Grid still switches both ways in `git-tools`. `install toolkit-layout` made `koboolean-toolkit.json` without switching to it, added only its own key section and left `main`, `git-tools` and settings unchanged. With real clicks and keys in the Koboolean Toolkit layout: it shows with Herdr's sheet sidebar, tab bar, Files/Changes and the bottom row; the Grid enters and leaves (button, `Cmd+Alt+G`, direction keys) with the tab bar kept; picking another space, a tab or an agent leaves the Grid, while focusing a cell, folding, unfolding or scrolling the sidebar, the Usage Bar, another app taking focus and background agent activity don't; the Grid's cells come back the same; Pane gaps applies to it (and was put back). After `app.restart` both layouts, all terminals including a running Claude Code session, the Grid, settings and the three Mods were as before. Machine Login on a sheet sidebar showed a machine that needed a login and its rail form; the real login was confirmed by the user. Claude usage read from another machine was confirmed on that machine by its user. Picking what is already selected doesn't leave the Grid (no event for it). Linux is not verified.
- macOS, Herdr 0.1.20, again after the Windows fixes (`c62fc9f`): `npm test` passes (96 tests, the PowerShell-only one skipped). `update all` on the existing setup left keys, settings, every layout and the Claude settings unchanged; the three Mods pass `herdr-app check`, the Grid switches both ways, the Usage Bar refreshes and Machine Login shows. The Toolkit layout on this Mac had also been written back by Herdr (f32 numbers), and is now judged unchanged, so it can be removed; in a separate folder, write-back, size clicks and f32-level number noise still allow removal, while a changed pane gap, look value, prop or an added block keep the file, also with a manifest from before the fix. The macOS login wrapper is still recognised alongside Windows' PowerShell form (tests). Values the details popup's refresh brings in now redraw the bar at once, so the bar and the popup show the same numbers (they could differ until the bar's next minute).
- Windows 11, Herdr 0.1.20, after the bar/popup fix (`acfa282`): `npm test` passes (97 tests, the `/bin/sh`-only one skipped). `update all` changed only the Usage Bar Mod; layouts, keys, settings, the docked Usage Bar, the Claude statusLine and the machine connection stayed as they were. Captured every 2 s while the user opened the details popup, refreshed everything, refreshed Claude Code alone, refreshed the bar and opened the popup again: the bar and the popup showed the same Claude Code values (5 hours 15 %, 7 days 78 %, received 13:41), each refresh moved the shown check time, and Codex and Gemini CLI ended as `Not installed` in both. When Claude Code's reply raised the 5-hour value to 16 %, the bar showed it at its next check with the popup closed; a change while the popup is open wasn't seen. Values from another machine weren't shown (this computer's were newer). When the popup first opened, Codex and Gemini CLI read `Not checked yet` until its refresh, while the bar had shown `Not installed` just before; the cause is not known.
- Windows 11, Herdr 0.1.20, with the Koboolean Toolkit layout in use, driven with real mouse and keyboard input (Windows' own input functions; captures and `herdr-app status` read back): the Grid button and its size picker, `Ctrl+Shift+G` in and out, adding a terminal to a cell, removing a cell, dragging a cell border, and leaving and re-entering with the same cells, removed cell and sizes. `Alt+arrows` and `Alt+H/L` move between cells (they didn't before the direction keys followed every `pane.go` binding). Picking another space, another tab or an agent leaves the Grid; a click in a cell, folding and unfolding the sidebar, scrolling it, the Usage Bar's refresh and `Alt+Tab` away and back don't. Pane gaps 8 showed the sheet and the Grid correctly and was set back to Off. The details popup ran with its own module state and storage: before the fix it opened with every service `Not checked yet` (Claude Code included) or with a value hours old while the bar showed current ones; now a popup shows the bar's states at once, and the bar what a popup's refresh brought in. The Grid button is only in layouts with the Grid: herdr-git's `git-tools` on Windows has none (not integrated), so it was missing whenever `git-tools` was shown. Not verified on Windows: a needed login, a remote value actually shown, themes and display scaling.
- Windows 11, Herdr 0.1.20, Grid mode policy (D9-1, D9-2), with real input: entering the Grid shows the Grid toolbar in the tab bar's place (no second toolbar row) and leaving brings the tabs back, by the button, `Ctrl+Shift+G`, four quick presses and picking another space; the toolbar's minimize, maximize/restore and a double-click on its empty part worked; picking the agent already shown leaves the Grid; picking the space already shown doesn't (no signal); a cell click, folding and unfolding the sidebar, the Usage Bar's refresh and `Alt+Tab` away and back keep it; re-entering showed the same cells. A sheet layout installed with the toolbar inside the Grid was moved to the new shape by the Grid itself after the update, without a rebuild. One Grid exit without input (13:58, earlier run) and one Grid change nobody can account for (cells restored and filled) were not reproduced: only explicit controls and commands change the Grid in code, and a moment without focus is no longer read as a pick. Not run again on macOS after these changes.

Run the tests with `npm test`. Install, update and restore tests use temporary settings folders and synthetic data.

## Development

| Path | What it is |
|---|---|
| `features/terminal-grid/mods/terminal-grid/` | Terminal Grid Mod: `core.js` (pure grid state and layout tree), `integration.js` (git-tools layout integration), `main.js` (UI) |
| `features/koboolean-usage/mods/usage-bar/` | Usage Bar Mod: `main.js` (UI), `collect.mjs` (per-service collector and Claude statusLine command), `protocol.mjs` |
| `features/machine-login/mods/machine-login/` | Machine Login Mod: `login.js` (machine rows, login argv and wrapper script, sidebar block), `main.js` (UI) |
| `shared/i18n/` | Translations and formatting shared by both Mods and the installer, copied into each Mod as `i18n/` on install |
| `install.mjs` | The installer behind `install.sh` and `install.ps1` |
| `test/toolkit.test.js` | Tests (`npm test`; one test: `node --test --test-name-pattern="<name>"`) |

There are no dependencies and no build step. After a change, run `npm test`, reinstall with `./install.sh update terminal-grid usage-bar` (Herdr reloads the Mods without a restart) and check the installed copies with `herdr-app check`. Guidance for coding agents is in [CLAUDE.md](CLAUDE.md); [AGENTS.md](AGENTS.md) points other agents to it.

## Adding a language

Translations live in `shared/i18n/locales/`; `en.js` is the reference.

1. Check the keys and placeholders (`{name}`) in `en.js`.
2. Add `<code>.js` with every one of those keys. English plurals use `{ one, other }`.
3. Register it in `CATALOGS` and `LANGUAGES` in `shared/i18n/index.js` (the language's name written in that language).
4. Run `npm test` to check keys and placeholders.
5. Check how `format` writes dates, times and durations for it.
6. Check toolbars, popups and tooltips for clipping in a real Herdr window.

[MIT License](LICENSE) · [Third-party notices](THIRD_PARTY.md)
