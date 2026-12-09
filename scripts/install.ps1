<#
  Video Studio - one-time install for a Windows PC.  Double-click Install.bat (it runs this file).
  Safe to run again: anything already installed is skipped.
  Installs: Node.js, Python 3.12, FFmpeg, Claude Code (all via winget; Git only when this folder is a git clone), the video engine,
  the voice engine and model (~340 MB), the image models (~180 MB) and the xFlow timeline editor (~100 MB). No GPU is needed.
#>
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
function Say($m)  { Write-Host "`n== $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "   OK   $m" -ForegroundColor Green }
function Skip($m) { Write-Host "   skip $m (already there)" -ForegroundColor DarkGray }
function Warn($m) { Write-Host "   !!   $m" -ForegroundColor Yellow }
function RefreshPath { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }
function Has($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function Fail($m) { Write-Host "`nINSTALL STOPPED: $m" -ForegroundColor Red; exit 1 }

if ($env:OS -ne 'Windows_NT') { Fail 'This installer is for Windows.' }
if ($Root.Length -gt 80) { Warn "This folder path is long ($($Root.Length) characters). Windows can fail on long paths; a short folder such as C:\Studio is safer." }
RefreshPath

Say 'Step 1 of 8: checking Windows package manager'
if (-not (Has 'winget')) { Fail 'winget was not found. Update "App Installer" from the Microsoft Store, then run Install.bat again.' }
Ok 'winget found'

function WingetInstall($id, $name, $probe) {
  if (& $probe) { Skip $name; return }
  Write-Host "   installing $name (this can take a few minutes)..."
  winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-Null
  RefreshPath
  if (& $probe) { Ok $name } else { Warn "$name did not install automatically. Install it by hand, then run this again." }
}

Say 'Step 2 of 8: installing tools'
if (Test-Path (Join-Path $Root '.git')) { WingetInstall 'Git.Git' 'Git' { Has 'git' } }
WingetInstall 'OpenJS.NodeJS.LTS' 'Node.js' { Has 'node' }
WingetInstall 'Gyan.FFmpeg' 'FFmpeg' { Has 'ffmpeg' }
WingetInstall 'Anthropic.ClaudeCode' 'Claude Code' { Has 'claude' }
function FindPython {
  if (Has 'py') { $p = (& py -3.12 -c "import sys;print(sys.executable)" 2>$null); if ($LASTEXITCODE -eq 0 -and $p) { return $p.Trim() } }
  $c = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'
  if (Test-Path $c) { return $c }
  return $null
}
if (-not (FindPython)) {
  Write-Host '   installing Python 3.12...'
  winget install --id Python.Python.3.12 -e --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-Null
  RefreshPath
}
$py = FindPython
if (-not $py) { Fail 'Python 3.12 is missing. Install it from python.org, then run Install.bat again.' } else { Ok "Python 3.12 ($py)" }
if (-not (Has 'node') -or -not (Has 'ffmpeg')) { Fail 'Node.js or FFmpeg is still missing. Close this window, open Install.bat again (Windows needs a fresh start to see new programs).' }

Say 'Step 3 of 8: video engine'
$rem = Join-Path $Root 'video-projects\remotion-studio'
if (Test-Path "$rem\node_modules\remotion") { Skip 'Remotion packages' }
else { Push-Location $rem; npm ci --no-audit --no-fund; $code = $LASTEXITCODE; Pop-Location; if ($code) { Fail 'npm ci failed. Check your internet connection and run Install.bat again.' }; Ok 'Remotion packages' }
Push-Location $rem; npx --yes remotion browser ensure 2>&1 | Select-Object -Last 1; Pop-Location
# motion design: Playwright + its pinned headless Chromium in tools\motion (Remotion's browser is the fallback)
& node "$Root\studio\cli.mjs" motion-setup 2>&1 | Select-Object -Last 1
if ($LASTEXITCODE) { Write-Host '  Motion-design browser not installed (Remotion''s browser is used instead).' -ForegroundColor Yellow } else { Ok 'motion-design browser' }
$gen = Join-Path $Root 'studio'
if (Test-Path "$gen\node_modules\@fal-ai\client") { Skip 'AI studio packages' }
else { Push-Location $gen; npm ci --no-audit --no-fund; $code = $LASTEXITCODE; Pop-Location; if ($code) { Fail 'npm ci (AI studio) failed. Check your internet connection and run Install.bat again.' }; Ok 'AI studio packages' }

Say 'Step 4 of 8: voice engine'
$venv = Join-Path $Root 'tools\tts-venv'
$venvPy = Join-Path $venv 'Scripts\python.exe'
if (-not (Test-Path $venvPy)) { & $py -m venv $venv; if ($LASTEXITCODE) { Fail 'Could not create the Python environment.' } }
& $venvPy -c "import kokoro_onnx, soundfile, numpy, cv2" 2>$null
if ($LASTEXITCODE -ne 0) {
  & $venvPy -m pip install --quiet --disable-pip-version-check -r "$Root\requirements-tts.txt"
  if ($LASTEXITCODE) { Fail 'Voice packages failed to install. Check your internet connection and run Install.bat again.' }
  Ok 'voice packages'
} else { Skip 'voice packages' }

Say 'Step 5 of 8: voice model (about 340 MB, one time)'
$mdir = Join-Path $Root 'tools\models\kokoro'
New-Item -ItemType Directory -Force $mdir | Out-Null
$base = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0'
$legacy = Join-Path $env:USERPROFILE '.cache\hyperframes\tts'
foreach ($f in @(@{n='kokoro-v1.0.onnx'; min=300MB; alt="$legacy\models\kokoro-v1.0.onnx"}, @{n='voices-v1.0.bin'; min=20MB; alt="$legacy\voices\voices-v1.0.bin"})) {
  $dst = Join-Path $mdir $f.n
  if ((Test-Path $dst) -and (Get-Item $dst).Length -gt $f.min) { Skip $f.n; continue }
  if ((Test-Path $f.alt) -and (Get-Item $f.alt).Length -gt $f.min) { Copy-Item $f.alt $dst; Ok "$($f.n) (copied from an earlier install)"; continue }
  Write-Host "   downloading $($f.n)..."
  curl.exe -L --fail --retry 3 -C - -o $dst "$base/$($f.n)"
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $dst) -or (Get-Item $dst).Length -lt $f.min) { Fail "Download of $($f.n) failed. Check your internet connection and run Install.bat again." }
  Ok $f.n
}

