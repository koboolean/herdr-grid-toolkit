#!/bin/sh
set -eu
command -v node >/dev/null || { printf '%s\n' 'Node.js 18+ is required.' >&2; exit 1; }
# D63: the caller's folder stays the working folder, so a relative --home means what it says.
exec node "$(dirname "$0")/install.mjs" "$@"
