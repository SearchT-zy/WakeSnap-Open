# 生成 WakeSnap 全套 PWA 图标（深蓝底 + 白色闹钟 + 红色指针）。
# 仅依赖 Windows 自带的 System.Drawing (GDI+)，无需安装任何额外工具。
# 用法: powershell -ExecutionPolicy Bypass -File scripts/generate-icons.ps1
# 输出:
#   public/icons/icon-192.png          —— 常规图标 (any)
#   public/icons/icon-512.png          —— 常规图标 (any)
#   public/icons/icon-maskable-512.png —— maskable（满幅底图，内容收缩到安全区）
#   public/apple-touch-icon.png        —— iOS 添加到主屏 (180x180)
#   src/app/icon.png                   —— Next.js 自动 favicon (64x64)

param(
    [string]$OutDir = (Join-Path $PSScriptRoot '..\public\icons'),
    [string]$PublicDir = (Join-Path $PSScriptRoot '..\public'),
    [string]$AppDir = (Join-Path $PSScriptRoot '..\src\app')
)

Add-Type -AssemblyName System.Drawing

# —— 配色（与页面主题一致）——
$navy  = [System.Drawing.Color]::FromArgb(255, 11, 16, 32)   # 深夜蓝背景
$white = [System.Drawing.Color]::White
$red   = [System.Drawing.Color]::FromArgb(255, 248, 113, 113) # 指针红

<#
.SYNOPSIS
绘制一张图标。
.PARAMETER Size
边长（像素）。
.PARAMETER Style
'rounded' = 圆角背景（透明外角）；'full' = 满幅方形（maskable / iOS）。
.PARAMETER ContentScale
闹钟图形相对画布的整体缩放（maskable 需更小以留出系统裁切安全区）。
#>
function New-Icon {
    param([int]$Size, [string]$Style, [double]$ContentScale)

    $bmp = New-Object System.Drawing.Bitmap $Size, $Size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

    # ---- 背景 ----
    if ($Style -eq 'full') {
        $bg = New-Object System.Drawing.SolidBrush($navy)
        $g.FillRectangle($bg, 0, 0, $Size, $Size)
        $bg.Dispose()
    }
    else {
        # 圆角矩形背景（浏览器标签页里更好看）
        $r = [Math]::Min(110.0, $Size * 0.22)
        $d = 2 * $r
        $path = New-Object System.Drawing.Drawing2D.GraphicsPath
        $path.AddArc(0, 0, $d, $d, 180, 90)
        $path.AddArc($Size - $d, 0, $d, $d, 270, 90)
        $path.AddArc($Size - $d, $Size - $d, $d, $d, 0, 90)
        $path.AddArc(0, $Size - $d, $d, $d, 90, 90)
        $path.CloseFigure()
        $bg = New-Object System.Drawing.SolidBrush($navy)
        $g.FillPath($bg, $path)
        $bg.Dispose(); $path.Dispose()
    }

    # ---- 闹钟图形（设计稿坐标基于 512x512 空间，映射到任意尺寸）----
    # M(): 512 空间坐标 -> 画布坐标（以 256 为中心）；L(): 512 空间长度 -> 画布长度
    $k = $ContentScale * $Size / 512.0
    function M([double]$v) { return $Size / 2.0 + ($v - 256.0) * $k }
    function L([double]$v) { return $v * $k }

    $penWhite = New-Object System.Drawing.Pen($white, (L 34))
    $penWhite.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penWhite.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penRed = New-Object System.Drawing.Pen($red, (L 26))
    $penRed.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $penRed.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

    # 双铃（顶部两个实心圆）
    $brushW = New-Object System.Drawing.SolidBrush($white)
    $bellR = L 46
    $g.FillEllipse($brushW, (M 128) - $bellR, (M 152) - $bellR, 2 * $bellR, 2 * $bellR)
    $g.FillEllipse($brushW, (M 384) - $bellR, (M 152) - $bellR, 2 * $bellR, 2 * $bellR)

    # 支脚
    $g.DrawLine($penWhite, (M 168), (M 408), (M 128), (M 458))
    $g.DrawLine($penWhite, (M 344), (M 408), (M 384), (M 458))

    # 表盘外圈（圆心 256,292 半径 150）
    $g.DrawEllipse($penWhite, (M 106), (M 142), (L 300), (L 300))

    # 指针（经典 10:10 钟面）
    $g.DrawLine($penRed, (M 256), (M 292), (M 198), (M 232))
    $g.DrawLine($penRed, (M 256), (M 292), (M 322), (M 250))

    # 中心圆点
    $brushR = New-Object System.Drawing.SolidBrush($red)
    $dotR = L 15
    $g.FillEllipse($brushR, (M 256) - $dotR, (M 292) - $dotR, 2 * $dotR, 2 * $dotR)

    $penWhite.Dispose(); $penRed.Dispose(); $brushW.Dispose(); $brushR.Dispose()
    $g.Dispose()
    return $bmp
}

function Save-Icon {
    param([System.Drawing.Bitmap]$Bmp, [string]$Path)
    $dir = Split-Path -Parent $Path
    if ($dir) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $Bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
    $Bmp.Dispose()
    Write-Host "已生成 $Path"
}

# ---- 输出全部尺寸 ----
Save-Icon (New-Icon 192 'rounded' 0.74)  (Join-Path $OutDir 'icon-192.png')
Save-Icon (New-Icon 512 'rounded' 0.74)  (Join-Path $OutDir 'icon-512.png')
# maskable：满幅底图 + 内容收缩（系统会裁成圆形等形状，需留安全区）
Save-Icon (New-Icon 512 'full' 0.60)     (Join-Path $OutDir 'icon-maskable-512.png')
Save-Icon (New-Icon 180 'full' 0.68)     (Join-Path $PublicDir 'apple-touch-icon.png')
Save-Icon (New-Icon 64  'rounded' 0.76)  (Join-Path $AppDir 'icon.png')

Write-Host '全部图标生成完毕。'
