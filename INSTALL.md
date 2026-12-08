[English](INSTALL.md) | [한국어](INSTALL.ko.md)

# Installing Herdr Grid Toolkit

This guide is for people installing Herdr Grid Toolkit by hand and for AI coding agents (Claude Code, Codex and others) installing it for someone. It follows the [README](README.md); where they differ, the README is right.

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

Platforms not listed as verified may work but are not claimed. See the [verification history](docs/VERIFICATION.md). The table is for this guide's installer; adding the Toolkit from Herdr's Gallery was checked on Windows 11 and Linux ARM64 in Docker, on macOS in part (README, [Platform Support](README.md#platform-support)).

The Herdr settings folder (`<HERDR_HOME>` below) is `~/.config/herdr-app` by default; on Windows the installer also looks at `%APPDATA%\herdr-app`. `HERDR_APP_HOME` or `--home DIR` chooses another one.

## 3. Install Herdr Grid Toolkit

Install the latest **release**, not the `main` branch (that is development work). The latest release is at <https://github.com/koboolean/herdr-grid-toolkit/releases/latest>; the commands below use `v0.7.0`. Replace it with the latest release's tag.

### Already installed?

If `<HERDR_HOME>/herdr-grid-toolkit/manifest.json` exists, the Toolkit is installed. Don't reinstall it or remove anything; update the clone you installed from instead:

```sh
cd herdr-grid-toolkit                 # the folder you cloned into
git status                            # changes of your own? commit or stash them first; never discard them
git fetch --tags
git checkout v0.7.0                   # the latest release's tag
./install.sh update all               # Windows PowerShell: .\install.ps1 update all
```

If you follow the development version (`main`) on purpose, use `git checkout main` and `git pull --ff-only` instead of the tag; `main` isn't the default for anyone else.

Added from Herdr's Gallery instead (`<HERDR_HOME>/layouts/grid-toolkit.json` and `mods/terminal-grid/` there, but no `herdr-grid-toolkit/manifest.json`)? Don't add it again; follow *New installation* below: `install all` takes over the layout and Mods while they are as the Gallery added them, and stops without changing anything when the layout was changed by hand (the README's [From Herdr's Gallery](README.md#from-herdrs-gallery)).

An install made under the earlier name (Herdr Koboolean Toolkit, `herdr-koboolean-toolkit/` in the settings folder) is moved by the same `update all`; see the README's [migration section](README.md#migrating-from-herdr-koboolean-toolkit).

### New installation

macOS:

```sh
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

Windows PowerShell:

```powershell
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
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

Or press Cmd+Shift+L (macOS) / Ctrl+Shift+L (Windows, Linux), which goes to the next layout each time, until Grid Toolkit shows. Then the grid icon at the top (Cmd+Option+G / Ctrl+Shift+G) opens the Grid; see [Getting Started](README.md#getting-started).

## 4. Installation Complete

- `./install.sh status` (`.\install.ps1 status`) lists what is installed and the layout on screen.
- `herdr-app status` shows the layout on screen and any errors.
- To update later: section 3, "Already installed?". To remove: the README's [Uninstalling](README.md#uninstalling).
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

- Herdr Grid Toolkit: Installed (v0.7.0)

Active layout: Grid Toolkit
```

Write "Active layout" as `herdr-app status` shows it. Never report something as installed that isn't.
