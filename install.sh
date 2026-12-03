#!/bin/sh
set -eu
cd "$(dirname "$0")"
command -v node >/dev/null || { printf '%s\n' 'Node.js 18+ is required.' >&2; exit 1; }
exec node ./install.mjs "$@"
