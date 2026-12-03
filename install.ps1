$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Node.js 18+ is required.'
}
& node (Join-Path $PSScriptRoot 'install.mjs') @args
exit $LASTEXITCODE
