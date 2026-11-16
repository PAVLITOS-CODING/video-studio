# Download a reference video with yt-dlp into references\.
# Only for videos you own or are authorized to download. -Confirm is required so nothing is fetched by accident.
# Usage: .\scripts\download-reference.ps1 -Url <url> -Confirm [-Name <basename>]
param([Parameter(Mandatory)][string]$Url, [string]$Name = '%(title)s', [switch]$Confirm)
. "$PSScriptRoot\env.ps1"
if (-not $Confirm) { Write-Error 'Refusing to download: pass -Confirm to state you own or are authorized to download this video.'; exit 1 }
& $YtDlp --no-playlist -f 'bv*[height<=1080]+ba/b[height<=1080]' --merge-output-format mp4 -o "$StudioRoot\references\$Name.%(ext)s" $Url
