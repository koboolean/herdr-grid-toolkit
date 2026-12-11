[English](USAGE.md) | [한국어](USAGE.ko.md)

# Using Herdr Grid Toolkit

How the Toolkit works once it is installed: the Grid, the Grid Toolkit layout, Machine Login, keys, the Mods it works with, known limits and troubleshooting. Installing, updating and removing it are in the [Installation Guide](../INSTALL.md); the overview is the [README](../README.md).

## Getting Started

1. Install, then show **Grid Toolkit** directly with `herdr-app do layout.switch '{"name":"grid-toolkit"}'` on macOS and in Git Bash, or `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'` in Windows PowerShell 5.1 (it drops unescaped inner quotes). Or press Cmd+Shift+L on macOS / Ctrl+Shift+L on Windows and Linux, which goes to the next layout each time (Herdr's `layout.switch`; it doesn't open a list), until it shows. The installer never switches layouts for you.
2. Click the grid icon at the top (or press Cmd+Option+G / Ctrl+Shift+G). The first time, choose rows and columns.
3. In an empty cell, click `+` and pick a terminal from any space or machine.
4. Press the same key or icon to go back to your tabs, and again to bring the Grid back as you left it.

## Terminal Grid

1. The grid icon in the top row (or in herdr-git's `git-tabs` row when integrated) opens the Grid. The first time, move the pointer over 1–10 rows and 1–10 columns and click to apply. After that the icon, Cmd+Option+G / Ctrl+Shift+G and `terminal-grid.toggle` bring the saved Grid straight back (rows and columns, cells, sizes, removed slots) and, in the Grid, go back to the tabs, showing the shell selected in the Grid (its space, tab and pane). Change rows and columns from the Grid toolbar's size button (`2×3 ▾` or `4 cells ▾`).
2. In an empty cell, the add button searches spaces, tabs and terminals by name. In a narrow cell, the ellipsis button opens the cell's actions.
3. Drag the borders between cells to change row heights and the column widths within a row. The even-split button restores them.
4. Fonts follow the terminal area and split ratios. `−` and `+` set 7–32 px, and `↺` goes back to the automatic size.
5. The terminal icon brings the tab list back. In the Grid, every key you use for moving between panes (`pane.go`) moves between cells instead: Cmd+Option+arrows in Herdr's macOS keymap, Alt+arrows and Alt+H/J/K/L in its Windows keymap.
6. Clicking a cell shows its shell's space as selected in the Spaces sidebar (and selects its tab); the keyboard stays in the cell.
7. Picking a space, an agent or a tab in the sidebar while the Grid shows keeps the Grid when a cell shows it, and gives that cell the keyboard: the picked terminal's cell, else a cell of the picked tab, else of the picked space. Only what no cell shows leaves the Grid and shows what you picked; the Grid's cells stay for next time. Herdr gives Mods no event for those clicks, so the Grid reacts to what they change: the selected space or tab, or the keyboard moving from a Grid cell to the pane of the agent already shown. Folding or resizing the sidebar, menus, status changes and a cell whose terminal ended never leave it.

Shrinking the Grid remembers the slots that are no longer visible and brings them back when it grows again. Rows and columns, size ratios and manual fonts are kept per arrangement. Switching modes never changes where a shell lives or its PID.

### Moving and clearing cells

Drag a cell by its header title and drop it on another cell: on its header, anywhere over its terminal, or anywhere in an empty cell. Dropping on an assigned cell swaps the two; dropping on an empty cell moves the terminal there. Drags start only from headers, so text selection, scrolling and mouse input in terminals work as usual. Dropping outside the Grid or pressing Escape cancels. Herdr doesn't let a Mod draw over a terminal block, so an assigned cell's highlight is shown on its header.

A cell's header shows its project (the space's name) first, in a larger type, then, when the cell is wide enough, its machine; its tab and terminal are in the header's tooltip. A dot shows what Herdr reports for an agent in it: working, needs input, done or idle (a plain shell shows none); a cell whose agent needs input is framed and says so, and a cell on a machine that has disconnected says so. Right-click a header (or use ⋯ in a narrow cell) to give the cell its own name or a color, or to reset both: they stay with that terminal when it moves and go when it is unassigned. Herdr reports no error state for agents, so the Grid shows none.

An assigned cell's `×` unassigns its terminal (**Clear Cell**; also in a narrow cell's menu and the picker's Clear), and a second `×` removes the empty cell; the last empty cell always stays. The other cells of the row grow into the space. The toolbar's add-cell button restores removed slots one by one, or pick a full rectangle again with the size button.

