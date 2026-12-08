[English](README.md) | [한국어](README.ko.md)

# Herdr Grid Toolkit

**One grid. Multiple spaces. Multiple machines.**

Cross-machine, cross-space terminal grids for Herdr. Arrange and interact with existing terminals from multiple spaces and machines in a single customizable grid, without interrupting your running sessions.

[GitHub repository](https://github.com/koboolean/herdr-grid-toolkit) · MIT License

![Herdr Grid Toolkit: a 2×3 Grid of six spaces, with a chat view, agents' status, cell names and colors](docs/images/grid-toolkit.png)

*A 2×3 Grid of six spaces: an agent shown as chat (herdr-chat), two agents' terminals with their status, and three shells, each cell with its own name and color, beside Herdr's sidebar. Sample projects; the sidebar's other spaces were renamed for the picture.*

## Introduction

Herdr Grid Toolkit is a set of Mods and an installer for the [Herdr](https://github.com/herdrdev/herdr-app) desktop app. Its center is the **Terminal Grid**: terminals that already run in different spaces, on this computer or on connected machines, shown side by side in one grid where you type into them directly. Around it come the **Grid Toolkit layout** (one workspace for macOS and Windows), **Machine Login** (a sidebar button for machines that need a login) and an **installer** that keeps your own settings safe. It is an independent project, not part of Herdr, and it doesn't replace anything Herdr does.

## Why Herdr Grid Toolkit?

- **Your terminals stay where they are.** A cell only *shows* a terminal Herdr already runs: nothing is started, moved, restarted or closed, so agents and shells keep their state and their PIDs.
- **Across spaces and machines.** One grid can show a shell from this computer next to an agent in another space and a terminal on a connected machine.
- **Back in one keystroke.** The Grid you arranged is saved; the Grid button or its shortcut brings it straight back, and the same key takes you back to your tabs.
- **Nothing of yours overwritten.** The installer backs up before every change, never overwrites files or layouts you edited, and a repeated run changes nothing.

It doesn't start agents or split one terminal into panes; it arranges the terminals you already have.

## Features

**Terminal Grid** (the core)
- Configurable grid from 1×1 to 10×10, with removable cells for irregular layouts
- Terminals from any space and from connected machines (cross-space, cross-machine)
- Existing terminals reused as they are; cells are interactive terminal views
- Drag cells to swap or move them; drag borders to resize rows and columns; font sizes per arrangement
- Keyboard navigation between cells with your own pane-moving keys
- Persistent configuration: rows and columns, cells, sizes, removed cells, fonts
- Clear Cell and Clear All Cells (terminals keep running)
- Instant switching between your tabs and the saved Grid

**Grid Toolkit layout**
- One workspace layout on macOS and Windows, made of Herdr's own Mods
- Toolkit buttons beside the tab bar (right of it on macOS, left of it on Windows), giving way before the window buttons in narrow windows
- Herdr's native window controls and title-bar behaviour kept
- Optional placement of herdr-git's views
- Updates keep your layout, sizes and the blocks you or other Mods added

**Machine Login**
- A sidebar row for each machine that needs a login
- A Login button that runs Herdr's own `hc machine login` in a terminal on this computer; you sign in there as usual
- One login terminal per machine (a second click opens the same one)

**Installer**
- `install`, `update`, `status`, `uninstall`, `backup` and `restore`, for everything or one feature at a time
- Backups before every change; your edits and settings are never overwritten
- English and Korean for the Toolkit and the installer

## Platform Support

| Platform | Status |
|---|---|
| macOS on Apple Silicon | Verified on real machines |
| Windows 11 | Verified on a real machine |
| macOS on Intel | Not verified |
| Linux AMD64 and ARM64 (Ubuntu 24.04, X11) | Verified in Docker |
| Native Linux desktops | Not verified |

"Verified" means installed and used with real input on those machines; see [the verification history](docs/VERIFICATION.md). The Linux check runs in an optional Docker development environment ([docker/README.md](docker/README.md)); it isn't a way to install the Toolkit. Platforms not listed as verified may work but are not claimed. Installing from [Herdr's Gallery](#from-herdrs-gallery) was checked separately, by repeating its steps: on Windows 11 and on Linux ARM64 in Docker (copying, the layout in use, its keys, the Grid, the installer taking it over); on macOS the copied Mods' checks and the takeover only, not the layout in use; not on Linux AMD64.

## Requirements

- Herdr 0.1.18 or later (checked with 0.1.20). Open Herdr once before installing, so it writes `layouts/main.json`.
- Node.js 18 or later on the computer that runs the installer. On Windows, for example `winget install OpenJS.NodeJS.LTS`; `install.ps1` also finds it in `%ProgramFiles%\nodejs` when it isn't on the PATH yet.
- No other Mod is needed. Mods the Toolkit works with when you install them yourself are listed in [Compatible Mods](#compatible-mods).
- Before installing, `herdr-app --version`, `hc --version` and `herdr-app status` should answer.

## Installation

### Install with AI (Recommended)

Already using Claude Code or Codex? You can install Herdr Grid Toolkit by simply asking your AI coding agent to do it for you.

Open Claude Code, Codex, or your preferred coding agent, then copy and paste the following prompt:

```text
Read https://github.com/koboolean/herdr-grid-toolkit/blob/main/INSTALL.md and install Herdr Grid Toolkit following the instructions.
```

Your agent will guide you through the installation:

1. Check your environment and installation requirements.
2. Install the latest stable release of Herdr Grid Toolkit.
3. Report the installation result and guide you to the Grid Toolkit layout.

The agent installs only Herdr Grid Toolkit. It doesn't ask about, download or install other Mods; see [Compatible Mods](#compatible-mods) for the ones the Toolkit works with.

No manual configuration is required when the agent can perform the documented installation steps. Some steps may require your approval or interaction.

### Manual installation

For manual installation, see the [Installation Guide](INSTALL.md). The commands below install the latest stable release, `v0.7.0` (the clone stays on that release, a "detached HEAD"; that is expected):

```sh
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

On Windows PowerShell:

```powershell
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
.\install.ps1 install all
```

To use the development version instead, clone without `--branch` (the `main` branch; see [Updating](#updating)). `install all` installs the Grid Toolkit layout (`toolkit-layout`), the Terminal Grid Mod and Machine Login; herdr-git is not needed. Use `--home` or `HERDR_APP_HOME` for another Herdr settings folder, and `--lang ko` for Korean installer messages (the Toolkit's own language is chosen inside Herdr).

| Task | macOS | Windows PowerShell |
|---|---|---|
| Install | `./install.sh install all` | `.\install.ps1 install all` |
| Update | `./install.sh update all` | `.\install.ps1 update all` |
| Status | `./install.sh status` | `.\install.ps1 status` |
| Backup | `./install.sh backup` | `.\install.ps1 backup` |
| Restore settings | `./install.sh restore BACKUP_NAME` | `.\install.ps1 restore BACKUP_NAME` |
| Add the Grid Toolkit layout to an existing setup | `./install.sh install toolkit-layout` | `.\install.ps1 install toolkit-layout` |
| Rebuild the Grid Toolkit layout (see [Updating](#updating)) | `./install.sh install toolkit-layout --rebuild` | `.\install.ps1 install toolkit-layout --rebuild` |
| Install or update one feature | `./install.sh install machine-login` | `.\install.ps1 install machine-login` |
| Remove one feature | `./install.sh uninstall machine-login` | `.\install.ps1 uninstall machine-login` |
| Remove everything the Toolkit installed | `./install.sh uninstall all` | `.\install.ps1 uninstall all` |
| Integrate with herdr-git's git-tools (optional) | `./install.sh install git-tools` | `.\install.ps1 install git-tools` |
| Remove the Grid integration from git-tools | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |

Features you can name: `toolkit-layout`, `terminal-grid`, `machine-login`, `git-tools`. The installer prints the backup it makes before each change.

### From Herdr's Gallery

The repository's `grid-toolkit/` folder is laid out for [Herdr's Gallery](https://herdr.dev/gallery/) under **Layouts**: the Grid Toolkit layout, the Terminal Grid and Machine Login Mods with their translations, a `RECIPE.md` and a preview. Once the Gallery lists it, its "add" line has your agent copy that layout and the two Mod folders into Herdr's settings folder, the way Herdr adds any Gallery layout. What that gives you, and what it doesn't:

| | From the Gallery | With the installer |
|---|---|---|
| The Grid Toolkit layout, Terminal Grid, Machine Login | Yes | Yes |
| The Grid's keys (toggle, moving between cells, safe close) | Set by the Grid on its first start in the layout, from your own bindings | Set by the installer, from your own bindings |
| Toolkit buttons beside the tab bar | Left on every system | Right on macOS, left on Windows and Linux |
| The Grid in herdr-git's git-tools layout, herdr-git's panels | No | Yes (`install git-tools`, panels when herdr-git is installed) |
| Backups, update, status, uninstall, restore | No: delete the files to remove it | Yes |

Already installed with the installer? Don't add it again from the Gallery; update it with `update all` (see [Updating](#updating)). Herdr's Gallery steps never overwrite: on a name already there they add renamed copies, which the Toolkit doesn't support (its Mods find their blocks and commands by their own names). Herdr offers no way for an entry to check what is installed first; the recipe asks the agent to stop instead. To update a Gallery copy, or to have the installer manage it, run `install all` from a clone: it takes over the layout and Mods while they are as the Gallery added them (a layout you changed stays yours and the installer stops; see [Updating](#updating)).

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

A cell's header shows its project (the space's name) first, in a larger type, then, when the cell is wide enough, its machine, tab and terminal. A dot shows what Herdr reports for an agent in it: working, needs input, done or idle (a plain shell shows none); a cell whose agent needs input is framed and says so, and a cell on a machine that has disconnected says so. Right-click a header (or use ⋯ in a narrow cell) to give the cell its own name or a color, or to reset both: they stay with that terminal when it moves and go when it is unassigned. Herdr reports no error state for agents, so the Grid shows none.

An assigned cell's `×` unassigns its terminal (**Clear Cell**; also in a narrow cell's menu and the picker's Clear), and a second `×` removes the empty cell; the last empty cell always stays. The other cells of the row grow into the space. The toolbar's add-cell button restores removed slots one by one, or pick a full rectangle again with the size button.

The Grid toolbar's eraser (next to the cell tools, Grid mode only) is **Clear All Cells**: after you confirm, every cell's terminal is unassigned, hidden slots included. Rows and columns, removed cells, sizes, fonts and Grid mode stay, the terminals and agents keep running, and Cancel changes nothing. With no cell assigned it is disabled. An emptied Grid is still a saved Grid: the Grid button brings it back at once, empty.

The terminal picker filters by placement (**All**, **Unassigned**, **Assigned**, each with its count for the current search; a terminal in a hidden cell counts as assigned) together with the search, keeps the machine → space → terminal tree, shows each terminal's program and tab with its task title on a second line when it has one, and sums up what it lists in a footer. A cell header keeps its name, status and ⋯ (every action, the name and color) as it narrows: under 300 px Go and Replace move into ⋯, under 155 px Maximize and Unassign too. The status is one element: a dot with its word when there is room.

The Grid toolbar sums up the agents the Grid holds (hidden cells too; plain shells left out) by Herdr's status, only the statuses some agent has, **Needs you** in words. Click one to move the keyboard to that cell, or pick from a list when there are several; a hidden cell is listed but gets no keyboard. Nothing moves on its own when a status changes.

**Grid Profiles** (toolbar) save the Grid's arrangement under a name. A profile is a saved screen arrangement, not a terminal environment: rows and columns, which terminal is in which cell, cell names and colors, removed cells, sizes and fonts (not the zoom). Save, show, update, rename and delete them from the menu; a changed Grid shows `*` after the profile's name and is never saved on its own. Switching with unsaved changes asks: Save and switch, Switch without saving, or Cancel. Profiles only change what the Grid shows: no terminal is started, moved or ended, and a terminal a profile names that is gone leaves its cell empty (the profile keeps it). Deleting a profile keeps the Grid on screen. They are kept in Herdr's shared state (`terminal-grid.profiles`); without any, the Grid works as before.

Placement, removed slots, split sizes and manual font sizes are stored in Herdr's shared state on this computer. Each placed shell is checked against its current space, tab, pane and machine.

## Grid Toolkit Layout

`install all` (or `install toolkit-layout`) writes `layouts/grid-toolkit.json`, shown as **Grid Toolkit**: the Toolkit's own design made only of Herdr's shipped Mods (the brand row with search and the sidebar fold, Spaces, Agents, Settings and Add machine, Herdr's tab bar, pane headers, Files and Changes, and Herdr's status), the same on macOS and Windows. It isn't a copy of Herdr's `main` and doesn't need herdr-git.

- **Top row:** Herdr's tab bar and the Toolkit's buttons beside it: Changes, herdr-git's branch selector and Git (when herdr-git is installed), then the Terminal and Grid mode buttons. On macOS they sit right of the tabs; on Windows (and Linux) left of them, because Herdr's tab bar draws minimize, maximize and close at its own right end. Files and Changes follow your Herdr settings. In Grid mode the Grid toolbar takes the tab bar's place, with Files/Changes and, where the system draws none, the window buttons; it drags the window like the tab bar.
- **Bottom row:** Herdr's own status (machine, branch, agents). Other Mods can add a block there (see [Optional Integrations](#optional-integrations)).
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

Herdr Grid Toolkit installs only its own parts: the Terminal Grid Mod, Machine Login and the Grid Toolkit layout. The Mods below are separate projects with their own installation, updates and licenses. The Toolkit doesn't require, download, install, update or remove them, and it never changes their source or settings: it detects one you installed and works with it. Install them by their own README; with none of them, every Toolkit feature works.

### herdr-git

- **Repository:** [ukkiee/herdr-git](https://github.com/ukkiee/herdr-git)
- **What the Toolkit does with it:** when it is installed and its Mod loads, `install` and `update` place its own views in the Grid Toolkit layout: its Changes (Commit) panel and Files in the side panel, its Log panel under the work area (closed at first), its branch selector between the Changes and Git buttons, and the Changes and Git buttons that open its panels. They follow the focused terminal or Grid cell, as herdr-git decides. Git itself (commit, push, pull, checkout, branches, worktrees, tags, its popup's menus, its data) is herdr-git's. `install git-tools` additionally integrates the Grid into herdr-git's own `git-tools` layout, only if you want that.
- **Platforms and limits:** which platforms it supports is up to that project. On Windows (with Git for Windows) it can't read repositories in folders on the computer itself; folders on a connected machine work. That is herdr-git's limit.
- **Applying it:** install it by its own README, then run the Toolkit's `./install.sh update all` (`.\install.ps1 update all`) once. When herdr-git is removed, its views hide themselves and the next `update` takes them out; reinstalled, a later `update` puts them back.

### herdr-usage-bar

- **Repository:** [berkeatac/herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar)
- **What the Toolkit does with it:** nothing automatic: the Toolkit doesn't measure AI usage itself, and you place this Mod's block in the Grid Toolkit layout yourself. The Toolkit's `update` and `uninstall` leave its files and block alone; `--rebuild` doesn't keep the block.
- **Platforms and limits:** which providers and platforms it supports is up to that project; it doesn't support Windows. Its Claude values need macOS Keychain access, which you grant from its own popup.
- **Applying it:** its `install.py` clones the layout on screen as `<layout>-usage` and switches to it, where the Toolkit's keys (its `layout:grid-toolkit` key section) don't apply. Use its README's manual steps instead and put its Mod folder in place, then add one block to `layouts/grid-toolkit.json`, in the bottom row `status-row` left of `status`: `{ "id": "usage-bar", "type": "block", "content": { "mod": "usage-bar" }, "size": { "weight": 1.35 }, "min": 300 }`.

### herdr-chat

- **Repository:** [naruse/herdr-chat](https://github.com/naruse/herdr-chat)
- **What the Toolkit does with it:** a Grid cell holding an agent can show it as that project's chat view instead of its terminal. The header's chat button (in the ⋯ menu on narrower cells) switches to it; its terminal button switches back. It is the same agent: its process and session stay, and nothing is started, copied or ended. The choice is saved with the cell: it moves with the terminal, is kept in Grid Profiles, and goes when the cell is unassigned. The chat itself (the conversation, sending, replies, tool calls, questions, the session logs it reads, the agents and systems it supports) is herdr-chat's.
- **When a cell shows its terminal instead:** herdr-chat isn't installed (recognised by its published manifests: a focusable `chat` view with its New chat dialog, and `chat-file`), the terminal isn't an agent or has ended, a herdr-chat pane is open anywhere (in a cell its view has no pane of its own, and its Close chat would close the focused herdr-chat pane of another tab), or another agent of the same kind runs in the same folder on the same machine. That last rule only avoids the case seen with Codex; it doesn't make herdr-chat's session mapping right. The saved choice stays. Once the reason is gone, the chat button shows the chat again; it never comes back by itself, because herdr-chat's view takes the keyboard when it opens.
- **Verified:** Claude Code 2.1.332 on macOS (Apple Silicon), Herdr 0.1.20, herdr-chat `05ef3ed`. Switching both ways with the agent's process and session kept, sending and replies, two chat cells with separate input, chat and terminal cells together, swapping, maximizing and restoring, a smaller Grid, and profiles. Not verified: other agents, remote machines, Windows and Linux. For the latest supported agents and systems, see that project.
- **Known limits (herdr-chat):**
  - Codex: herdr-chat finds a Codex session by the log file its process keeps open. With Codex 0.174 on macOS that failed, and it showed the folder's newest session, another Codex's conversation, while messages still went to the right terminal. That is why two agents of one kind in one folder show their terminals. A Codex started outside Herdr in the same folder can't be seen by the Toolkit.
  - It reads each agent's own session files, so an agent update can change what it shows, and what works depends on its version.
  - Its message box needs about 400 px; narrower, its send button is cut off (Enter still sends). Maximize the cell.
  - Opening a chat view starts short helper processes once for that view (`claude -p` with no saved session, or `codex app-server`), for example when a cell switches or moves. Its side chat asks the model and counts toward usage.
  - Its view takes the keyboard into its message box when it opens. When the cell that has the keyboard switches to chat, the cell's header holds the keyboard instead, so nothing reaches the hidden terminal: click the message box to type. Picking an agent shown as chat (the sidebar, its Terminal button's Peek → Go to) keeps the Grid like a terminal cell and its header holds the keyboard: click the message box to type. After unassigning a chat cell, click a cell to type again.
- **Applying it:** install it by its own README (its Mods are what the Grid uses). The Toolkit notices it within a minute; no `update all` is needed.

## Updating

To update to the latest stable release (its tag is on the [releases page](https://github.com/koboolean/herdr-grid-toolkit/releases/latest)):

```sh
cd herdr-grid-toolkit        # or the folder you cloned into, whatever its name
git status                   # changes of your own? commit or stash them first; never discard them
git fetch --tags
git checkout v0.7.0          # the latest release's tag
./install.sh update all      # Windows: .\install.ps1 update all
```

**Development version:** if you follow the `main` branch instead, run `git checkout main` and `git pull --ff-only`, then `update all`. `main` may hold changes not yet released.

`update all` updates **what is installed** and never adds a feature; a repeat changes nothing. It keeps the Grid Toolkit layout you have: it only adds Toolkit parts that are missing and keeps the Toolkit's own controls in order. Herdr reloads the Mods without a restart.

`install toolkit-layout --rebuild` is not an update: it writes the layout again in the Toolkit's design. The previous file goes into the backup first, it is refused while the layout is on screen, and blocks another Mod added (for example an external Usage Bar) are not in the new file, so place them again.

**Backups** are kept under `herdr-grid-toolkit/backups/` in the Herdr settings folder. `restore BACKUP_NAME` puts back `keys.json`, `settings.json` and personal layouts that still exist from that backup; without a name it uses the oldest one, the state before the Toolkit first changed anything. It backs up the present state first, doesn't restore Mod files, `shared.json` or Claude Code settings, doesn't remove layouts made later and doesn't uninstall features.

## Uninstalling

```sh
./install.sh uninstall all          # Windows: .\install.ps1 uninstall all
```

This removes what the Toolkit installed: its Mods, the Grid Toolkit layout and its keys. herdr-git, another Mod's files and its own settings are never removed. Before anything changes it checks two things, and if either fails nothing is removed:

- **The layout on screen.** The Grid Toolkit layout can't be removed while it is shown. Show another layout first (`herdr-app do layout.switch '{"name":"main"}'`; in Windows PowerShell 5.1 write the inner quotes as `\"`, see [Troubleshooting](#troubleshooting); or Cmd+Shift+L / Ctrl+Shift+L for the next one). `--force` doesn't change this.
- **Changes made to the layout.** If its structure was changed since the Toolkit made it (blocks you added, moved or removed, including a block another Mod's instructions had you add, such as an external Usage Bar), the run stops and names the file, so your changes aren't lost by surprise. Sizes, folds, shown panels and the Grid's own cells don't count as changes.

If you do want that changed layout gone, check what you added to it first, then run `./install.sh uninstall all --force` (`.\install.ps1 uninstall all --force`). The layout file is removed together with everything placed in it (your blocks and other Mods' blocks; the other Mods themselves stay installed). `--force` only lets a changed layout go (and lets the installer run without `herdr-app`); it doesn't remove the layout on screen and doesn't remove files the Toolkit didn't install. Using an external Usage Bar doesn't by itself mean you need `--force`: you can instead take its block out of the layout first.

A backup is made before anything is removed, under `herdr-grid-toolkit/backups/` in the settings folder, and backups stay after uninstalling. `restore` puts back `keys.json`, `settings.json` and layouts that still exist, so it doesn't bring back a removed layout: its file is in that backup's `layouts/` folder, from where you can copy it back to `layouts/`.

## Migrating from Herdr Koboolean Toolkit

This project was first published as **Herdr Koboolean Toolkit** (`koboolean/herdr-koboolean-toolkit`). The repository was renamed; the old URL redirects, but point your clone at the new one:

```sh
git remote set-url origin https://github.com/koboolean/herdr-grid-toolkit.git
git pull --ff-only
./install.sh update all             # Windows: .\install.ps1 update all
```

Your clone's folder name doesn't matter. The rename kept version 0.1.0, so the installer decides what to move from what is installed, not from a version number. The next `install` or `update`:

- **moves the installer's folder** `herdr-koboolean-toolkit/` to `herdr-grid-toolkit/` whole (manifest and every backup as they were; only the manifest's own references are updated). If both folders exist, it stops without merging anything; keep the one you want and run it again.
- **copies the layout** `koboolean-toolkit` as `grid-toolkit` (titled Grid Toolkit) as it stands: the Grid, sizes, herdr-git's views, blocks you or other Mods added, and its key section (`layout:koboolean-toolkit` → `layout:grid-toolkit`). Your Grid, terminals, agents, machine connections, keys and settings stay as they are.
- **never switches layouts for you.** Show Grid Toolkit with `herdr-app do layout.switch '{"name":"grid-toolkit"}'` (macOS, Git Bash) or `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'` (Windows PowerShell 5.1), or press Cmd+Shift+L / Ctrl+Shift+L (next layout) until it shows; `status` reminds you. After that, a later `update all` removes `koboolean-toolkit` and the Toolkit's own keys in its section, unless you changed it since it was copied (then it stays and is reported).
- **moves the language setting** to `grid-toolkit.language` the first time the Grid starts; until then it is read from `koboolean-toolkit.language`, which is never removed.

Herdr keeps its own per-layout clicks (panel sizes, shown and hidden panels) in a folder of its own, and the only official way to copy them (`layout.clone`) switches layouts, so the new layout starts from the layout file's sizes and panels the first time you show it.

**If you installed from the earlier `v0.1.0` tag** (a detached checkout): that tag was removed when the project was renamed, and the new `v0.1.0` points to a different commit. Check `git status` first for changes of your own. If `git rev-parse v0.1.0` prints `da8629294b43bb7b949c40a063af4ef9c5fbebe6`, that is the earlier tag and you can delete just it (`git tag -d v0.1.0`); then switch to `main` yourself (`git switch main`) and update as above.

**Installs older than 0.1.0** with the Toolkit's own Usage Bar: the next `install` or `update` takes it out once. It first puts back the Claude Code statusLine it had set (a statusLine you set yourself is left), then removes the Usage Bar blocks and files the Toolkit added (an earlier Usage Mod's files it had replaced come back) and the caches its collector wrote. Everything is backed up first and put back if the run fails. If Claude Code's settings can't be read or written, or a command of your own still calls the old collector, the files it runs stay and the next update finishes the job. Caches whose owner is uncertain (another Mod in `mods/usage-bar`) are kept. `install usage-bar`, `install claude-statusline` and `--dock` now only say that this support was removed.

## Known Limitations

- **Picking the shown space** changes nothing: Herdr reports no event for it. In the Grid that is the selected cell's space. Picking the shown agent while no Grid cell has had the keyboard doesn't leave the Grid either; use the Grid button or its shortcut.
- **Windows and herdr-git:** herdr-git can't read repositories in folders on the computer itself (it needs `env`, which isn't on Windows' PATH); folders on a connected machine work. This is herdr-git's limit; the Toolkit doesn't work around it.
- **Windows and the external Usage Bar:** that project doesn't support Windows.
- **herdr-git's branch selector:** it can't sit between Files and Changes (Herdr draws them as one block), has no icon-only mode, and recent herdr-git versions don't draw the line under it. A layout made before 0.1.0's alignment fix may show it about 4 px low after updating herdr-git to `bac5e44` or later: add `"padding": [4, 0], "background": "chrome"` to the `git-vcs-widget` block, or rebuild and place other Mods' blocks again.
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

There are no dependencies and no build step. After a change, run `npm test`, reinstall with `./install.sh update terminal-grid machine-login` (Herdr reloads the Mods without a restart) and check the installed copies with `herdr-app check`. Guidance for coding agents is in [CLAUDE.md](CLAUDE.md); [AGENTS.md](AGENTS.md) points other agents to it.

**Adding a language:** translations live in `shared/i18n/locales/`, with `en.js` as the reference. Add `<code>.js` with every key and placeholder (`{name}`; English plurals use `{ one, other }`), register it in `CATALOGS` and `LANGUAGES` in `shared/i18n/index.js`, run `npm run gallery` and `npm test`, and check toolbars and popups for clipping in a real Herdr window.

## License

[MIT License](LICENSE) © koboolean.

## Acknowledgements

- [Herdr](https://github.com/herdrdev/herdr-app): the app this extends. Herdr 0.1.18's tabs Mod was the reference for the Files and Changes buttons in the Grid toolbar (Apache License 2.0).
- [herdr-git](https://github.com/ukkiee/herdr-git) by ukkiee (MIT), whose views the Toolkit places when it is installed.
- Details and license texts: [THIRD_PARTY.md](THIRD_PARTY.md) and [licenses/](licenses/).
