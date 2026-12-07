#!/bin/bash
# Starts the virtual X display, a small XFCE desktop, VNC (container-internal only) and noVNC,
# installs Herdr once with its official script and clones the Toolkit once, then starts Herdr.
set -u
export DISPLAY=${DISPLAY:-:1}
export XDG_RUNTIME_DIR=/tmp/runtime-$(id -u)
mkdir -p "$XDG_RUNTIME_DIR" && chmod 700 "$XDG_RUNTIME_DIR"
GEOMETRY=${GEOMETRY:-1920x1080}
log=$HOME/.cache/herdr-docker
mkdir -p "$log" "$HOME/.local/bin"

# A container stopped uncleanly leaves the X lock behind.
rm -f "/tmp/.X${DISPLAY#:}-lock" "/tmp/.X11-unix/X${DISPLAY#:}"

Xvfb "$DISPLAY" -screen 0 "${GEOMETRY}x24" -nolisten tcp >"$log/xvfb.log" 2>&1 &
for _ in $(seq 50); do xdpyinfo >/dev/null 2>&1 && break; sleep 0.1; done

eval "$(dbus-launch --sh-syntax)"
export DBUS_SESSION_BUS_ADDRESS
printf 'export DBUS_SESSION_BUS_ADDRESS=%q\nexport DISPLAY=%q\nexport XDG_RUNTIME_DIR=%q\n' \
  "$DBUS_SESSION_BUS_ADDRESS" "$DISPLAY" "$XDG_RUNTIME_DIR" > "$XDG_RUNTIME_DIR/session.env"
startxfce4 >"$log/xfce.log" 2>&1 &
# Herdr picks its own window frame only when a window manager is already running.
for _ in $(seq 100); do xprop -root _NET_SUPPORTING_WM_CHECK 2>/dev/null | grep -q 'window id' && break; sleep 0.1; done

# VNC listens on the container's loopback only; noVNC is the one published port (127.0.0.1 on the host).
vnc_auth=(-nopw)
if [ -n "${VNC_PASSWORD:-}" ]; then
  x11vnc -storepasswd "$VNC_PASSWORD" "$HOME/.cache/herdr-docker/vncpass" >/dev/null 2>&1
  vnc_auth=(-rfbauth "$HOME/.cache/herdr-docker/vncpass")
fi
x11vnc -display "$DISPLAY" -localhost -rfbport 5900 -forever -shared -quiet "${vnc_auth[@]}" >"$log/x11vnc.log" 2>&1 &
websockify --web /usr/share/novnc 6080 localhost:5900 >"$log/novnc.log" 2>&1 &

# Herdr: official installer, once (kept in the home volume; run it again to update).
if [ ! -x "$HOME/.local/bin/herdr-app" ] && [ "${HERDR_INSTALL:-1}" = 1 ]; then
  curl -fsSL https://releases.herdr.dev/app/install.sh | sh >"$log/herdr-install.log" 2>&1 \
    || echo "herdr install failed: see $log/herdr-install.log" >&2
fi

# Workspace: a container-only clone, once (kept in the home volume).
work=$HOME/work/herdr-grid-toolkit
if [ ! -d "$work/.git" ] && [ -n "${TOOLKIT_REPO:-}" ]; then
  mkdir -p "$HOME/work" && git clone -q "$TOOLKIT_REPO" "$work" >"$log/clone.log" 2>&1 \
    || echo "clone failed: see $log/clone.log" >&2
fi

[ "${HERDR_AUTOSTART:-1}" = 1 ] && [ -x "$HOME/.local/bin/herdr-app" ] && herdr-gui start

echo "ready: http://localhost:6080/vnc.html (display $DISPLAY, $GEOMETRY)"
exec sleep infinity
