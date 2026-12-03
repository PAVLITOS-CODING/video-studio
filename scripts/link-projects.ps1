<#
  Recreates the directory junctions that git cannot store.
  Run automatically by setup-laptop.ps1; safe to re-run.

  plantaki-seller-onboarding\remotion-src  ->  video-projects\remotion-studio\src\plantaki
#>
$Root = Split-Path -Parent $PSScriptRoot
$links = @(
  @{ Link = 'plantaki-seller-onboarding\remotion-src'; Target = 'video-projects\remotion-studio\src\plantaki' }
)
foreach ($l in $links) {
  $link = Join-Path $Root $l.Link
  $target = Join-Path $Root $l.Target
  if (-not (Test-Path (Split-Path $link))) { continue }  # the old Plantaki project is not part of every install
  if (-not (Test-Path $target)) { Write-Host "  WARN link target missing: $($l.Target)" -ForegroundColor Yellow; continue }
  if (Test-Path $link) { Write-Host "  SKIP $($l.Link) (already exists)" -ForegroundColor DarkGray; continue }
  New-Item -ItemType Junction -Path $link -Target $target | Out-Null
  Write-Host "  OK   $($l.Link) -> $($l.Target)" -ForegroundColor Green
}
