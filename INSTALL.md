[English](INSTALL.md) | [한국어](INSTALL.ko.md)

# Installing Herdr Grid Toolkit

This guide is for people installing Herdr Grid Toolkit by hand and for AI coding agents (Claude Code, Codex and others) installing it for someone. The [README](README.md) gives the overview; this guide has the installer's details, and [docs/USAGE.md](docs/USAGE.md) how to use the Toolkit.

## 1. Installation Overview

1. Install Herdr Grid Toolkit from its latest release.
2. Show the **Grid Toolkit** layout.

This guide installs only the Toolkit itself: the Grid Toolkit layout, the Terminal Grid Mod and Machine Login. Other Mods the Toolkit works with, such as herdr-git, are separate projects you install yourself by their own instructions if you want them; the Toolkit works without them and never installs, updates or removes them. See the README's [Compatible Mods](README.md#compatible-mods).

## 2. Requirements

- **Herdr 0.1.18 or later** (checked with 0.1.20). Open Herdr once before installing, so it writes `layouts/main.json`.
- **Node.js 18 or later** on the computer that runs the installer. On Windows, for example `winget install OpenJS.NodeJS.LTS`.
- **Git**, to get the Toolkit (Git for Windows on Windows).
- `herdr-app --version`, `hc --version` and `herdr-app status` should answer.

| Platform | Status |
|---|---|
| macOS on Apple Silicon | Verified on real machines |
| Windows 11 (Windows PowerShell 5.1, Git Bash) | Verified on a real machine |
| Linux AMD64 and ARM64 (Ubuntu 24.04, X11; `install.sh`) | Verified in Docker ([docker/README.md](docker/README.md)) |
| macOS on Intel, native Linux desktops, PowerShell 7, cmd.exe | Not verified |

