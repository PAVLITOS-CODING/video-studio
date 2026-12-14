<#
  Optional: the music generator (ACE-Step 1.5, MIT licence) for "music": {"style": ..., "bpm": ...} in video.json.
  Run once:  powershell -ExecutionPolicy Bypass -File scripts\install-ace-step.ps1
  Needs Git, Python 3.12 and the internet once; about 8 GB on disk (6 GB models + 1.7 GB Python packages).
  Everything goes into tools\ace-step\ (ignored by git). Safe to run again: finished parts are skipped.
  Pinned to the versions tested on 2026-12-09: code commit below, model revision below, requirements-ace-step.txt.
  CPU only (works without a graphics card, about 8 s of computer time per second of music).
#>
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Dir  = Join-Path $Root 'tools\ace-step'
$Src  = Join-Path $Dir 'src'
$Venv = Join-Path $Dir 'venv'
$Py   = Join-Path $Venv 'Scripts\python.exe'
$Commit   = 'ca1e85fe9430179831e6bc6be790c332190a3866'   # github.com/ACE-Music/ACE-Step-1.5
$ModelRev = '19671f406d603126926c1b7e2adc169acbcade22'   # huggingface.co/ACE-Music/Ace-Step1.5
function Say($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Fail($m) { Write-Host "`nINSTALL STOPPED: $m" -ForegroundColor Red; exit 1 }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail 'Git was not found. Install it (winget install Git.Git) and run this again.' }
if (-not (Get-Command py -ErrorAction SilentlyContinue)) { Fail 'The Python launcher (py) was not found. Run Install.bat first.' }
New-Item -ItemType Directory -Force $Dir | Out-Null

Say 'Step 1 of 3: ACE-Step code (pinned commit)'
if (-not (Test-Path (Join-Path $Src 'acestep'))) {
  git clone --quiet https://github.com/ACE-Music/ACE-Step-1.5.git $Src
  if ($LASTEXITCODE -ne 0) { Fail 'Could not download the ACE-Step code.' }
}
git -C $Src -c advice.detachedHead=false checkout --quiet $Commit
if ($LASTEXITCODE -ne 0) { Fail "Could not switch the ACE-Step code to commit $Commit." }
# The repo ships its own Claude skills; remove them so they never load in this project.
Remove-Item -Recurse -Force (Join-Path $Src '.claude') -ErrorAction SilentlyContinue

Say 'Step 2 of 3: Python packages (CPU build of PyTorch)'
if (-not (Test-Path $Py)) {
  py -3.12 -m venv $Venv
  if ($LASTEXITCODE -ne 0) { Fail 'Could not create the Python environment (is Python 3.12 installed?).' }
}
& $Py -m pip install --quiet --disable-pip-version-check -r (Join-Path $Root 'requirements-ace-step.txt') --extra-index-url https://download.pytorch.org/whl/cpu
if ($LASTEXITCODE -ne 0) { Fail 'Installing the Python packages failed.' }

Say 'Step 3 of 3: models (about 6 GB, pinned revision)'
$env:HF_HUB_DISABLE_TELEMETRY = '1'
$dl = @"
import sys
from huggingface_hub import snapshot_download
snapshot_download(repo_id='ACE-Music/Ace-Step1.5', revision=sys.argv[2], local_dir=sys.argv[1],
    allow_patterns=['acestep-v15-turbo/*', 'vae/*', 'Qwen3-Embedding-0.6B/*', 'config.json', 'README.md'])
"@
& $Py -I -c $dl (Join-Path $Src 'checkpoints') $ModelRev
if ($LASTEXITCODE -ne 0) { Fail 'Downloading the models failed. Run this again to resume.' }

Write-Host "`nDone. The music generator is ready; use `"music`": {`"style`": `"...`", `"bpm`": 120} in video.json." -ForegroundColor Green
