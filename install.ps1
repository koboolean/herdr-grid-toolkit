$ErrorActionPreference = 'Stop'

# D56: node on PATH first, else Node.js's standard install folders (a PowerShell opened before Node.js
# was installed, or one whose PATH lacks it). Only these places are looked at; PATH is never changed.
function Get-NodeMajor([string] $Path) {
    try {
        $version = & $Path -e 'process.stdout.write(process.versions.node)' 2>$null
        if ($LASTEXITCODE -eq 0 -and "$version" -match '^(\d+)\.') { return [int] $Matches[1] }
    } catch { }
    return 0
}

$candidates = @()
foreach ($command in @(Get-Command node -CommandType Application -ErrorAction SilentlyContinue)) { $candidates += $command.Source }
foreach ($root in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:ProgramW6432)) {
    if ($root) { $candidates += (Join-Path $root 'nodejs\node.exe') }
}
$node = $null
foreach ($candidate in ($candidates | Select-Object -Unique)) {
    if ((Test-Path -LiteralPath $candidate -PathType Leaf) -and (Get-NodeMajor $candidate) -ge 18) { $node = $candidate; break }
}

if (-not $node) {
    $korean = $false
    for ($i = 0; $i -lt $args.Count - 1; $i++) { if ($args[$i] -eq '--lang' -and $args[$i + 1] -eq 'ko') { $korean = $true } }
    if ($korean) {
        throw 'Node.js 18 이상이 필요합니다. PATH와 표준 설치 경로(%ProgramFiles%\nodejs\node.exe)를 확인했지만 사용할 수 있는 Node.js를 찾지 못했습니다. Node.js를 설치하거나 PowerShell을 새로 연 뒤 다시 실행하세요.'
    }
    throw 'Node.js 18+ is required. No usable Node.js was found on PATH or in the standard install folder (%ProgramFiles%\nodejs\node.exe). Install Node.js, or open a new PowerShell, and run this again.'
}

& $node (Join-Path $PSScriptRoot 'install.mjs') @args
exit $LASTEXITCODE
