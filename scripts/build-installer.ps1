<#
  Builds dist\VideoStudio-Setup-<version>.exe, the installer to send to colleagues.
  Needs Inno Setup 6 (winget install JRSoftware.InnoSetup). Only studio files are packed (no videos, no jobs, no old projects).
  Usage:  powershell -File scripts\build-installer.ps1 [-Version 1.0.0]
#>
param([string]$Version = '1.0.0')
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup 6 is not installed. Run: winget install JRSoftware.InnoSetup' }

$stage = Join-Path $Root 'dist\stage'
Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $stage | Out-Null

# tracked + new (not ignored) files, limited to what a colleague's PC needs
$wanted = @('studio/', 'video-projects/remotion-studio/', 'scripts/install.ps1', 'requirements-tts.txt', 'Install.bat', 'Start Studio.bat', 'README.md', 'CLAUDE.md', 'background_music.mp3', 'THIRD_PARTY.md')
$files = git ls-files -co --exclude-standard | Where-Object { $f = $_; $wanted | Where-Object { $f -eq $_ -or $f.StartsWith($_) } }
$n = 0
foreach ($f in $files) {
  if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { continue }
  $dst = Join-Path $stage $f
  New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null
  Copy-Item -LiteralPath $f -Destination $dst
  $n++
}
# the default music is not stored in git (kept out of the public repo) but ships with the installer when it exists here
if ((Test-Path 'background_music.mp3') -and -not (Test-Path (Join-Path $stage 'background_music.mp3'))) { Copy-Item 'background_music.mp3' $stage; $n++ }
New-Item -ItemType Directory -Force (Join-Path $stage 'jobs') | Out-Null
Set-Content (Join-Path $stage 'jobs\.keep') ''
Write-Host "Packed $n files ($([math]::Round((Get-ChildItem $stage -Recurse -File | Measure-Object Length -Sum).Sum / 1MB, 1)) MB)"

& $iscc "/DAppVersion=$Version" "/DStageDir=$stage" (Join-Path $Root 'installer\video-studio.iss')
if ($LASTEXITCODE) { throw 'Inno Setup failed.' }
Get-ChildItem (Join-Path $Root 'dist') -Filter '*.exe' | ForEach-Object { Write-Host "`nBuilt: $($_.FullName)  ($([math]::Round($_.Length / 1MB, 1)) MB)" -ForegroundColor Green }
