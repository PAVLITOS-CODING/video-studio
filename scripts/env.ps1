# Dot-source this in any PowerShell session: . .\scripts\env.ps1
# Refreshes PATH (winget installs ffmpeg/ffprobe) and defines shortcuts to the local tools.
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
$global:StudioRoot = Split-Path -Parent $PSScriptRoot
$global:WhisperPy  = Join-Path $StudioRoot 'tools\whisper-venv\Scripts\python.exe'
$global:YtDlp      = Join-Path $StudioRoot 'tools\whisper-venv\Scripts\yt-dlp.exe'

function Invoke-Transcribe { param([Parameter(Mandatory)][string]$Media, [string]$Model, [string]$Language='en', [string]$Out)
  if (-not $Model) {   # default comes from the per-machine profile written by setup-laptop.ps1
    $prof = Join-Path $StudioRoot 'tools\hardware-profile.json'
    $Model = if (Test-Path $prof) { (Get-Content $prof -Raw | ConvertFrom-Json).whisperModel } else { 'small' }
  }
  $argv = @("$StudioRoot\scripts\transcribe.py", $Media, '--model', $Model, '--language', $Language)
  if ($Out) { $argv += @('--out', $Out) }
  & $WhisperPy @argv
}
Set-Alias transcribe Invoke-Transcribe
Set-Alias yt-dlp $YtDlp -Scope Global -ErrorAction SilentlyContinue
