#requires -Version 5.1
<#
  奶蛙疯宠 一键安装脚本
  用法：
    powershell -ExecutionPolicy Bypass -File install.ps1
    powershell -ExecutionPolicy Bypass -File install.ps1 -InstallDir "D:\app\NaiwaMagicPet"
    powershell -ExecutionPolicy Bypass -File install.ps1 -NoLaunch -NoShortcut
    powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall
#>
[CmdletBinding()]
param(
  [string]$InstallDir,
  [string]$Version = "1.2.0",
  [string]$Repo = "xjsbx8/NaiwaMagicPet",
  [string]$LocalPackage,
  [switch]$NoShortcut,
  [switch]$NoLaunch,
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host " OK $msg" -ForegroundColor Green }
function Write-Warn2($msg){ Write-Host " !! $msg" -ForegroundColor Yellow }

if (-not $InstallDir) {
  if (Test-Path "D:\") { $InstallDir = "D:\app\NaiwaMagicPet" }
  else { $InstallDir = Join-Path $env:LOCALAPPDATA "NaiwaMagicPet" }
}

$assetName = "Naiwa-Magic-Pet-$Version-Windows-x64.exe"
$baseUrl   = "https://github.com/$Repo/releases/download/v$Version"
$assetUrl  = "$baseUrl/$assetName"
$exePath   = Join-Path $InstallDir "奶蛙疯宠.exe"
$exeName   = "奶蛙疯宠"

if ($Uninstall) {
  Write-Step "卸载奶蛙疯宠（$InstallDir）"
  Get-Process -Name $exeName -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 800
  foreach ($p in @(
      (Join-Path ([Environment]::GetFolderPath("Desktop")) "$exeName.lnk"),
      (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\$exeName.lnk")
    )) {
    if (Test-Path $p) { Remove-Item $p -Force -ErrorAction SilentlyContinue; Write-Ok "已删除 $p" }
  }
  if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force -ErrorAction SilentlyContinue; Write-Ok "已删除 $InstallDir" }
  $cfg = Join-Path $env:APPDATA "naiwa-magic-pet"
  if (Test-Path $cfg) { Remove-Item $cfg -Recurse -Force -ErrorAction SilentlyContinue; Write-Ok "已删除配置 $cfg" }
  Write-Host "卸载完成。" -ForegroundColor Green
  return
}

Write-Step "安装奶蛙疯宠 $Version 到 $InstallDir"

if (-not (Test-Path $InstallDir)) { New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null }

# 已有实例会占用单实例锁，先结束再覆盖
$running = Get-Process -Name $exeName -ErrorAction SilentlyContinue
if ($running) {
  Write-Step "检测到正在运行的奶蛙疯宠，先关闭"
  $running | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 800
}

$tmp = Join-Path $env:TEMP ("naiwa-" + [guid]::NewGuid().ToString("N") + ".exe")
if ($LocalPackage) {
  if (-not (Test-Path $LocalPackage)) { throw "本地安装包不存在：$LocalPackage" }
  Write-Step "使用本地安装包 $LocalPackage"
  Copy-Item -Path $LocalPackage -Destination $tmp -Force
} else {
  Write-Step "下载 $assetUrl"
  try {
    Invoke-WebRequest -Uri $assetUrl -OutFile $tmp -UseBasicParsing
  } catch {
    throw "下载失败：$($_.Exception.Message)`n可手动到 https://github.com/$Repo/releases 下载 $assetName"
  }
}
Write-Ok ("安装包 {0:N1} MB" -f ((Get-Item $tmp).Length / 1MB))

# 校验 SHA256（在线安装时读取发布页 checksums.txt）
if (-not $LocalPackage) {
  $sumTxt = $null
  try { $sumTxt = (Invoke-WebRequest -Uri "$baseUrl/checksums.txt" -UseBasicParsing).Content } catch { $sumTxt = $null }
  $expected = $null
  if ($sumTxt) {
    $line = ($sumTxt -split "`n") | Where-Object { $_ -match [regex]::Escape($assetName) } | Select-Object -First 1
    if ($line) { $expected = ($line.Trim() -split '\s+')[0].ToLower() }
  }
  if ($expected) {
    $actual = (Get-FileHash -Path $tmp -Algorithm SHA256).Hash.ToLower()
    if ($actual -ne $expected) {
      Remove-Item $tmp -Force -ErrorAction SilentlyContinue
      throw "SHA256 校验不通过：期望 $expected，实际 $actual"
    }
    Write-Ok "SHA256 校验通过"
  } else {
    Write-Warn2 "未取到 checksums.txt，跳过校验"
  }
}

Copy-Item -Path $tmp -Destination $exePath -Force
Remove-Item $tmp -Force -ErrorAction SilentlyContinue
Write-Ok "已安装到 $exePath"

if (-not $NoShortcut) {
  $shell = New-Object -ComObject WScript.Shell
  $targets = @(
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "$exeName.lnk"),
    (Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\$exeName.lnk")
  )
  foreach ($lnkPath in $targets) {
    try {
      $lnk = $shell.CreateShortcut($lnkPath)
      $lnk.TargetPath = $exePath
      $lnk.WorkingDirectory = $InstallDir
      $lnk.IconLocation = "$exePath,0"
      $lnk.Description = "奶蛙疯宠 - 会跟键盘鼠标一起发癫的桌宠"
      $lnk.Save()
    } catch {
      Write-Warn2 "快捷方式创建失败：$lnkPath"
    }
  }
  Write-Ok "已创建桌面与开始菜单快捷方式"
}

if (-not $NoLaunch) {
  Start-Process -FilePath $exePath -WorkingDirectory $InstallDir
  Start-Sleep -Seconds 4
  $p = Get-Process -Name $exeName -ErrorAction SilentlyContinue
  if ($p) { Write-Ok "奶蛙疯宠已启动（PID $($p[0].Id)）" }
  else { Write-Warn2 "进程未检测到，请手动双击 $exePath 查看" }
}

Write-Host ""
Write-Host "安装完成：$exePath" -ForegroundColor Green
Write-Host "退出请在托盘菜单选择“退出奶蛙”；Ctrl+Alt+P 暂停监听，Ctrl+Alt+J 立即发疯。" -ForegroundColor DarkGray