Platforms not listed as verified may work but are not claimed. See the [verification history](docs/VERIFICATION.md). The table is for this guide's installer; adding the Toolkit from Herdr's Gallery was checked on Windows 11 and Linux ARM64 in Docker, on macOS in part (README, [Compatibility](README.md#compatibility)).

The Herdr settings folder (`<HERDR_HOME>` below) is `~/.config/herdr-app` by default; on Windows the installer also looks at `%APPDATA%\herdr-app`. `HERDR_APP_HOME` or `--home DIR` chooses another one.

## 3. Install Herdr Grid Toolkit

Install the latest **release**, not the `main` branch (that is development work). The latest release is at <https://github.com/koboolean/herdr-grid-toolkit/releases/latest>; the commands below use `v0.7.2`. Replace it with the latest release's tag.

### Already installed?

If `<HERDR_HOME>/herdr-grid-toolkit/manifest.json` exists, the Toolkit is installed. Don't reinstall it or remove anything; update the clone you installed from instead:

```sh
cd herdr-grid-toolkit                 # the folder you cloned into
git status                            # changes of your own? commit or stash them first; never discard them
git fetch --tags
git checkout v0.7.2                   # the latest release's tag
./install.sh update all               # Windows PowerShell: .\install.ps1 update all
```

If you follow the development version (`main`) on purpose, use `git checkout main` and `git pull --ff-only` instead of the tag; `main` isn't the default for anyone else.

Added from Herdr's Gallery instead (`<HERDR_HOME>/layouts/grid-toolkit.json` and `mods/terminal-grid/` there, but no `herdr-grid-toolkit/manifest.json`)? Don't add it again; follow *New installation* below: `install all` takes over the layout and Mods while they are as the Gallery added them, and stops without changing anything when the layout was changed by hand ([From Herdr's Gallery](#from-herdrs-gallery) below).

An install made under the earlier name (Herdr Koboolean Toolkit, `herdr-koboolean-toolkit/` in the settings folder) is moved by the same `update all`; see [Migrating from Herdr Koboolean Toolkit](#migrating-from-herdr-koboolean-toolkit) below.

### New installation

macOS:

```sh
git clone --branch v0.7.2 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

Windows PowerShell:

```powershell
git clone --branch v0.7.2 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
.\install.ps1 install all
```

`install all` installs the Grid Toolkit layout, the Terminal Grid Mod and Machine Login. It backs up the files it is about to change, prints the backup's path, and checks both Mods with `herdr-app check`. Add `--lang ko` for Korean installer messages. Git (`git clone`) leaves the clone on a fixed release ("detached HEAD"); that is expected.

### Show the Grid Toolkit layout

The installer never switches layouts. Show Grid Toolkit with:

| Shell | Command |
|---|---|
| macOS Terminal, Git Bash | `herdr-app do layout.switch '{"name":"grid-toolkit"}'` |
| Windows PowerShell 5.1 | `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'` |

Or press Cmd+Shift+L (macOS) / Ctrl+Shift+L (Windows, Linux), which goes to the next layout each time, until Grid Toolkit shows. Then the grid icon at the top (Cmd+Option+G / Ctrl+Shift+G) opens the Grid; see [Getting Started](docs/USAGE.md#getting-started).

## 4. Installation Complete

- `./install.sh status` (`.\install.ps1 status`) lists what is installed and the layout on screen.
- `herdr-app status` shows the layout on screen and any errors.
- To update later: section 3, "Already installed?". To remove: [Uninstalling](#uninstalling) below.
- `status` also has lines for Mods the Toolkit works with (`git-tools`, `herdr-git`). They only say whether such a Mod is integrated; `not installed` there is normal and doesn't affect the Toolkit's installation. A Mod you install later is integrated by running `update all` again (README, [Compatible Mods](README.md#compatible-mods)).

## 5. Instructions for AI Agents

You are installing Herdr Grid Toolkit for a person. Speak their language. Do only what installing needs.

### Flow

1. Check the OS and the requirements (section 2). If something is missing, say what and stop; don't install Herdr or Node.js without the person's go-ahead.
2. Check whether the Toolkit is installed (`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`; without it, `layouts/grid-toolkit.json` with `mods/terminal-grid/` means it was added from Herdr's Gallery: section 3).
3. Install or update the Toolkit from the latest release (section 3).
4. Grid Toolkit layout: the installer never switches layouts. Run the official switch command for the person's shell (section 3) when they asked to use or show Grid Toolkit, or their request already includes switching to it; don't ask again then. If they only asked to install, give them the command, or ask whether to show it.
5. Report the result briefly (below).

### Rules

- Install only the Toolkit. Don't ask whether to install other Mods (herdr-git, a Usage Bar or any other), and don't download, clone, install, update, remove, sign in to or configure them. Mods already installed stay as they are; the Toolkit's `install`/`update` integrates the ones it supports by itself.
- Don't ask again about a layout switch the person's request already included.
- Don't reinstall what is installed; use `update all` for the Toolkit. If the clone has changes of the person's own (`git status`), ask what to do; never overwrite or discard them.
- Don't change any project's source: not the Toolkit's, not another Mod's.
- Keep the person's terminals, agents, machine connections and settings. Don't close, reset or remove anything, and don't restart Herdr.
- Keep the installer's protections: no `--force`, no `--rebuild`, no `uninstall` unless the person asks for it. The installer makes its own backups; add no backup steps of your own.
- Don't sign in to anything, change sign-in settings, or read, collect or print credentials, tokens or API keys. If macOS asks for Keychain access, the person grants it.
- If a step fails, show the error and stop; don't work around it.
- Check only that installation succeeded (`status`, `herdr-app status`); run no feature or regression tests.

### Final report

Report only what actually happened, for example:

```text
Herdr Grid Toolkit installation complete.

- Herdr Grid Toolkit: Installed (v0.7.2)

Active layout: Grid Toolkit
```

Write "Active layout" as `herdr-app status` shows it. Never report something as installed that isn't.

## 6. Reference: other installer tasks

What an installation needs is above; this section is for later tasks and special cases.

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

#### From Herdr's Gallery

The repository's `grid-toolkit/` folder is laid out for [Herdr's Gallery](https://herdr.dev/gallery/) under **Layouts**: the Grid Toolkit layout, the Terminal Grid and Machine Login Mods with their translations, a `RECIPE.md` and a preview. Once the Gallery lists it, its "add" line has your agent copy that layout and the two Mod folders into Herdr's settings folder, the way Herdr adds any Gallery layout. What that gives you, and what it doesn't:

| | From the Gallery | With the installer |
|---|---|---|
| The Grid Toolkit layout, Terminal Grid, Machine Login | Yes | Yes |
| The Grid's keys (toggle, moving between cells, safe close) | Set by the Grid on its first start in the layout, from your own bindings | Set by the installer, from your own bindings |
| Toolkit buttons beside the tab bar | Left on every system | Right on macOS, left on Windows and Linux |
| The Grid in herdr-git's git-tools layout, herdr-git's panels | No | Yes (`install git-tools`, panels when herdr-git is installed) |
| Backups, update, status, uninstall, restore | No: delete the files to remove it | Yes |

Already installed with the installer? Don't add it again from the Gallery; update it with `update all` (see [Updating](#updating)). Herdr's Gallery steps never overwrite: on a name already there they add renamed copies, which the Toolkit doesn't support (its Mods find their blocks and commands by their own names). Herdr offers no way for an entry to check what is installed first; the recipe asks the agent to stop instead. To update a Gallery copy, or to have the installer manage it, run `install all` from a clone: it takes over the layout and Mods while they are as the Gallery added them (a layout you changed stays yours and the installer stops; see [Updating](#updating)).

### Updating

To update to the latest stable release (its tag is on the [releases page](https://github.com/koboolean/herdr-grid-toolkit/releases/latest)):

```sh
cd herdr-grid-toolkit        # or the folder you cloned into, whatever its name
git status                   # changes of your own? commit or stash them first; never discard them
git fetch --tags
git checkout v0.7.2          # the latest release's tag
./install.sh update all      # Windows: .\install.ps1 update all
```

**Development version:** if you follow the `main` branch instead, run `git checkout main` and `git pull --ff-only`, then `update all`. `main` may hold changes not yet released.

`update all` updates **what is installed** and never adds a feature; a repeat changes nothing. It keeps the Grid Toolkit layout you have: it only adds Toolkit parts that are missing and keeps the Toolkit's own controls in order. Herdr reloads the Mods without a restart.

`install toolkit-layout --rebuild` is not an update: it writes the layout again in the Toolkit's design. The previous file goes into the backup first, it is refused while the layout is on screen, and blocks another Mod added (for example an external Usage Bar) are not in the new file, so place them again.

**Backups** are kept under `herdr-grid-toolkit/backups/` in the Herdr settings folder. `restore BACKUP_NAME` puts back `keys.json`, `settings.json` and personal layouts that still exist from that backup; without a name it uses the oldest one, the state before the Toolkit first changed anything. It backs up the present state first, doesn't restore Mod files, `shared.json` or Claude Code settings, doesn't remove layouts made later and doesn't uninstall features.

### Uninstalling

```sh
./install.sh uninstall all          # Windows: .\install.ps1 uninstall all
```

This removes what the Toolkit installed: its Mods, the Grid Toolkit layout and its keys. herdr-git, another Mod's files and its own settings are never removed. Before anything changes it checks two things, and if either fails nothing is removed:

- **The layout on screen.** The Grid Toolkit layout can't be removed while it is shown. Show another layout first (`herdr-app do layout.switch '{"name":"main"}'`; in Windows PowerShell 5.1 write the inner quotes as `\"`, see [Troubleshooting](docs/USAGE.md#troubleshooting); or Cmd+Shift+L / Ctrl+Shift+L for the next one). `--force` doesn't change this.
- **Changes made to the layout.** If its structure was changed since the Toolkit made it (blocks you added, moved or removed, including a block another Mod's instructions had you add, such as an external Usage Bar), the run stops and names the file, so your changes aren't lost by surprise. Sizes, folds, shown panels and the Grid's own cells don't count as changes.

If you do want that changed layout gone, check what you added to it first, then run `./install.sh uninstall all --force` (`.\install.ps1 uninstall all --force`). The layout file is removed together with everything placed in it (your blocks and other Mods' blocks; the other Mods themselves stay installed). `--force` only lets a changed layout go (and lets the installer run without `herdr-app`); it doesn't remove the layout on screen and doesn't remove files the Toolkit didn't install. Using an external Usage Bar doesn't by itself mean you need `--force`: you can instead take its block out of the layout first.

A backup is made before anything is removed, under `herdr-grid-toolkit/backups/` in the settings folder, and backups stay after uninstalling. `restore` puts back `keys.json`, `settings.json` and layouts that still exist, so it doesn't bring back a removed layout: its file is in that backup's `layouts/` folder, from where you can copy it back to `layouts/`.

### Migrating from Herdr Koboolean Toolkit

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