The Grid toolbar's eraser (next to the cell tools, Grid mode only) is **Clear All Cells**: after you confirm, every cell's terminal is unassigned, hidden slots included. Rows and columns, removed cells, sizes, fonts and Grid mode stay, the terminals and agents keep running, and Cancel changes nothing. With no cell assigned it is disabled. An emptied Grid is still a saved Grid: the Grid button brings it back at once, empty.

The terminal picker filters by placement (**All**, **Unassigned**, **Assigned**, each with its count for the current search; a terminal in a hidden cell counts as assigned) together with the search, keeps the machine → space → terminal tree, shows each terminal's program and tab with its task title on a second line when it has one, and sums up what it lists in a footer. A cell header keeps its name, status and ⋯ (every action, the name and color) as it narrows: under 300 px Go and Replace move into ⋯, under 155 px Maximize and Unassign too. The status is one element: a dot with its word when there is room.

The Grid toolbar sums up the agents the Grid holds (hidden cells too; plain shells left out) by Herdr's status, only the statuses some agent has, **Needs you** in words. Click one to move the keyboard to that cell, or pick from a list when there are several; a hidden cell is listed but gets no keyboard. Nothing moves on its own when a status changes.

**Grid Profiles** (toolbar) save the Grid's arrangement under a name. A profile is a saved screen arrangement, not a terminal environment: rows and columns, which terminal is in which cell, cell names and colors, removed cells, sizes and fonts (not the zoom). Save, show, update, rename and delete them from the menu; a changed Grid shows `*` after the profile's name and is never saved on its own. Switching with unsaved changes asks: Save and switch, Switch without saving, or Cancel. Profiles only change what the Grid shows: no terminal is started, moved or ended, and a terminal a profile names that is gone leaves its cell empty (the profile keeps it). Deleting a profile keeps the Grid on screen. They are kept in Herdr's shared state (`terminal-grid.profiles`); without any, the Grid works as before.

Placement, removed slots, split sizes and manual font sizes are stored in Herdr's shared state on this computer. Each placed shell is checked against its current space, tab, pane and machine.

## Grid Toolkit Layout

`install all` (or `install toolkit-layout`) writes `layouts/grid-toolkit.json`, shown as **Grid Toolkit**: the Toolkit's own design made only of Herdr's shipped Mods (the brand row with search and the sidebar fold, Spaces, Agents, Settings and Add machine, Herdr's tab bar, pane headers, Files and Changes, and Herdr's status), the same on macOS and Windows. It isn't a copy of Herdr's `main` and doesn't need herdr-git.

- **Top row:** Herdr's tab bar and the Toolkit's buttons beside it: Changes, herdr-git's branch selector and Git (when herdr-git is installed), then the Terminal and Grid mode buttons. On macOS they sit right of the tabs; on Windows (and Linux) left of them, because Herdr's tab bar draws minimize, maximize and close at its own right end. Files and Changes follow your Herdr settings. In Grid mode the Grid toolbar takes the tab bar's place, with Files/Changes and, where the system draws none, the window buttons; it drags the window like the tab bar.
- **Bottom row:** Herdr's own status (machine, branch, agents). Other Mods can add a block there (see [Compatible Mods](#compatible-mods)).
- **Narrow windows:** the Toolkit gives way before the window buttons: the Git labels go first (icons stay, names in tooltips), then herdr-git's branch selector narrows and goes, then the Git buttons, then the mode buttons; they come back as the window widens. Herdr sets no minimum window width; folding the sidebar gives room back.
- **Your layout stays yours.** Updates keep it as it is (sizes, panels, the Grid, blocks you or other Mods added). Rebuilding or removing it is refused while it is the layout on screen, and a structure you changed by hand is kept unless you pass `--force`.
- **herdr-git's `git-tools`:** `install git-tools` integrates the Grid into herdr-git's own layout too (Machine Login goes there as well); without it the Toolkit never touches `git-tools`.

## Machine Login

When a machine you added with `hc machine add` needs a login, Herdr shows `needs a login: run hc machine login <name>`. Machine Login adds a row above Spaces in the sidebar (of the Grid Toolkit layout, and of `git-tools` when integrated) for each such machine, with a **Login** button that runs that command for you:

