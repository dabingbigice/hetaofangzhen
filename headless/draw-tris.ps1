param([string]$Dir, [string]$Tag = "before")
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$tris = Get-Content -Raw (Join-Path $Dir "tris.json") | ConvertFrom-Json

function New-Bmp($w, $h) { New-Object System.Drawing.Bitmap $w, $h }
function G($bmp) { [System.Drawing.Graphics]::FromImage($bmp) }

# ---------- Top view (plan): x -> right, z -> down ----------
$scale = 2500.0; $x0 = 0.40; $z0 = -0.14
$bmp = New-Bmp 560 820; $g = G $bmp; $g.Clear([System.Drawing.Color]::White); $g.SmoothingMode = "AntiAlias"
$brushTop = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 205, 210, 215))
$brushTongue = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 255, 220, 150))
$brushWall = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 70, 80, 95))
foreach ($t in $tris) {
  $y = ($t[0][1] + $t[1][1] + $t[2][1]) / 3
  $pts = @(); $visible = $false
  for ($k = 0; $k -lt 3; $k++) {
    $px = ($t[$k][0] - $x0) * $scale; $pz = ($t[$k][2] - $z0) * $scale
    if ($px -ge 0 -and $px -lt $bmp.Width -and $pz -ge 0 -and $pz -lt $bmp.Height) { $visible = $true }
    $pts += New-Object System.Drawing.PointF ([float]$px), ([float]$pz)
  }
  if (-not $visible) { continue }
  if ($y -gt 0.11) { $b = $brushWall } elseif ($y -gt 0.033) { $b = $brushTongue } elseif ($y -gt 0.029) { $b = $brushTop } else { continue }
  $g.FillPolygon($b, [System.Drawing.PointF[]]$pts)
}
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(160, 0, 0, 0)), 0.6
$font = New-Object System.Drawing.Font "Arial", 9
foreach ($i in 0..22) { $x = 0.40 + $i * 0.01; $px = ($x - $x0) * $scale; $g.DrawLine($pen, [float]$px, 0, [float]$px, [float]$bmp.Height); $g.DrawString(("{0:F2}" -f $x), $font, [System.Drawing.Brushes]::Black, [float]$px, 2) }
foreach ($j in 0..32) { $z = -0.14 + $j * 0.01; $pz = ($z - $z0) * $scale; $g.DrawLine($pen, 0, [float]$pz, [float]$bmp.Width, [float]$pz); $g.DrawString(("{0:F2}" -f $z), $font, [System.Drawing.Brushes]::Black, 2, [float]$pz) }
$g.Dispose(); $bmp.Save((Join-Path $Dir "top-$Tag.png")); $bmp.Dispose()

# ---------- Oblique view from upstream, like the screenshot ----------
$el = 38 * [Math]::PI / 180; $c = [Math]::Cos($el); $s = [Math]::Sin($el)
$sorted = $tris | Sort-Object { ($_[0][0] + $_[1][0] + $_[2][0]) / 3 }
$scale2 = 2200.0; $cx = 0.50; $cz = 0.02
$bmp2 = New-Bmp 620 620; $g2 = G $bmp2; $g2.Clear([System.Drawing.Color]::FromArgb(255, 235, 238, 240))
$L = @(-0.5, 0.8, 0.33); $Ln = [Math]::Sqrt($L[0]*$L[0] + $L[1]*$L[1] + $L[2]*$L[2])
foreach ($t in $sorted) {
  $pts = @()
  for ($k = 0; $k -lt 3; $k++) {
    $sx = ($t[$k][2] - $cz) * $scale2 + 310
    $sy = (($t[$k][0] - $cx) * $s - $t[$k][1] * $c) * $scale2 + 180
    $pts += New-Object System.Drawing.PointF ([float]$sx), ([float]$sy)
  }
  $ax = $t[1][0] - $t[0][0]; $ay = $t[1][1] - $t[0][1]; $az = $t[1][2] - $t[0][2]
  $bx = $t[2][0] - $t[0][0]; $by = $t[2][1] - $t[0][1]; $bz = $t[2][2] - $t[0][2]
  $nx = $ay * $bz - $az * $by; $ny = $az * $bx - $ax * $bz; $nz = $ax * $by - $ay * $bx
  $nl = [Math]::Sqrt($nx*$nx + $ny*$ny + $nz*$nz); if ($nl -eq 0) { continue }
  $nx /= $nl; $ny /= $nl; $nz /= $nl
  if ($ny -lt 0) { $nx = -$nx; $ny = -$ny; $nz = -$nz }
  $lam = [Math]::Abs($nx * $L[0] + $ny * $L[1] + $nz * $L[2]) / $Ln
  $v = [int](90 + 150 * $lam)
  if ($ny -lt 0.2) { $v = [int](60 + 70 * $lam) }
  $b = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, $v, $v, $v))
  $g2.FillPolygon($b, [System.Drawing.PointF[]]$pts); $b.Dispose()
}
$g2.Dispose(); $bmp2.Save((Join-Path $Dir "obl-$Tag.png")); $bmp2.Dispose()
"done"
