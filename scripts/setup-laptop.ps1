<#
  AdsInTxt Local AI Video Studio - environment setup / restore (Windows 10/11)

  Run from anywhere:   powershell -ExecutionPolicy Bypass -File .\scripts\setup-laptop.ps1
  Options:
    -DetectOnly        Only detect hardware/tools and print what would be done. Changes nothing.
    -SkipWhisperModel  Do not pre-download the Whisper model.
    -SkipVerify        Do not run scripts\healthcheck.ps1 at the end.
  Idempotent: anything already installed/working is reused. Safe to re-run.
  Not Windows? See MIGRATION_HANDOFF.md ("Platform differences") - this script exits on non-Windows.
#>
param([switch]$DetectOnly, [switch]$SkipWhisperModel, [switch]$SkipVerify)

# 'Continue' on purpose: Windows PowerShell 5.1 turns native-command stderr (e.g. the expected
# "No module named whisper" probe on a fresh venv) into terminating errors under 'Stop'.
# Every critical step checks $LASTEXITCODE and throws explicitly.
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
function Say($m)  { Write-Host "[setup] $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "  OK   $m" -ForegroundColor Green }
function Skip($m) { Write-Host "  SKIP $m (already done)" -ForegroundColor DarkGray }
function Warn($m) { Write-Host "  WARN $m" -ForegroundColor Yellow }
function RefreshPath { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

if ($env:OS -ne 'Windows_NT') { Write-Host 'This script is for Windows. Read MIGRATION_HANDOFF.md > Platform differences.'; exit 2 }
RefreshPath

# ---------- 1. Detect hardware ----------
Say 'Detecting hardware'
$os   = Get-CimInstance Win32_OperatingSystem
$cpu  = Get-CimInstance Win32_Processor | Select-Object -First 1
$ramGB = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
$freeGB = [math]::Round((Get-PSDrive -Name ($Root.Substring(0,1))).Free / 1GB, 1)
$gpus = @(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name)
$nvidia = $null; $vramMB = 0
if (Has 'nvidia-smi') {
  $line = (& nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits 2>$null | Select-Object -First 1)
  if ($line) { $p = $line -split ','; $nvidia = $p[0].Trim(); $vramMB = [int]$p[1].Trim() }
}
Write-Host "  OS    : $($os.Caption) $($os.Version) ($($os.OSArchitecture))"
Write-Host "  CPU   : $($cpu.Name) - $($cpu.NumberOfCores) cores / $($cpu.NumberOfLogicalProcessors) threads"
Write-Host "  RAM   : $ramGB GB     Free disk on project drive: $freeGB GB"
Write-Host "  GPU(s): $($gpus -join '; ')"
Write-Host ("  NVIDIA: " + $(if ($nvidia) { "$nvidia, $vramMB MB VRAM" } else { 'none detected (Whisper will use CPU; renders use software encoding)' }))
if ($Root.Length -gt 100) { Warn "Project path is $($Root.Length) characters long. Windows cannot launch programs from paths over 260 characters (Remotion's Chrome would fail to start). Move the project to a short path such as C:\Projects\ and re-run." }
if ($freeGB -lt 15) { Warn "Less than 15 GB free - installs (PyTorch ~2.5 GB, node_modules ~0.7 GB) may fail." }

# ---------- 2. Choose settings for THIS machine ----------
if     ($nvidia -and $vramMB -ge 10000) { $whisperModel = 'medium'; $whisperDevice = 'cuda' }
elseif ($nvidia -and $vramMB -ge 3500)  { $whisperModel = 'small';  $whisperDevice = 'cuda' }
elseif ($ramGB -ge 16)                  { $whisperModel = 'small';  $whisperDevice = 'cpu'  }
else                                    { $whisperModel = 'base';   $whisperDevice = 'cpu'  }
$threads = [int]$cpu.NumberOfLogicalProcessors
$renderConcurrency = [math]::Max(1, [math]::Min([math]::Floor($threads / 2), [math]::Floor($ramGB / 4)))
Write-Host "  => Whisper model '$whisperModel' on $whisperDevice; suggested render concurrency $renderConcurrency"

# ---------- 3. Check dependencies ----------
Say 'Checking dependencies'
function NodeOk {
  if (-not (Has 'node')) { return $false }
  $v = [version]((node -v).TrimStart('v'))
  if ($v.Major -ge 24) { return $true }
  if ($v.Major -eq 22) { return ($v.Minor -ge 13) }
  if ($v.Major -eq 20) { return ($v.Minor -ge 19) }
  return $false
}
function FindPython {
  foreach ($ver in '3.12','3.11','3.10','3.13') {
    try { $out = & py "-$ver" -c "import sys;print(sys.executable)" 2>$null; if ($LASTEXITCODE -eq 0 -and $out) { return @{Version=$ver; Exe=$out.Trim()} } } catch {}
  }
  return $null
}
$py = FindPython
$needs = @()
if (-not (NodeOk))            { $needs += @{Name='Node.js LTS'; Id='OpenJS.NodeJS.LTS'} }
if (-not $py)                 { $needs += @{Name='Python 3.12'; Id='Python.Python.3.12'} }
if (-not (Has 'ffmpeg') -or -not (Has 'ffprobe')) { $needs += @{Name='FFmpeg'; Id='Gyan.FFmpeg'} }
if (-not (Has 'git'))         { $needs += @{Name='Git (optional but recommended)'; Id='Git.Git'} }
Write-Host ("  Node   : " + $(if (Has 'node') { node -v } else { 'missing' }) + $(if (-not (NodeOk)) { '  (needs >= 22.13 / 24)' }))
Write-Host ("  Python : " + $(if ($py) { "$($py.Version) at $($py.Exe)" } else { 'missing (need 3.10-3.13)' }))
Write-Host ("  FFmpeg : " + $(if (Has 'ffmpeg') { (ffmpeg -version | Select-Object -First 1) } else { 'missing' }))
Write-Host ("  Git    : " + $(if (Has 'git') { git --version } else { 'missing' }))
Write-Host ("  Chrome : " + $(if (Test-Path "$env:ProgramFiles\Google\Chrome\Application\chrome.exe") { 'installed' } else { 'not found (HyperFrames/Remotion will download their own headless browser)' }))
if ($needs.Count) { Write-Host ("  To install via winget: " + (($needs | ForEach-Object { $_.Name }) -join ', ')) } else { Write-Host '  All system dependencies present.' }

if ($DetectOnly) { Say 'DetectOnly: nothing changed.'; exit 0 }

# ---------- 4. Install missing system tools (official sources via winget) ----------
if ($needs.Count) {
  if (-not (Has 'winget')) { throw 'winget not found. Install "App Installer" from the Microsoft Store, or install the tools above manually, then re-run.' }
  foreach ($n in $needs) {
    Say "Installing $($n.Name) ($($n.Id))"
    winget install --id $n.Id -e --accept-source-agreements --accept-package-agreements --silent
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne -1978335189) { Warn "winget exit code $LASTEXITCODE for $($n.Id)" }
  }
  RefreshPath
  $py = FindPython
  if (-not (NodeOk) -or -not $py -or -not (Has 'ffmpeg')) { throw 'A required tool is still missing after install. Open a NEW terminal (PATH refresh) and re-run this script.' }
}

# ---------- 5. Project files sanity ----------
Say 'Checking project files'
foreach ($f in 'CLAUDE.md','docs\archive\MIGRATION_HANDOFF.md','video-projects\remotion-studio\package-lock.json','video-projects\hyperframes-studio\index.html','scripts\transcribe.py','requirements-whisper.txt') {
  if (-not (Test-Path $f)) { throw "Missing $f - the migration package was not fully extracted." }
}
Ok 'project files present'
foreach ($d in 'raw_footage','references','exports','temp-render','product-demos','brand-assets','animations','docs','tools','tests\output') { New-Item -ItemType Directory -Force $d | Out-Null }
& (Join-Path $PSScriptRoot 'link-projects.ps1')

# ---------- 6. Remotion dependencies ----------
Say 'Remotion project dependencies'
$rem = Join-Path $Root 'video-projects\remotion-studio'
if (Test-Path "$rem\node_modules\.package-lock.json") { Skip 'node_modules' }
else { Push-Location $rem; npm ci; if ($LASTEXITCODE) { throw 'npm ci failed' }; Pop-Location; Ok 'npm ci' }
Push-Location $rem; try { npx --yes remotion browser ensure 2>&1 | Select-Object -Last 2 } catch { Warn 'remotion browser ensure failed (it will retry on first render)' }; Pop-Location

# ---------- 7. Python venv: Whisper + yt-dlp ----------
Say 'Python environment (tools\whisper-venv)'
$venvPy = Join-Path $Root 'tools\whisper-venv\Scripts\python.exe'
if (-not (Test-Path $venvPy)) { & $py.Exe -m venv "$Root\tools\whisper-venv"; if ($LASTEXITCODE) { throw 'venv creation failed' }; Ok "venv created with Python $($py.Version)" } else { Skip 'venv exists' }
& $venvPy -c "import whisper, torch" 2>$null
if ($LASTEXITCODE -ne 0) {
  & $venvPy -m pip install --upgrade pip | Out-Null
  # Blackwell GPUs (RTX 50xx, compute capability >= 12.0) need a CUDA 12.8+ build; older GPUs keep cu126.
  $cc = 0.0
  if ($nvidia) { try { $cc = [double]((& nvidia-smi --query-gpu=compute_cap --format=csv,noheader 2>$null | Select-Object -First 1).Trim()) } catch {} }
  $cuTag = if ($cc -ge 12.0) { 'cu128' } else { 'cu126' }
  if ($nvidia) { Say "Installing PyTorch (CUDA build $cuTag)"; & $venvPy -m pip install torch --index-url "https://download.pytorch.org/whl/$cuTag" }
  else         { Say 'Installing PyTorch (CPU build)';          & $venvPy -m pip install torch }
  if ($LASTEXITCODE) { throw 'torch install failed' }
  & $venvPy -m pip install -r "$Root\requirements-whisper.txt"
  if ($LASTEXITCODE) { throw 'pip requirements failed' }
  Ok 'whisper + yt-dlp installed'
} else { Skip 'whisper/torch already importable' }
$cuda = "$(& $venvPy -c "import torch;print(torch.cuda.is_available())" 2>$null)".Trim()
if ($cuda -ne 'True') { Start-Sleep -Seconds 3; $cuda = "$(& $venvPy -c "import torch;print(torch.cuda.is_available())" 2>$null)".Trim() }
if ($whisperDevice -eq 'cuda' -and $cuda -ne 'True') { Warn 'NVIDIA GPU found but PyTorch cannot use CUDA (driver too old?). Falling back to CPU.'; $whisperDevice = 'cpu'; if ($ramGB -lt 16) { $whisperModel = 'base' } else { $whisperModel = 'small' } }
Write-Host "  PyTorch CUDA available: $cuda"

# ---------- 8. Hardware profile (read by env.ps1 / transcribe) ----------
$profile = [ordered]@{ generatedAt=(Get-Date).ToString('s'); os="$($os.Caption) $($os.Version)"; cpu=$cpu.Name.Trim(); threads=$threads; ramGB=$ramGB; gpu=$(if ($nvidia) {$nvidia} else {$gpus -join '; '}); nvidiaVramMB=$vramMB; whisperModel=$whisperModel; whisperDevice=$whisperDevice; renderConcurrency=$renderConcurrency; nvenc=$false }
$profile | ConvertTo-Json | Set-Content -Encoding UTF8 "$Root\tools\hardware-profile.json"
Ok "wrote tools\hardware-profile.json (whisper=$whisperModel/$whisperDevice)"

# ---------- 9. Whisper model ----------
if (-not $SkipWhisperModel) {
  Say "Whisper model '$whisperModel'"
  & $venvPy -c "import whisper;whisper.load_model('$whisperModel', device='cpu')" 2>&1 | Select-Object -Last 2
  if ($LASTEXITCODE) { Warn 'Model pre-download failed; it will download on first transcription.' } else { Ok 'model cached' }
}

# ---------- 10. HyperFrames + NVENC probe + skills ----------
Say 'HyperFrames'
Push-Location "$Root\video-projects\hyperframes-studio"
try { npx --yes hyperframes@0.9.5 telemetry disable 2>&1 | Select-Object -Last 1 } catch { Warn 'could not disable HyperFrames telemetry - run: npx hyperframes telemetry disable' }
try { npx --yes hyperframes@0.9.5 browser ensure 2>&1 | Select-Object -Last 2 } catch { Warn 'hyperframes browser ensure failed' }
Pop-Location
$nvenc = $false
if ($nvidia) { ffmpeg -hide_banner -loglevel error -f lavfi -i color=c=black:s=256x144:d=0.2 -c:v h264_nvenc -f null - 2>$null; $nvenc = ($LASTEXITCODE -eq 0) }
$profile.nvenc = $nvenc; $profile | ConvertTo-Json | Set-Content -Encoding UTF8 "$Root\tools\hardware-profile.json"
Write-Host "  NVENC hardware encoding usable: $nvenc"
if (-not (Test-Path "$Root\.claude\skills\hyperframes\SKILL.md") -or -not (Test-Path "$Root\.claude\skills\remotion-best-practices\SKILL.md")) {
  Say 'Skills missing - restoring from skills-lock.json'; npx --yes skills experimental_install
} else { Skip 'Claude skills present in .claude\skills' }

# ---------- 11. Verify ----------
if (-not $SkipVerify) {
  Say 'Running healthcheck (renders tiny Remotion + HyperFrames clips)'
  & "$Root\scripts\healthcheck.ps1"
  if ($LASTEXITCODE -ne 0) { Warn 'Healthcheck reported FAIL lines above. Fix those before starting production (see MIGRATION_HANDOFF.md).'; exit 1 }
}
Say 'Done. Next: open the project folder in Claude Code and paste LAPTOP_START_PROMPT.md.'