Say 'Step 6 of 8: image models (about 180 MB, one time)'
& $venvPy -I (Join-Path $Root 'studio\py\vision_models.py')
if ($LASTEXITCODE -ne 0) { Warn 'Image models could not be downloaded now. They are fetched again the first time they are needed.' } else { Ok 'image models' }

Say 'Step 7 of 8: xFlow timeline editor (about 100 MB, one time)'
$ed = Get-Content (Join-Path $Root 'studio\editor-release.json') -Raw | ConvertFrom-Json
$edExe = Join-Path $env:LOCALAPPDATA 'Programs\Concat\concat.exe'
if (Test-Path $edExe) { Skip 'xFlow editor' }
else {
  $dl = Join-Path $env:TEMP $ed.file
  curl.exe -L --fail --retry 3 -o $dl $ed.url
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $dl)) { Warn 'The editor could not be downloaded. Run Install.bat again later; videos can still be made without it.' }
  elseif ((Get-FileHash $dl -Algorithm SHA256).Hash.ToLower() -ne $ed.sha256) { Remove-Item $dl -Force; Warn 'The editor download did not match its checksum and was not installed.' }
  else {
    Start-Process $dl -ArgumentList '/VERYSILENT','/NORESTART','/SUPPRESSMSGBOXES','/CURRENTUSER' -Wait
    Remove-Item $dl -Force
    if (Test-Path $edExe) { Ok 'xFlow editor' } else { Warn 'The editor did not install. Run Install.bat again later.' }
  }
}

Say 'Step 8 of 8: finishing'
New-Item -ItemType Directory -Force (Join-Path $Root 'jobs') | Out-Null
try {
  $lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Video Studio.lnk'
  $sh = New-Object -ComObject WScript.Shell
  $s = $sh.CreateShortcut($lnk)
  $s.TargetPath = Join-Path $Root 'Start Studio.bat'
  $s.WorkingDirectory = $Root
  $s.Description = 'Make videos with Video Studio'
  $ico = Join-Path $Root 'studio\ui\public\xflow.ico'
  if (Test-Path $ico) { $s.IconLocation = $ico }
  $s.Save()
  Ok 'Desktop shortcut "Video Studio"'
} catch { Warn 'Could not create the Desktop shortcut. Open Start Studio.bat instead.' }
Write-Host ''
node (Join-Path $Root 'studio\cli.mjs') doctor

Write-Host "`nLast step: sign in to Claude (it writes your video scripts using YOUR Claude account)." -ForegroundColor Cyan
Write-Host "A Claude window opens. Choose your login method, finish signing in in the browser, then type /exit and press Enter."
$a = Read-Host 'Press Enter to open Claude (or type S and Enter if you already signed in on this PC)'
if ($a -notmatch '^[sS]') { claude }
Write-Host "`nAll done. Open 'Video Studio' on your Desktop (or Start Studio.bat) to begin." -ForegroundColor Green
