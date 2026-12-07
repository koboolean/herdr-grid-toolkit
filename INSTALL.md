[English](INSTALL.md) | [한국어](INSTALL.ko.md)

# Installing Herdr Grid Toolkit

This guide is for people installing Herdr Grid Toolkit by hand and for AI coding agents (Claude Code, Codex and others) installing it for someone. It follows the [README](README.md); where they differ, the README is right.

## 1. Installation Overview

1. Install Herdr Grid Toolkit from its latest release.
2. Show the **Grid Toolkit** layout.
3. Optionally add Git integration ([herdr-git](https://github.com/ukkiee/herdr-git)).
4. Optionally add a Usage Bar ([herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar)), where it is supported.

Both integrations are separate projects with their own installation, updates and licenses. The Toolkit works without them and never installs, updates or changes them.

## 2. Requirements

- **Herdr 0.1.18 or later** (checked with 0.1.20). Open Herdr once before installing, so it writes `layouts/main.json`.
- **Node.js 18 or later** on the computer that runs the installer. On Windows, for example `winget install OpenJS.NodeJS.LTS`.
- **Git**, to get the Toolkit (Git for Windows on Windows).
- `herdr-app --version`, `hc --version` and `herdr-app status` should answer.

| Platform | Status |
|---|---|
| macOS on Apple Silicon | Verified on real machines |
| Windows 11 (Windows PowerShell 5.1, Git Bash) | Verified on a real machine |
| Linux AMD64 (Ubuntu 24.04, X11; `install.sh`) | Verified in Docker ([docker/README.md](docker/README.md)) |
| macOS on Intel, Linux ARM64, native Linux desktops, PowerShell 7, cmd.exe | Not verified |

Platforms not listed as verified may work but are not claimed. See the [verification history](docs/VERIFICATION.md).

The Herdr settings folder (`<HERDR_HOME>` below) is `~/.config/herdr-app` by default; on Windows the installer also looks at `%APPDATA%\herdr-app`. `HERDR_APP_HOME` or `--home DIR` chooses another one.

## 3. Install Herdr Grid Toolkit

Install the latest **release**, not the `main` branch (that is development work). The latest release is at <https://github.com/koboolean/herdr-grid-toolkit/releases/latest>; the commands below use `v0.4.0`. Replace it with the latest release's tag.

### Already installed?

If `<HERDR_HOME>/herdr-grid-toolkit/manifest.json` exists, the Toolkit is installed. Don't reinstall it or remove anything; update the clone you installed from instead:

```sh
cd herdr-grid-toolkit                 # the folder you cloned into
git status                            # changes of your own? commit or stash them first; never discard them
git fetch --tags
git checkout v0.4.0                   # the latest release's tag
./install.sh update all               # Windows PowerShell: .\install.ps1 update all
```

If you follow the development version (`main`) on purpose, use `git checkout main` and `git pull --ff-only` instead of the tag; `main` isn't the default for anyone else.

An install made under the earlier name (Herdr Koboolean Toolkit, `herdr-koboolean-toolkit/` in the settings folder) is moved by the same `update all`; see the README's [migration section](README.md#migrating-from-herdr-koboolean-toolkit).

### New installation

macOS:

```sh
git clone --branch v0.4.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

Windows PowerShell:

```powershell
git clone --branch v0.4.0 https://github.com/koboolean/herdr-grid-toolkit.git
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

## 4. Optional Git Integration

[herdr-git](https://github.com/ukkiee/herdr-git) is an external Mod, maintained separately and not required. With it installed, the Grid Toolkit layout shows its:

- **branch selector** in the top row,
- **Changes panel** (changed files, commit) in the side panel,
- **Git Log** panel under the work area,

and they follow the space or Grid cell shown. Git itself is herdr-git's.

**Versions.** Herdr Grid Toolkit is installed from a stable release. herdr-git is maintained independently and has no releases at the moment: its README installs it from its `main` branch, so the commit you get depends on when you install. The two projects version and release independently; don't pin herdr-git to a commit of your own choosing.

To add it:

1. If `<HERDR_HOME>/mods/git-tools/mod.json` exists, herdr-git is already installed: don't reinstall it, go to step 3.
2. Install herdr-git by **its own README**, from its repository. In **Windows PowerShell 5.1**, `&&` doesn't work, so run a line such as `cd herdr-git && node install.mjs` as separate commands:

   ```powershell
   cd herdr-git
   node install.mjs
   ```

   In macOS Terminal and Git Bash, its README's commands work as written. No other shell or system change is needed.
3. In the Toolkit's folder, run `./install.sh update all` (Windows PowerShell: `.\install.ps1 update all`). It places herdr-git's views in the Grid Toolkit layout without rebuilding it.
4. If herdr-git's installation showed another layout, show Grid Toolkit again (section 3).

On Windows, herdr-git can't read repositories in folders on the computer itself (it needs `env`, which isn't on Windows' PATH); folders on a connected machine work. That is herdr-git's limit.

**Git integration is not the `git-tools` layout.** Using herdr-git in Grid Toolkit needs no `git-tools` layout: herdr-git installed, then the Toolkit's `update all`, is all. So `./install.sh status` can show both of these, and that is a working integration:

```text
git-tools      not installed (…)
herdr-git      panels in the grid-toolkit layout
```

The `herdr-git` line is the one that tells whether Grid Toolkit is integrated. `install git-tools` (integrating the Grid into herdr-git's own `git-tools` layout) is a separate choice, made only if the person wants it.

## 5. Optional Usage Bar

[herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar) is an external Mod, maintained separately, that shows AI usage (for example Claude Code and Codex) and the time until it resets at the bottom of Herdr. Which providers and platforms it supports is up to that project: read its README. It doesn't support Windows.

To add it to the Grid Toolkit layout:

1. If `<HERDR_HOME>/mods/usage-bar/` exists, it is already installed: don't reinstall it; if its block is already in `layouts/grid-toolkit.json`, nothing is left to do.
2. Follow **its README's manual steps** and put its Mod folder in place. Don't use its `install.py`: it clones the layout on screen as `<layout>-usage` and switches to it, where the Toolkit's keys don't apply.
3. In `<HERDR_HOME>/layouts/grid-toolkit.json`, add one block to the bottom row `status-row`, left of Herdr's `status` block:

   ```json
   { "id": "usage-bar", "type": "block", "content": { "mod": "usage-bar" }, "size": { "weight": 1.35 }, "min": 300 }
   ```

   The bottom row is then `[ Usage Bar | Herdr Status ]`. Keep `status` as it is.

Its Claude values need macOS Keychain access, which you grant from its own popup. The Toolkit's `update` and `uninstall` leave its files and block alone; `install toolkit-layout --rebuild` doesn't keep the block, and a layout with the block added counts as changed when uninstalling (see the README's [Uninstalling](README.md#uninstalling)).

## 6. Installation Complete

- `./install.sh status` (`.\install.ps1 status`) lists what is installed and the layout on screen.
- `herdr-app status` shows the layout on screen and any errors.
- To update later: section 3, "Already installed?". To remove: the README's [Uninstalling](README.md#uninstalling).

## 7. Instructions for AI Agents

You are installing Herdr Grid Toolkit for a person. Speak their language. Do only what installing needs.

### Flow

1. Check the OS and the requirements (section 2). If something is missing, say what and stop; don't install Herdr or Node.js without the person's go-ahead.
2. Check what is installed: the Toolkit (`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`), herdr-git (`<HERDR_HOME>/mods/git-tools/mod.json`) and a Usage Bar (`<HERDR_HOME>/mods/usage-bar/`).
3. Install or update the Toolkit from the latest release (section 3).
4. Grid Toolkit layout: the installer never switches layouts. Run the official switch command for the person's shell (section 3) when they asked to use or show Grid Toolkit, or their request already includes switching to it; don't ask again then. If they only asked to install, give them the command, or ask whether to show it.
5. Ask about the optional integrations **in one question**, with only those the platform supports, then wait for the answer:
   - macOS: Git Integration and Usage Bar.
   - Windows: Git Integration only (the Usage Bar doesn't support Windows: don't offer it). Mention that herdr-git can't read repositories in local folders on Windows (section 4).
   - Leave out what is already installed: say so instead (an installed herdr-git is integrated with `update all`, not reinstalled).

   > Herdr Grid Toolkit supports the following optional integrations:
   >
   > - Git Integration: branch information, changed files, and Git history.
   > - Usage Bar: Claude Code and Codex usage information.
   >
   > Which integrations would you like to install?
6. Install and integrate the chosen ones one after another: Git Integration (section 4), then the Usage Bar (section 5). Install nothing that wasn't chosen.
7. Report the result briefly (below).

### Rules

- Install no external Mod the person didn't choose, and don't ask again about one they already answered (or a layout switch their request already included).
- Don't reinstall what is installed; use `update all` for the Toolkit. If the clone has changes of the person's own (`git status`), ask what to do; never overwrite or discard them.
- Use each external Mod's own installation instructions. Don't change any project's source: not the Toolkit's, not herdr-git's, not the Usage Bar's.
- Keep the person's terminals, agents, machine connections and settings. Don't close, reset or remove anything, and don't restart Herdr.
- Keep the installer's protections: no `--force`, no `--rebuild`, no `uninstall` unless the person asks for it. The installer makes its own backups; add no backup steps of your own.
- Don't sign in to anything, change sign-in settings, or read, collect or print credentials, tokens or API keys. If macOS asks for Keychain access, the person grants it.
- If a step fails, show the error and stop; don't work around it.
- Check only that installation succeeded (`status`, `herdr-app status`); run no feature or regression tests.

### Final report

Report only what actually happened, for example:

```text
Herdr Grid Toolkit installation complete.

- Herdr Grid Toolkit: Installed (v0.4.0)
- Git Integration: Installed / Skipped / Already installed
- Usage Bar: Installed / Skipped / Already installed / Unsupported

Active layout: Grid Toolkit
```

Write "Active layout" as `herdr-app status` shows it. Never report something as installed that isn't.
