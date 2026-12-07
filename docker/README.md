# Linux development and verification environment (Docker)

An optional Linux desktop in a container, for developing and checking Herdr Grid Toolkit on Linux without touching the Herdr you use: Ubuntu 24.04, a virtual X11 display (Xvfb), a small XFCE desktop, VNC reached through noVNC in your browser, Mesa's software Vulkan (lavapipe, no GPU), Herdr installed with its official script, and a container-only clone of this repository.

This is not a way to install the Toolkit. People install it with `install.sh` / `install.ps1` ([INSTALL.md](../INSTALL.md)); the container uses the same installer.

| | Status |
|---|---|
| Linux AMD64 (Docker Desktop on Windows 11, WSL 2 backend) | Verified: Herdr window, terminals, Toolkit install, Grid with real mouse and keys |
| Linux ARM64 (OrbStack on macOS, Apple Silicon: native arm64, no emulation) | Verified: the same image and compose file; Herdr's `linux-aarch64` build, window, terminals, Toolkit install, Grid with real mouse and keys |
| Native Linux desktops (Wayland, GPU drivers) | Not verified |

## Start

Needs Docker with Compose v2 (Docker Desktop, or Docker Engine on Linux). From the repository root:

```sh
docker compose -f docker/compose.yaml up -d --build   # first start: builds, installs Herdr, clones the Toolkit
docker compose -f docker/compose.yaml ps
docker compose -f docker/compose.yaml logs herdr      # "ready: http://localhost:6080/vnc.html" when up
```

Open <http://localhost:6080/vnc.html> and press Connect. The first start takes a few minutes (packages, Herdr's download).

Options (environment variables, or a `docker/.env` file you don't commit):

| Variable | Default | |
|---|---|---|
| `GEOMETRY` | `1920x1080` | screen size |
| `NOVNC_PORT` | `6080` | host port, bound to 127.0.0.1 only |
| `VNC_PASSWORD` | empty | a VNC password; empty means none (the port is local only) |
| `TOOLKIT_REPO` | this repository on GitHub | what the workspace clones on the first start |
| `HERDR_AUTOSTART` | `1` | `0`: don't open Herdr when the container starts |

## Shell, Herdr and the Toolkit

```sh
docker compose -f docker/compose.yaml exec herdr bash
```

Inside (user `dev`, not root; `DISPLAY=:1` is set):

```sh
herdr-gui start | stop | restart | shot [file]   # restart = Herdr's app.restart: terminals keep running
herdr-app status ; herdr-app ls ; hc --version
cd ~/work/herdr-grid-toolkit
./install.sh install all            # or: ./install.sh update all
herdr-app do layout.switch '{"name":"grid-toolkit"}'
herdr-app check ~/.config/herdr-app/mods/terminal-grid
npm test
curl -fsSL https://releases.herdr.dev/app/install.sh | sh   # update Herdr (official script)
```

From the host, run any of these with `docker compose -f docker/compose.yaml exec herdr bash -lc '...'`; that is how a coding agent on the host drives the container. Use `bash` (any form): the image sets umask 022 for it, because some runtimes (OrbStack) start `exec` shells with umask 0000 and the installer's files would be world-writable; plain `sh -c` doesn't read that. `hc` reaches herdr-core from any `exec` shell (the image sets the `XDG_RUNTIME_DIR` the core listens in).

## GUI input and screenshots

`xdotool` and ImageMagick act on the container's display, never on your own desktop:

```sh
xdotool mousemove 640 400 click 1
xdotool type --delay 40 'echo hello' ; xdotool key Return
xdotool mousemove 318 92 mousedown 1 mousemove 900 600 mouseup 1   # drag (move in steps for Mods that track it)
herdr-gui shot /tmp/shot.png
docker compose -f docker/compose.yaml cp herdr:/tmp/shot.png .
```

Screen coordinates are the display's pixels (1920×1080 by default, Herdr at 100%). Check where the keyboard is (`herdr-app status`, `focused_pane`, or a screenshot) before typing: a menu that closes on a click leaves the next keys to the terminal under it.

## Where things are kept

Everything lives in the named volume `herdr-grid-toolkit-dev_home`, mounted as `/home/dev`:

- Herdr (`~/.local/share/herdr-app`, `~/.local/bin/herdr-app`, `herdr-core`, `hc`), its settings and data (`~/.config/herdr-app`: layouts, keys, Mods, `shared.json` with the Grid and its profiles).
- The workspace `~/work/herdr-grid-toolkit`, a clone made on the first start. Commits made there stay in the volume; to push, sign in to Git inside the container yourself (nothing from the host is copied in).
- Logs of the container's services: `~/.cache/herdr-docker/`.

Nothing from the host is mounted: not your Herdr, home folder, SSH keys, agent credentials or the Docker socket. The container isn't privileged.

| | Kept |
|---|---|
| `herdr-gui restart` (the app only) | everything, terminals and their output included |
| `docker compose ... down`, then `up -d` (also `--build`) | settings, Grid, profiles, Toolkit install, workspace. Running programs end with the container (herdr-core runs inside it); at the next start herdr-core opens the same terminals again as new shells in their folders (their output is gone), and the Grid shows them in their cells |
| `docker compose ... down -v` | nothing: removes the volume (only when you mean it) |

## Known limits

- Rendering is software Vulkan (llvmpipe): correct but slower than a GPU; fine for checks. Herdr logs `DRI3` and `xinput` warnings at start; mouse, keyboard and drag work.
- No desktop portal and no accessibility bus: Herdr logs them as missing; nothing in the Toolkit uses them.
- No agents are signed in. Install Claude Code or Codex inside the container with their official installers and sign in yourself if you need agent states (`working`, `blocked`); nothing is copied from the host. No other machines are connected unless you add them in Herdr.
- herdr-git and other external Mods aren't installed; the Toolkit works without them.

## Reaching it from another computer

The port listens on 127.0.0.1 only. Use an SSH tunnel to the host running Docker instead of opening the port:

```sh
ssh -L 6080:127.0.0.1:6080 you@docker-host   # then open http://localhost:6080/vnc.html here
```

Set `VNC_PASSWORD` too if others can sign in to that host.

## Stop

```sh
docker compose -f docker/compose.yaml down          # keeps the volume
docker compose -f docker/compose.yaml down -v       # also deletes Herdr, settings and the workspace
```
