[English](README.md) | [한국어](README.ko.md)

# herdr-koboolean-toolkit

A local toolkit that adds a Cross-Space Terminal Grid, an AI Usage Bar and a Machine Login button to Herdr's `git-tools` layout. Existing shells and agents are shown as Herdr's own terminal blocks.

[GitHub repository](https://github.com/koboolean/herdr-koboolean-toolkit)

## Requirements

- Herdr 0.1.18 or later and Node.js 18 or later
- The [git-tools](https://github.com/ukkiee/herdr-git) layout, installed separately
- Before installing, check `herdr-app --version`, `hc --version` and `herdr-app status`.

## Install and update

| Task | macOS | Windows PowerShell |
|---|---|---|
| Install | `./install.sh install all` | `.\install.ps1 install all` |
| Update | `./install.sh update all` | `.\install.ps1 update all` |
| Status | `./install.sh status` | `.\install.ps1 status` |
| Backup | `./install.sh backup` | `.\install.ps1 backup` |
| Restore settings | `./install.sh restore BACKUP_NAME` | `.\install.ps1 restore BACKUP_NAME` |
| Remove the Grid integration | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |
| Link Claude Code usage | `./install.sh install claude-statusline` | `.\install.ps1 install claude-statusline` |
| Unlink Claude Code usage | `./install.sh uninstall claude-statusline` | `.\install.ps1 uninstall claude-statusline` |

`all` installs the git-tools integration, the Terminal Grid Mod, the Usage Bar and Machine Login. Name features to install them one by one: `git-tools`, `terminal-grid`, `usage-bar`, `machine-login`. The Grid needs the `git-tools` integration. `uninstall all` removes everything. A layout that already used a Usage Bar keeps the same Mod ID, and `uninstall usage-bar` restores the entry file that was there before.

Use `--home` or `HERDR_APP_HOME` for another Herdr settings folder. The installer prints the backup it makes before each change, and restoring brings layouts and key bindings back.

Backups are kept under `herdr-koboolean-toolkit/backups/` in the settings folder; manifests and backups of the earlier `herdr-toolkit` name are read too. `restore BACKUP_NAME` restores keys, settings and personal layouts. Mod files and shared-state snapshots are kept in each backup, and removing a feature restores an earlier Usage Bar entry file. `status` shows the app connection and the current layout.

`restore` without a name uses the oldest backup still on disk, which is the state before the Toolkit first changed anything. A backup is made only when something changes, and `restore` backs up the present state first, so repeating it keeps going back to the same state. Limits: if you delete the oldest backup folder, the next oldest one is used and it no longer means "before the Toolkit"; restore puts back only `keys.json`, `settings.json` and personal layouts that still exist (Mod files, `shared.json` and Claude Code settings are not restored, and layouts made later are not removed); and it doesn't remove installed features, so use `uninstall` for that.

To add a Usage Bar row at the bottom of another personal layout, use `--dock LAYOUT` (`./install.sh install usage-bar --dock mine` for `layouts/mine.json`). Herdr's shipped layouts (`main`, `terminals`, `win98`) are refused. The row is added once and recorded in the manifest, and `uninstall usage-bar` takes it out again.

## Language

The Toolkit's default language is English, and Korean is also available. When nothing is set, or the value isn't supported, English is used.

- **Toolkit UI:** choose `English | 한국어` at the bottom of the Grid size popup (the grid icon) or of the Usage Bar details popup (click a service chip). Terminal Grid and the Usage Bar share one setting (Herdr shared state `koboolean-toolkit.language`) and switch at once, without restarting Herdr. Grid layout, ratios, font sizes, Usage Bar folding and visibility, the usage cache and the Claude link are left as they are.
- **Installer:** pick its message language with `--lang en|ko` (`./install.sh install all --lang ko`, `.\install.ps1 status --lang ko`). It defaults to English and never changes the Toolkit UI language.
- Updating from an earlier version without a language setting shows English. If you had explicitly set Terminal Grid's earlier language value (`terminal-grid.lang`), it keeps being used. Repeated installs and updates never overwrite the language setting.
- Times use your local time zone: English uses a 12-hour clock (`Dec 3, 9:21 PM`), Korean a 24-hour clock (`12월 3일 21:21`). Space, tab and shell names, service names (Claude Code, Codex, Gemini CLI), commands and settings keys are never translated.

Herdr 0.1.18 has no language setting or translation API for Mods, so the Toolkit keeps its own. If Herdr adds an official language setting, a System option and the official language source will be considered.

## Terminal Grid

1. Click the grid icon in the `git-tools` tab bar. Move the pointer over 1–10 rows and 1–10 columns and click to apply. The Grid toolbar changes the arrangement too.
2. In an empty cell, the add button searches spaces, tabs and terminals by name. In a narrow cell, the ellipsis button opens the cell's actions.
3. Drag the borders between cells to change row heights and the column widths within a row. The even-split button restores them.
4. Fonts follow the terminal area and split ratios. `−` and `+` set 7–32 px, and `↺` goes back to the automatic size.
5. The terminal icon brings the tab list back. When the key is free, `Cmd+Alt+G` on macOS or `Ctrl+Shift+G` on Windows toggles the Grid.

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
- The command records the absolute `node` from PATH and the path of `collect.mjs`, quoted, with forward slashes (on Windows Claude Code runs it through Git Bash or PowerShell). `status` shows the link state.

Values arrive when Claude Code finishes a reply. With several sessions, the most recently received values win, and an older payload never replaces a newer one. While Claude Code isn't used, the last received values stay and are shown as `Stale data` after 15 minutes. Refresh does not check the account again. [Claude Code status line](https://code.claude.com/docs/en/statusline) · [Codex App Server](https://developers.openai.com/codex/app-server/) · [Gemini CLI commands](https://geminicli.com/docs/reference/commands/)

## Machine Login

When a machine you added with `hc machine add` needs a login, Herdr shows `needs a login: run hc machine login <name>` with Copy. Machine Login adds a row under Spaces in the `git-tools` sidebar for each such machine, with a **Login** button that runs that command for you:

- It runs in a new tab of a space on this computer, even when the shown space is on another machine (with no local space, a new one is made), and that terminal gets the focus. You type the password or code into `hc` there; the Toolkit never reads, stores or passes it.
- The machine name comes from `hc machine ls` and is passed as an argument, never inside a shell command. Names `hc` wouldn't give (outside `a-z 0-9 . _ -`) are refused.
- On success the terminal closes by itself. If the login fails or you press Ctrl+C, the message and `hc`'s exit code stay on screen until you press Enter. While it runs the row says `Logging in…` and the button becomes **Open**, which shows the same terminal: one machine never gets a second login terminal.
- Only machines in `needs_login` get a row. Connected machines, this computer and unreachable machines (a network problem a login wouldn't fix) don't. If `hc machine ls` doesn't answer, a row shows `Status unknown` rather than guessing. With no row the block is 0 px high.
- The state is checked every 15 seconds (as the Spaces sidebar does), every 3 seconds while a login runs and for 2 minutes after a click, and at once when a login terminal closes. Herdr has no machine-state event for Mods. Only the latest check's answer counts; one unanswered for 30 seconds shows `Status unknown`, and since a Mod can't cancel `hc`, at most two unanswered checks are ever left running.
- In Grid mode it first switches back to the tab view (as the Grid's "go to source" does) and opens the terminal once that's done. Cells and Grid settings are kept; it doesn't return to the Grid afterwards.
- On Windows there is no `/bin/sh`, so `hc machine login <name>` runs directly and its tab closes as soon as it ends, failure messages included.

`uninstall machine-login` removes only its sidebar block and Mod files.

## Troubleshooting

- If the toggle button doesn't appear, check `./install.sh status` for what is installed and the current layout, and the `errors` of `herdr-app status`.
- If a Usage Bar service shows `Setup required`, `Waiting for data`, `Not supported` or similar, its tooltip and the details popup say why and what to do. When a command fixes it, the popup shows the whole command (it works from any folder) with a Copy button.
- If every Usage Bar service shows `Node.js not found` (or `Refresh failed` on 0.3.0 and earlier), Herdr could not start Node.js. Herdr opened from the Dock or Finder does not get the PATH your shell profile builds, so a Node.js installed through nvm, fnm, volta or asdf is invisible to it. The installer records the absolute path of the Node.js it ran with in the installed `mods/usage-bar/runtime.js`; run `./install.sh update usage-bar` after first installing, and again after removing that Node.js version.
- Run `herdr-app check` on the installed Mod folders (`<HERDR_HOME>/mods/terminal-grid`, `.../usage-bar`). Their translations (`i18n/`) are copied from the repository's `shared/i18n` at install time.

## Verified and not verified

- On macOS with Herdr 0.1.18, commands verified 4×5 and 3+2 irregular layouts, swapping, moving and restoring shells, shrinking and growing, and returning to the earlier tab. Test shells in two separate spaces confirmed PTY input and output, unchanged PIDs and PTY size changes when cells grow.
- 10×10 is the limit inherited from earlier Herdr 0.1.18 macOS checks; readability depends on the window size. Herdr's font API applies to the layout root, so the Grid font can also affect open Files and Changes previews. Back in normal mode, the layout's earlier font returns.
- Real mouse and keyboard events on macOS verified Grid buttons, picker hover, whole-cell drag and drop, text copy and paste, Usage Bar buttons, switching between English and Korean, the Light, Dark and System themes, and maximizing and restoring the window by double-clicking the top bar in both modes.
- Machine Login on macOS with Herdr 0.1.20: a real login from the sidebar button (a machine that needed a login after its Tailscale connection was stopped and restored) was verified by the user. Checked on the installed Mod: its 0 px block runs and checks every 15 seconds, and `terminals()` reports each terminal's exact `argv`, which finds login terminals again. Exit codes, Ctrl+C, names, duplicate clicks, Grid mode, a remote shown space and late or missing `hc` answers are covered by tests with synthetic machines, terminals and a fake `hc`, not each tried in the app. Linux and Windows have not been verified.
- Restoring after an app restart, SSH and Windows have not been verified. The Windows PowerShell wrapper runs the same Node.js installer. On Windows the collector looks a CLI up on `PATH` × `PATHEXT` before running it, so a CLI that isn't installed shows `Not installed`; this is tested with synthetic paths, not on Windows.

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
