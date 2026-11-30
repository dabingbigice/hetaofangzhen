param([string]$Dir)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
$j = Get-Content -Raw (Join-Path $Dir "slide-polys.json") | ConvertFrom-Json

$W = 1500; $H = 1100
$X0 = -0.08; $X1 = 1.0; $Z0 = -0.45; $Z1 = 0.45
$sx = $W / ($X1 - $X0); $sz = $H / ($Z1 - $Z0)
function PT($q) {
  $p = New-Object System.Drawing.PointF
  $p.X = [float](($q[0] - $X0) * $sx)
  $p.Y = [float](($Z1 - $q[1]) * $sz)
  $p
}
function Poly($pts, $fill, $pen) {
  $arr = @(); foreach ($q in $pts) { $arr += (PT $q) }
  $g.FillPolygon($fill, $arr)
  $g.DrawPolygon($pen, $arr)
}

$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$g.SmoothingMode = "AntiAlias"
$bFloor = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 217, 221, 226))
$bTongue = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 239, 232, 216))
$bLeft = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 243, 176, 168))
$bRight = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 243, 208, 168))
$bRidge = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 168, 200, 243))
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(200, 30, 30, 30)), 1.4

Poly $j.floor $bFloor $pen
Poly $j.tongue $bTongue $pen
Poly $j.ridge $bRidge $pen
Poly $j.left $bLeft $pen
Poly $j.right $bRight $pen

# 凸轮
$camX = ($j.cam[0] - $X0) * $sx; $camY = ($Z1 - $j.cam[1]) * $sz
$g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(120, 40, 40, 40))), [float]($camX - 0.08 * $sx), [float]($camY - 0.08 * $sz), [float](0.16 * $sx), [float](0.16 * $sz))

# 角点标注
$font = New-Object System.Drawing.Font "Arial", 20
$red = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::Red)
foreach ($name in @("TL", "TR")) {
  $m = $j.marks.$name
  $x = ($m[0] - $X0) * $sx; $y = ($Z1 - $m[1]) * $sz
  $g.FillEllipse($red, [float]($x - 7), [float]($y - 7), 14, 14)
  $g.DrawString($name, $font, $red, [float]($x + 10), [float]($y - 34))
}
$g.DrawString("俯视：右=下游x，上=B侧z  红=左右外墙 蓝=分叉脊 米色=舌板 黑=凸轮", (New-Object System.Drawing.Font "Arial", 18), (New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::Black)), 20, 16)
$bmp.Save((Join-Path $Dir "slide-top.png"), [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "saved slide-top.png"
