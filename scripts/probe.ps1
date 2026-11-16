# Usage: .\scripts\probe.ps1 <media-file>   -> one-line-per-stream summary + duration/size
param([Parameter(Mandatory)][string]$Media)
. "$PSScriptRoot\env.ps1"
ffprobe -v error -show_entries format=duration,size,bit_rate:stream=index,codec_type,codec_name,width,height,r_frame_rate,sample_rate,channels -of default=nw=0 $Media
