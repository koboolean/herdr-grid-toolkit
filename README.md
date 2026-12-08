[English](README.md) | [한국어](README.ko.md)

# Herdr Grid Toolkit

**One grid. Multiple spaces. Multiple machines.**

Cross-machine, cross-space terminal grids for [Herdr](https://github.com/herdrdev/herdr-app). Arrange and interact with existing terminals from multiple spaces and machines in a single customizable grid, without interrupting your running sessions. It is an independent project, not part of Herdr, built on Herdr's public Mod and layout APIs.

![Herdr Grid Toolkit: a 2×3 Grid of six spaces, with a chat view, agents' status, cell names and colors](docs/images/grid-toolkit.png)

*A 2×3 Grid of six spaces: an agent shown as chat (herdr-chat), two agents' terminals with their status, and three shells, each cell with its own name and color, beside Herdr's sidebar. Sample projects; the sidebar's other spaces were renamed for the picture.*

## Features

- **Terminal Grid:** shows terminals from any space or connected machine side by side, 1×1 to 10×10, and you type into them directly.
- **Nothing restarts:** a cell only shows a terminal Herdr already runs, so agents and shells keep their processes and state.
- **Arrange freely:** drag cells to swap or move them, resize rows and columns, remove cells, and zoom one cell.
- **Back in one keystroke:** the Grid you arranged is saved; one button or shortcut switches between it and your tabs.
- **Grid Profiles:** save whole arrangements under a name and switch between them.
- **Agent status:** each cell shows Herdr's status for its agent, and the toolbar sums up which agents need you.
- **Cell names and colors:** give a cell its own label and a color mark.
- **Machine Login:** a sidebar button for each connected machine that needs a login.
- **Optional chat view:** with [herdr-chat](https://github.com/naruse/herdr-chat) installed, an agent's cell can show its chat instead of its terminal.
- **Safe installer:** backs up before every change and never overwrites files or layouts you edited; English and Korean.

## Installation

Herdr 0.1.18 or later (checked with 0.1.20) and, for the installer, Node.js 18 or later. Details: the [Installation Guide](INSTALL.md).

### Install with AI (recommended)

Give your coding agent (Claude Code, Codex or another) this prompt:

```text
Read https://github.com/koboolean/herdr-grid-toolkit/blob/main/INSTALL.md and install Herdr Grid Toolkit following the instructions.
```

It checks the requirements, installs the latest stable release, and tells you how to show the Grid Toolkit layout. It installs only the Toolkit, never other Mods.

### Manual installation

The latest stable release is `v0.7.0`:

```sh
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all            # Windows PowerShell: .\install.ps1 install all
```

Then show the layout with `herdr-app do layout.switch '{"name":"grid-toolkit"}'` (Windows PowerShell 5.1: `'{\"name\":\"grid-toolkit\"}'`) and press the grid icon at the top (Cmd+Option+G on macOS, Ctrl+Shift+G on Windows and Linux). Updating, uninstalling, backups and the other installer commands are in the [Installation Guide](INSTALL.md#6-reference-other-installer-tasks).

### From Herdr's Gallery

The repository's `grid-toolkit/` folder is laid out for [Herdr's Gallery](https://herdr.dev/gallery/) under **Layouts**. Once the Gallery lists it, its own "add" line has your agent copy the layout and the two Mods, as Herdr adds any Gallery layout. A Gallery copy has no installer: no backups, update, status or uninstall commands and no herdr-git integration, and the Toolkit's buttons sit left of the tab bar on every system. Running the installer's `install all` later takes it over while it is as the Gallery added it ([details](INSTALL.md#from-herdrs-gallery)).

> **Already installed with the installer?** Don't add it again from the Gallery: update with `./install.sh update all` (`.\install.ps1 update all`). The Gallery adds renamed copies when the names are taken, and the Toolkit doesn't support them.

## Compatibility

| Platform | Installer | From the Gallery |
|---|---|---|
| macOS on Apple Silicon | Verified | Partly verified (Mods' checks, installer takeover) |
| Windows 11 | Verified | Verified |
| Linux AMD64 and ARM64 (Ubuntu 24.04, X11, in Docker) | Verified | ARM64 verified, AMD64 not |
| macOS on Intel, native Linux desktops | Not verified | Not verified |

"Verified" means installed and used with real input there; Linux was checked in the optional [Docker environment](docker/README.md), which isn't an install path. Platforms not listed as verified may work but are not claimed. Details: the [verification history](docs/VERIFICATION.md).

## Compatible Mods

These are separate projects with their own installation, updates and licenses. The Toolkit doesn't need, install, update or remove them; it works with them when you install them yourself. Details and limits: [Using the Toolkit](docs/USAGE.md#compatible-mods).

| Mod | What the Toolkit does with it | Note |
|---|---|---|
| [herdr-git](https://github.com/ukkiee/herdr-git) by ukkiee | Places its Changes, Files, Log and branch views in the Grid Toolkit layout, following the focused cell | Run `update all` once after installing it; on Windows it can't read local folders (its limit) |
| [herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar) by berkeatac | Nothing automatic: you add its block to the layout | Doesn't support Windows |
| [herdr-chat](https://github.com/naruse/herdr-chat) by naruse | Lets an agent's cell switch to its chat view and back | Verified with Claude Code on macOS, and remote macOS agents from Windows; not for local agents on Windows (its limit) |

## Documentation

- [Installation Guide](INSTALL.md): requirements, installing, updating, uninstalling, backups, the Gallery, moving from Herdr Koboolean Toolkit
- [Using the Toolkit](docs/USAGE.md): the Grid, profiles, the layout, Machine Login, shortcuts, compatible Mods, known limits, troubleshooting, contributing
- [Verification history](docs/VERIFICATION.md)
- [Releases](https://github.com/koboolean/herdr-grid-toolkit/releases): what changed in each version
- Contributors and coding agents: [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md)

## License

[MIT License](LICENSE) © koboolean. Built for [Herdr](https://github.com/herdrdev/herdr-app) (Apache License 2.0), whose tabs Mod was the reference for the Grid toolbar's Files and Changes buttons; places [herdr-git](https://github.com/ukkiee/herdr-git)'s views (MIT) when it is installed. Details: [THIRD_PARTY.md](THIRD_PARTY.md), [licenses/](licenses/).
