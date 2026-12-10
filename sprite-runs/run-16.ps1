<#
  One-shot builder for the 16-frame attack row (8 keyframes + 8 generative in-betweens).

  Usage:
    pwsh -File run-16.ps1                     # full run (9 image generations, ~20 min)
    pwsh -File run-16.ps1 -SkipPrimary        # only the tweens (primary strip already extracted)
    pwsh -File run-16.ps1 -RunDir <dir>       # another run dir

  Stops at the first failing stage and prints the report path instead of guessing.
#>
[CmdletBinding()]
param(
  [string]$RunDir = 'D:\game\sprite-runs\hero-q16',
  [string]$State  = 'attack',
  [switch]$SkipPrimary,
  [string]$Provider = 'codex'
)

$ErrorActionPreference = 'Stop'
$env:SPRITE_GEN_ROOT = 'C:\Users\10394\.codex\skills\sprite-gen-agent'
$exe    = "$env:SPRITE_GEN_ROOT\.venv\Scripts\sprite-gen.exe"
$py     = "$env:SPRITE_GEN_ROOT\.venv\Scripts\python.exe"
$tween  = "$env:SPRITE_GEN_ROOT\scripts\interpolate_frames.py"
$tools  = 'D:\game\sprite-runs'

function Step($name, [scriptblock]$body) {
  Write-Host "`n=== $name ===" -ForegroundColor Cyan
  & $body
  if ($LASTEXITCODE -ne 0) {
    throw "$name failed (exit $LASTEXITCODE) — check $RunDir\reports and extract-failure.json"
  }
}

if (-not $SkipPrimary) {
  Step 'gen-set (8 keyframes)' { & $exe gen-set --run-dir $RunDir --provider $Provider --force }
  Step 'extract (keyframes)'   { & $exe extract  --run-dir $RunDir }
  Step 'inspect (keyframes)'   { & $exe inspect  --run-dir $RunDir }
}

# 8 gaps: one tween per gap, two in the strike gap (4->5).
$gaps = @(
  @(0, 1, '0.5'), @(1, 2, '0.5'), @(2, 3, '0.5'), @(3, 4, '0.5'),
  @(4, 5, '0.33'), @(4, 5, '0.66'),
  @(5, 6, '0.5'), @(6, 7, '0.5')
)

$n = 0
foreach ($g in $gaps) {
  $n++
  $a, $b, $t = $g
  $label = "tween_${a}_${b}_t$t"
  Write-Host "`n=== tween $n/8  $a -> $b (t=$t) ===" -ForegroundColor Cyan
  & $py $tween --run-dir $RunDir --state $State --between $a $b --t $t --label $label --provider $Provider
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "tween $label failed (exit $LASTEXITCODE) — retrying once"
    & $py $tween --run-dir $RunDir --state $State --between $a $b --t $t --label $label --provider $Provider
    if ($LASTEXITCODE -ne 0) { throw "tween $label failed twice — stop and inspect reports" }
  }
}

Step 'extract (keyframes + takes)' { & $exe extract --run-dir $RunDir }
Step 'order (curation.json)'       { & $py "$tools\apply-order.py" $RunDir --state $State }
Step 'compose-atlas'               { & $exe compose-atlas --run-dir $RunDir }
Step 'preview (gif/contact)'       { & $exe preview --run-dir $RunDir }
Step 'compose-gif'                 { & $exe compose-gif --run-dir $RunDir --out-dir "$RunDir\previews" }
Step 'inspect (final)'             { & $exe inspect --run-dir $RunDir }
Step 'preview page'                { & $py "$tools\sprite-preview.py" $RunDir }

$m = Get-Content "$RunDir\manifest.json" -Raw | ConvertFrom-Json
$frames = $m.animation.rows.$State.frames
Write-Host "`nDONE: $State row = $frames frames (curation_applied=$($m.curation_applied))" -ForegroundColor Green
Write-Host "preview: $RunDir\preview\index.html"
