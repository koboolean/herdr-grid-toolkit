# herdr-grid-toolkit

One grid. Multiple spaces. Multiple machines. A whole window, Herdr Grid Toolkit's, whose centre can turn from the usual tabs into a grid of the terminals you already run: shells and agents from different spaces, on this computer or on connected machines, side by side, each one typed into directly. Nothing is started, moved or closed: a cell only shows a terminal Herdr already runs.

![herdr-grid-toolkit](preview.png)

## What you see

- **Left, the sidebar (268 px):** Herdr's brand row, then Machine Login (0 px until a connected machine needs a login, then one row per machine with a Login button), Spaces, Agents, and Herdr's footer.
- **Top row (42 px):** the Grid button (60 px, left), then Herdr's tab bar. In the Grid the tab bar gives way to the Grid toolbar: size (rows × columns), profiles, the agents' status summary, font size, fill, clear, settings, then Files and Changes and, where the system draws none, the window buttons.
- **Centre:** the active tab as usual, or the Grid. Each cell has a 30 px header with its project (or its own name), machine, tab and terminal, its status (Working, Needs input, Done, Idle, Disconnected), a 3 px colour mark when it has one, and buttons: open, replace, chat (with herdr-chat), maximize, clear, more. An empty cell offers to pick a terminal.
- **Right, hidden at first:** Herdr's Files and Changes panel (368 px).
- **Bottom row (28 px):** Herdr's status bar.

## How it behaves

- The Grid button (or Cmd+Option+G on macOS, Ctrl+Shift+G on Windows and Linux) switches between the tabs and the Grid; the Grid comes back as you left it. The first time it asks for rows and columns (1×1 to 10×10).
- Click an empty cell or a header's replace button: a picker lists every terminal, grouped by machine, with search and filters (all, unassigned, assigned). Drag a header to swap or move cells; drag borders to resize. Right-click a header (or ⋯) to rename the cell, give it a colour, maximize it or unassign it (the terminal keeps running).
- Agents' status comes from Herdr: a cell that needs input is framed in the theme's blocked colour. Picking a space or agent in the sidebar that a cell shows keeps the Grid and gives that cell the keyboard; other picks go back to the tabs.
- Profiles save and switch whole grids. Machine Login runs `hc machine login <name>` in a new tab of a local space.
- With [herdr-git](https://github.com/ukkiee/herdr-git) or [herdr-chat](https://github.com/naruse/herdr-chat) installed (separate projects, never added by this), Git buttons appear in the top row, and an agent's cell can switch to a chat view (experimental).

## Built from

- `layouts/grid-toolkit.json`: Herdr's shipped mods (`workspace-chrome`, `spaces`, `agents`, `tabs`, `files`, `changes`, `workspace-status`) around the Grid. The active-tab block `main` sits in stack `tg-git-terminal-mode` with `tg-grid`; the tab bar in stack `tg-tab-mode` with `tg-grid-toolbar`.
- `mods/terminal-grid/`: one Mod, many roles by `props.role` (`bar`, `controls`, `header`, `empty`, `measure`, and popups). Only the `bar` copy writes the layout, through `herdr-app do layout.set`. State lives in shared key `terminal-grid.state`, profiles in `terminal-grid.profiles`. It calls `panes()`, `terminals()`, `spaces()`, `machines()`, `focused()`, `space.select`, `tab.select`, `pane.focus`, `layout.*`, and runs `herdr-app`.
- `mods/machine-login/`: the sidebar block; runs `hc machine ls --json` every 15 seconds and `hc machine login` in a new tab.
- Both Mods carry their translations in `i18n/` (English, Korean).

## Watch out

- Both Mods run programs (`herdr-app`, `hc`). Machine Login only lists machines and starts logins the person clicks; it never handles passwords.
- **Already installed?** If `mods/terminal-grid/`, `mods/machine-login/` or `layouts/grid-toolkit.json` exists, the Toolkit is installed already (from here or its installer). Don't add renamed copies: the Mods find their blocks and commands by their own names (`terminal-grid`, `machine-login`), so renamed ones aren't supported and don't work. Stop and tell the person instead: an install made with the installer updates with its `update all` (`./install.sh update all`, Windows `.\install.ps1 update all`); a copy added from here is taken over by the installer as below.
- **Keys:** on the Grid bar's first start in this layout, it adds the Grid's keys to this layout's own section of `keys.json` (`layout:grid-toolkit`), from the person's own bindings, as the installer does: the Grid toggle, every key bound to `pane.go` (cells aren't panes), and the tab and pane close keys (in the Grid they never close the tab hidden behind it). It never replaces a key already set in that section, does this once, and does nothing when the installer manages this layout (its `herdr-grid-toolkit/manifest.json` lists `toolkit-layout`).
- The Toolkit's buttons sit left of the tab bar on every system here (Windows' tab bar takes nothing after its window buttons). The installer puts them on the right on macOS.
- **Added this way, there is no installer:** no backups, no record of what was added, no update or uninstall command. To update, or to have the installer manage it from then on, run the installer from a clone of the repository (`./install.sh install all`, Windows `.\install.ps1 install all`): it takes over this layout and these Mods while they are as added (a layout changed by hand stays the person's and the installer stops). To remove it without the installer: switch to another layout, then delete `layouts/grid-toolkit.json`, `mods/terminal-grid/`, `mods/machine-login/` and the `layout:grid-toolkit` section of `keys.json`.
- Herdr 0.1.18 or later.

## Done when

- `herdr-app check` passes for `mods/terminal-grid` and `mods/machine-login`.
- `layout.switch {"name": "grid-toolkit"}` shows the layout with no errors in `herdr-app status`.
- The Grid button opens the rows-and-columns picker; a picked terminal shows in its cell and takes typing.
- `keys.json` has a `layout:grid-toolkit` section with `terminal-grid.toggle`.
- More: the project's README, <https://github.com/koboolean/herdr-grid-toolkit>.