- It runs in a new tab of a space on this computer, even when the shown space is on another machine, and that terminal gets the focus. You type the password or code into `hc` there; the Toolkit never reads, stores or passes it, and uses Herdr's own login as it is.
- The machine name comes from `hc machine ls` and is passed as an argument, never inside a shell command.
- On success the terminal closes by itself. If the login fails or you press Ctrl+C, the message and `hc`'s exit code stay until you press Enter. While it runs the row says `Logging in…` and the button becomes **Open**, which shows the same terminal: one machine never gets a second login terminal.
- Only machines that need a login get a row; with none the block takes no space. The state is checked every 15 seconds (every 3 while a login runs); if `hc` doesn't answer, the row says `Status unknown` rather than guessing.
- In Grid mode it first switches back to the tab view, then opens the terminal; the Grid stays saved.
- On Windows, `hc machine login <name>` runs directly in PowerShell; when it ends, its messages stay above a PowerShell prompt and the tab stays open until you close it.

`uninstall machine-login` removes only its sidebar block and Mod files.

## Keyboard Shortcuts

| Action | macOS | Windows, Linux |
|---|---|---|
| Next layout (Herdr's `layout.switch`, cycles through layouts) | Cmd+Shift+L | Ctrl+Shift+L |
| Grid on / off (Grid Toolkit layout) | Cmd+Option+G | Ctrl+Shift+G |
| Move between cells (in the Grid) | your `pane.go` keys (Cmd+Option+arrows by default) | your `pane.go` keys (Alt+arrows, Alt+H/J/K/L by default; on Linux Alt+Up/Down are Herdr's agent keys) |
| Close safely (in the Grid) | your tab/pane close keys | your tab/pane close keys |

The Toolkit adds these only in its layout's own key section, never over a key you already use; one it left alone is reported, and the Grid button does the same.

## Compatible Mods

Herdr Grid Toolkit installs only its own parts: the Terminal Grid Mod, Machine Login and the Grid Toolkit layout. The Mods below are separate projects with their own installation, updates and licenses. The Toolkit doesn't require, download, install, update or remove them, and it never changes their source or settings: it detects one you installed and works with it. Install them by their own README; with none of them, every Toolkit feature works. The chat view (herdr-chat) is [experimental](#experimental-chat-view-herdr-chat) and not in this list.

### herdr-git

- **Repository:** [ukkiee/herdr-git](https://github.com/ukkiee/herdr-git)
- **What the Toolkit does with it:** when it is installed and its Mod loads, `install` and `update` place its own views in the Grid Toolkit layout: its Changes (Commit) panel and Files in the side panel, its Log panel under the work area (closed at first), its branch selector between the Changes and Git buttons, and the Changes and Git buttons that open its panels. They follow the focused terminal or Grid cell, as herdr-git decides. Git itself (commit, push, pull, checkout, branches, worktrees, tags, its popup's menus, its data) is herdr-git's. `install git-tools` additionally integrates the Grid into herdr-git's own `git-tools` layout, only if you want that.
- **Platforms and limits:** which platforms it supports is up to that project. On Windows (with Git for Windows) it can't read repositories in folders on the computer itself; folders on a connected machine work. That is herdr-git's limit.
- **Applying it:** install it by its own README. Its installer (`node install.mjs`) builds its own `git-tools` layout and switches to it; show Grid Toolkit again (`herdr-app do layout.switch '{"name":"grid-toolkit"}'`, or Cmd+Shift+L / Ctrl+Shift+L), then run the Toolkit's `./install.sh update all` (`.\install.ps1 update all`) once. When herdr-git is removed, its views hide themselves and the next `update` takes them out; reinstalled, a later `update` puts them back.

### herdr-usage-bar

- **Repository:** [berkeatac/herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar)
- **What the Toolkit does with it:** nothing automatic: the Toolkit doesn't measure AI usage itself, and you place this Mod's block in the Grid Toolkit layout yourself. The Toolkit's `update` and `uninstall` leave its files and block alone; `--rebuild` doesn't keep the block.
- **Platforms and limits:** which providers and platforms it supports is up to that project; it doesn't support Windows. Its Claude values need macOS Keychain access, which you grant from its own popup.
- **Applying it:** its `install.py` clones the layout on screen as `<layout>-usage` and switches to it, where the Toolkit's keys (its `layout:grid-toolkit` key section) don't apply. Use its README's manual steps instead and put its Mod folder in place, then add one block to `layouts/grid-toolkit.json`, in the bottom row `status-row` left of `status`: `{ "id": "usage-bar", "type": "block", "content": { "mod": "usage-bar" }, "size": { "weight": 1.35 }, "min": 300 }`.

## Experimental: chat view (herdr-chat)

The chat view is **experimental**. herdr-chat isn't one of the supported compatible Mods (it isn't in the README's list), and the Toolkit doesn't guarantee how it behaves: defects of herdr-chat or of Herdr itself aren't the Toolkit's to fix or work around. The integration below stays as it is, and a cell can always show its terminal.

- **Repository:** [naruse/herdr-chat](https://github.com/naruse/herdr-chat)
- **What the Toolkit does with it:** a Grid cell holding an agent can show it as that project's chat view instead of its terminal. The header's chat button (in the ⋯ menu on narrower cells) switches to it; its terminal button switches back. It is the same agent: its process and session stay, and nothing is started, copied or ended. The choice is saved with the cell: it moves with the terminal, is kept in Grid Profiles, and goes when the cell is unassigned. The chat itself (the conversation, sending, replies, tool calls, questions, the session logs it reads, the agents and systems it supports) is herdr-chat's.
- **When a cell shows its terminal instead:** herdr-chat isn't installed (recognised by its published manifests: a focusable `chat` view with its New chat dialog, and `chat-file`), the terminal isn't an agent or has ended, a herdr-chat pane is open anywhere (in a cell its view has no pane of its own, and its Close chat would close the focused herdr-chat pane of another tab), or another agent of the same kind runs in the same folder on the same machine. That last rule only avoids the case seen with Codex; it doesn't make herdr-chat's session mapping right. The saved choice stays. Once the reason is gone, the chat button shows the chat again; it never comes back by itself, because herdr-chat's view takes the keyboard when it opens.
- **Verified:** macOS (Apple Silicon), Herdr 0.1.20, herdr-chat `05ef3ed`, Claude Code 2.1.332 on this computer: switching both ways with the agent's process and session kept, sending and replies, two chat cells with separate input, chat and terminal cells together, swapping, maximizing and restoring, a smaller Grid, and profiles. Windows 11: the chat of an agent on a connected macOS machine (input, reply, session kept). Linux ARM64 in Docker: the Toolkit noticing herdr-chat and the terminal fallback only. Not verified: a chat view on Linux, other agents. For the agents and systems it supports, see that project.
- **Known limits:**
  - Its copy buttons copy nothing (an empty clipboard) when the text holds characters outside ASCII, such as Korean, in a chat cell and in its own view alike (seen on macOS with `05ef3ed`): it copies through `pbcopy`, which Herdr runs for Mods without a UTF-8 locale. Text in English only copies at any length. Until that project or Herdr changes, select the text and press Cmd+C (Ctrl+C), which copies it whole.
  - Codex: herdr-chat finds a Codex session by the log file its process keeps open. With Codex 0.174 on macOS that failed, and it showed the folder's newest session, another Codex's conversation, while messages still went to the right terminal. That is why two agents of one kind in one folder show their terminals. A Codex started outside Herdr in the same folder can't be seen by the Toolkit.
  - Windows: chat for agents on the Windows computer itself doesn't work: herdr-chat runs `sh`, `tail` and `python3` on the agent's machine, which Windows doesn't have (`cannot run sh`). Agents on a connected macOS machine work.
  - Linux: a chat view itself hasn't been checked.
  - herdr-chat's own panes and Grid chat cells don't go together: while a herdr-chat pane is open anywhere, chat cells show their terminals (see above).
  - It reads each agent's own session files, so an agent update can change what it shows, and what works depends on its version.
  - Its message box needs about 400 px; narrower, its send button is cut off (Enter still sends). Maximize the cell.
  - Opening a chat view starts short helper processes once for that view (`claude -p` with no saved session, or `codex app-server`), for example when a cell switches or moves. Its side chat asks the model and counts toward usage.
  - Its view takes the keyboard into its message box when it opens. When the cell that has the keyboard switches to chat, the cell's header holds the keyboard instead, so nothing reaches the hidden terminal: click the message box to type. Picking an agent shown as chat (the sidebar, its Terminal button's Peek → Go to) keeps the Grid like a terminal cell and its header holds the keyboard: click the message box to type. After unassigning a chat cell, click a cell to type again.
- **Applying it:** the Grid needs only its `chat` and `chat-file` Mods: copy those two folders from its `mods/` into Herdr's `mods/` (its README's full install also adds its own Chat layout, other Mods and a `keys.json` snippet; none of these are needed for chat cells, and an open herdr-chat pane keeps the cells on their terminals, see above). The Toolkit notices it within a minute; no `update all` is needed.

## Known Limitations

- **Picking the shown space** changes nothing: Herdr reports no event for it. In the Grid that is the selected cell's space. Picking the shown agent while no Grid cell has had the keyboard doesn't leave the Grid either; use the Grid button or its shortcut.
- **Windows and herdr-git:** herdr-git can't read repositories in folders on the computer itself (it needs `env`, which isn't on Windows' PATH); folders on a connected machine work. This is herdr-git's limit; the Toolkit doesn't work around it.
- **Windows and the external Usage Bar:** that project doesn't support Windows.
- **herdr-git's branch selector:** it can't sit between Files and Changes (Herdr draws them as one block), has no icon-only mode, and recent herdr-git versions don't draw the line under it.
- **Installer:** the run after one that made a backup rewrites the manifest's backup list once; nothing else changes.
- **Migration:** panel sizes and shown panels of the earlier layout aren't carried to `grid-toolkit` (see above).
- **Not verified:** macOS on Intel and native Linux desktops (Linux AMD64 and ARM64 were verified in Docker only).

## Troubleshooting

- If the Grid button doesn't appear, check `./install.sh status` for what is installed and the current layout, and the `errors` of `herdr-app status`.
- An install that fails changes nothing: files it wrote are put back or removed. A backup it made before failing stays.
- `herdr-app check` also works on the repository's Mod folders (`grid-toolkit/mods/terminal-grid`, `.../machine-login`), which carry their translations; after a change, check the installed copies (`<HERDR_HOME>/mods/...`).
- `herdr-app do layout.switch` says `args are not JSON` in Windows PowerShell 5.1: it drops the inner double quotes, so write them as `\"` (`'{\"name\":\"grid-toolkit\"}'`). Git Bash takes the form without backslashes.
- Moving from Herdr Koboolean Toolkit stops when another program holds a file in `herdr-koboolean-toolkit/` open (an editor, a terminal or a file window in that folder). Nothing is changed. The installer says so in your language, with the system's own code and text in brackets: a manifest it can't read (`EBUSY`), or a folder it can't move because a file in it is in use or permissions are missing (`EBUSY` or `EPERM` on Windows). Close that program (or fix the folder's permissions) and run `update all` again.
- The language: choose `English | 한국어` in the Grid toolbar's settings button (right of the eraser; Grid mode only, also with an empty Grid: Toolkit Settings can't be reached in normal mode); Terminal Grid and Machine Login switch together without restarting Herdr.

## Contributing

| Path | What it is |
|---|---|
| `grid-toolkit/` | The Gallery folder, laid out like a Herdr home: `layouts/grid-toolkit.json`, `mods/`, `RECIPE.md`, `preview.png`. The installer copies its Mods from here too |
| `grid-toolkit/mods/terminal-grid/` | Terminal Grid Mod: `core.js` (pure grid state and layout tree), `integration.js` (layout integration), `main.js` (UI) |
| `grid-toolkit/mods/machine-login/` | Machine Login Mod: `login.js` (machine rows, login argv, sidebar block), `main.js` (UI) |
| `shared/i18n/` | Translations shared by the Mods and the installer: the source of each Mod's `i18n/` |
| `scripts/gallery.mjs` | `npm run gallery`: writes the Gallery folder's layout and each Mod's `i18n/` from their sources (a test fails when they differ) |
| `install.mjs` | The installer behind `install.sh` and `install.ps1` |
| `test/toolkit.test.js` | Tests (`npm test`; one test: `node --test --test-name-pattern="<name>"`) |

There are no dependencies and no build step. After a change, run `npm test`, reinstall with `./install.sh update terminal-grid machine-login` (Herdr reloads the Mods without a restart) and check the installed copies with `herdr-app check`. Guidance for coding agents is in [CLAUDE.md](../CLAUDE.md); [AGENTS.md](../AGENTS.md) points other agents to it.

**Adding a language:** translations live in `shared/i18n/locales/`, with `en.js` as the reference. Add `<code>.js` with every key and placeholder (`{name}`; English plurals use `{ one, other }`), register it in `CATALOGS` and `LANGUAGES` in `shared/i18n/index.js`, run `npm run gallery` and `npm test`, and check toolbars and popups for clipping in a real Herdr window.
