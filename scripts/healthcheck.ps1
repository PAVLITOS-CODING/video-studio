# Re-runs the quick functional checks for every tool. Output goes to tests\output\healthcheck\.
. "$PSScriptRoot\env.ps1"
$out = "$StudioRoot\tests\output\healthcheck"; New-Item -ItemType Directory -Force $out | Out-Null
$results = [ordered]@{}
function Check($name, [scriptblock]$body) { try { & $body | Out-Null; $results[$name] = if ($LASTEXITCODE -eq 0 -or $null -eq $LASTEXITCODE) { 'PASS' } else { "FAIL (exit $LASTEXITCODE)" } } catch { $results[$name] = "FAIL ($($_.Exception.Message))" } }

Check 'node'        { node -v }
Check 'ffmpeg'      { ffmpeg -hide_banner -loglevel error -y -f lavfi -i testsrc2=size=640x360:rate=30:duration=1 -c:v libx264 -pix_fmt yuv420p "$out\ffmpeg.mp4" }
Check 'ffprobe'     { ffprobe -v error -show_entries format=duration -of csv=p=0 "$out\ffmpeg.mp4" }
Check 'yt-dlp'      { & $YtDlp --version }
# Portable: passes on CPU-only machines too; the device actually used is reported below.
Check 'whisper'     { & $WhisperPy -c "import whisper,torch" }
$device = (& $WhisperPy -c "import torch;print('cuda: ' + torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'cpu')" 2>$null)
Check 'remotion'    { Push-Location "$StudioRoot\video-projects\remotion-studio"; npx remotion render SmokeTest "$out\remotion.mp4" --frames=0-29 --log=error; Pop-Location }
Check 'hyperframes' { Push-Location "$StudioRoot\tests\hf-test"; npx --yes hyperframes render -o "$out\hyperframes.mp4" -q draft --quiet; Pop-Location }
$results.GetEnumerator() | ForEach-Object { '{0,-12} {1}' -f $_.Key, $_.Value }
"whisper device: $device"
if ($results.Values -match 'FAIL') { exit 1 }
