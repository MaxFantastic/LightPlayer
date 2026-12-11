$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

$nodeDir = Join-Path $env:LOCALAPPDATA 'Programs\nodejs'
if (Test-Path $nodeDir) {
    $env:Path = "$nodeDir;$env:Path"
}
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'

Write-Host '==> Ensuring no LightPlayer instance is holding release files...'
Get-Process -Name LightPlayer -ErrorAction SilentlyContinue | Stop-Process -Force

Write-Host '==> Typechecking and building packaged win-unpacked directory...'
npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw "npm run typecheck failed with exit code $LASTEXITCODE" }

npm.cmd run build:dir
if ($LASTEXITCODE -ne 0) { throw "npm run build:dir failed with exit code $LASTEXITCODE" }

$releaseDir = Join-Path $repoRoot 'release'
$unpackedExe = Join-Path $releaseDir 'win-unpacked\LightPlayer.exe'
if (-not (Test-Path $unpackedExe)) {
    throw "Packaged executable missing: $unpackedExe"
}

Write-Host '==> Locating Inno Setup 6 (ISCC.exe)...'
$iscc = @(
    (Get-Command iscc -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    'C:\Program Files (x86)\Inno Setup 6\ISCC.exe',
    'C:\Program Files\Inno Setup 6\ISCC.exe',
    (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe')
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $iscc) { throw 'Inno Setup 6 (ISCC.exe) was not found.' }
Write-Host "Using ISCC: $iscc"

$legacySetup = Join-Path $releaseDir 'LightPlayer-Setup-1.0.0.exe'
if (Test-Path $legacySetup) {
    Remove-Item -Path $legacySetup -Force
}

Write-Host '==> Compiling Inno Setup installer (Light Suite standard)...'
& $iscc (Join-Path $PSScriptRoot 'LightPlayer.iss')
if ($LASTEXITCODE -ne 0) { throw "ISCC failed with exit code $LASTEXITCODE" }

$setupPath = Join-Path $releaseDir 'LightPlayer-1.0.0-win-x64-Setup.exe'
if (-not (Test-Path $setupPath)) {
    throw "Installer executable missing: $setupPath"
}

Write-Host '==> Writing SHA256SUMS.txt...'
$sumsPath = Join-Path $releaseDir 'SHA256SUMS.txt'
$hashes = @(
    "$((Get-FileHash $setupPath -Algorithm SHA256).Hash)  LightPlayer-1.0.0-win-x64-Setup.exe",
    "$((Get-FileHash $unpackedExe -Algorithm SHA256).Hash)  win-unpacked\LightPlayer.exe"
)
Set-Content -Path $sumsPath -Value $hashes -Encoding UTF8

Write-Host '==> LightPlayer release artifacts ready:'
Get-ChildItem $releaseDir | Select-Object Name, Length | Format-Table -AutoSize
Get-Content $sumsPath
