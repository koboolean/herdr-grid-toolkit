#!/bin/bash
# herdr-gui start|stop|restart|shot [file]|env — the Herdr window on the container's display.
# `restart` restarts the app only, with Herdr's own app.restart (herdr-core and its terminals keep running).
set -u
. "/tmp/runtime-$(id -u)/session.env"
log=$HOME/.cache/herdr-docker/herdr-app.log
case "${1:-start}" in
  start) pgrep -u "$(id -u)" -x herdr-app >/dev/null || (setsid herdr-app >>"$log" 2>&1 &) ;;
  stop) pkill -u "$(id -u)" -x herdr-app; for _ in $(seq 50); do pgrep -u "$(id -u)" -x herdr-app >/dev/null || break; sleep 0.1; done ;;
  restart) if pgrep -u "$(id -u)" -x herdr-app >/dev/null; then herdr-app do app.restart >/dev/null; else "$0" start; fi ;;
  shot) import -window root "${2:-$HOME/shot.png}" && echo "${2:-$HOME/shot.png}" ;;
  env) cat "/tmp/runtime-$(id -u)/session.env" ;;
  *) echo "usage: herdr-gui start|stop|restart|shot [file]|env" >&2; exit 2 ;;
esac
