#requires -Version 5.1
<#
  奶蛙疯宠 一键安装 / 卸载脚本
  用法：
    powershell -ExecutionPolicy Bypass -File install.ps1
    powershell -ExecutionPolicy Bypass -File install.ps1 -InstallDir "D:\app\NaiwaMagicPet"
    powershell -ExecutionPolicy Bypass -File install.ps1 -NoLaunch -NoShortcut
    powershell -ExecutionPolicy Bypass -File install.ps1 -LocalPackage ".\Naiwa-...-unpacked.zip"
    powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall

  默认优先安装目录版（解包到安装目录，启动快）；取不到压缩包时退回单文件便携版。
#>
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

$exeName   = "奶蛙疯宠"
$exePath   = Join-Path $InstallDir "$exeName.exe"
$baseUrl   = "https://github.com/$Repo/releases/download/v$Version"
$zipName   = "Naiwa-Magic-Pet-$Version-Windows-x64-unpacked.zip"
$portName  = "Naiwa-Magic-Pet-$Version-Windows-x64.exe"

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

# 已有实例会占用单实例锁，先结束再覆盖
$running = Get-Process -Name $exeName -ErrorAction SilentlyContinue
if ($running) {
  Write-Step "检测到正在运行的奶蛙疯宠，先关闭"
  $running | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 1200
}

# 解析安装包来源：本地文件 > 在线压缩包 > 在线便携版
$pkg = $null
$isZip = $false
if ($LocalPackage) {
  if (-not (Test-Path $LocalPackage)) { throw "本地安装包不存在：$LocalPackage" }
  $pkg = $LocalPackage
  $isZip = ([IO.Path]::GetExtension($pkg) -eq ".zip")
  Write-Step "使用本地安装包 $pkg"
} else {
  $tmpZip = Join-Path $env:TEMP "naiwa-$Version-unpacked.zip"
  Write-Step "下载目录版 $zipName"
  try {
    Invoke-WebRequest -Uri "$baseUrl/$zipName" -OutFile $tmpZip -UseBasicParsing
    $pkg = $tmpZip; $isZip = $true
  } catch {
    Write-Warn2 "目录版下载失败，改用单文件便携版"
    $tmpExe = Join-Path $env:TEMP "naiwa-$Version-portable.exe"
    try {
      Invoke-WebRequest -Uri "$baseUrl/$portName" -OutFile $tmpExe -UseBasicParsing
      $pkg = $tmpExe; $isZip = $false
    } catch {
      throw "下载失败：$($_.Exception.Message)`n可手动到 https://github.com/$Repo/releases 下载安装包"
    }
  }
}
Write-Ok ("安装包 {0:N1} MB" -f ((Get-Item $pkg).Length / 1MB))

# 校验 SHA256（在线安装且发布页提供 checksums.txt 时生效）
if (-not $LocalPackage) {
  $pkgName = if ($isZip) { $zipName } else { $portName }
  $sumTxt = $null
  try {
    $sumTxt = (Invoke-WebRequest -Uri "$baseUrl/checksums.txt" -UseBasicParsing).Content
    if ($sumTxt -is [byte[]]) { $sumTxt = [Text.Encoding]::UTF8.GetString($sumTxt) }
  } catch { $sumTxt = $null }
  $expected = $null
  if ($sumTxt) {
    $line = ($sumTxt -split "`n") | Where-Object { $_ -match [regex]::Escape($pkgName) } | Select-Object -First 1
    if ($line) { $expected = ($line.Trim() -split '\s+')[0].ToLower() }
  }
  if ($expected) {
    $actual = (Get-FileHash -Path $pkg -Algorithm SHA256).Hash.ToLower()
    if ($actual -ne $expected) {
      Remove-Item $pkg -Force -ErrorAction SilentlyContinue
      throw "SHA256 校验不通过：期望 $expected，实际 $actual"
    }
    Write-Ok "SHA256 校验通过"
  } else {
    Write-Warn2 "未取到 checksums.txt，跳过校验"
  }
}

if ($isZip) {
  # 只清理本项目自己的安装目录，避免误删别的文件
  if (Test-Path $InstallDir) {
    $safe = ((Split-Path $InstallDir -Leaf) -eq "NaiwaMagicPet") -or (Test-Path (Join-Path $InstallDir "$exeName.exe"))
    if (-not $safe) { throw "安装目录已存在且不像奶蛙疯宠目录，已停止：$InstallDir" }
    Write-Step "清理旧版本文件"
    Get-ChildItem -Path $InstallDir -Force | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  }
  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  Write-Step "解压到 $InstallDir"
  Expand-Archive -Path $pkg -DestinationPath $InstallDir -Force
  if (-not $LocalPackage) { Remove-Item $pkg -Force -ErrorAction SilentlyContinue }

  if (-not (Test-Path $exePath)) {
    # 兼容压缩包内多一层目录的情况
    $found = Get-ChildItem -Path $InstallDir -Recurse -Filter "$exeName.exe" -ErrorAction SilentlyContinue |
             Sort-Object { $_.FullName.Length } | Select-Object -First 1
    if ($found) {
      $root = $found.Directory.FullName
      Get-ChildItem -Path $root -Force | Move-Item -Destination $InstallDir -Force
      if ($root -ne $InstallDir) { Remove-Item $root -Recurse -Force -ErrorAction SilentlyContinue }
    }
  }
  if (-not (Test-Path $exePath)) { throw "解压后未找到 $exeName.exe，请检查安装包完整性" }
  Write-Ok "已安装到 $exePath"
} else {
  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  Copy-Item -Path $pkg -Destination $exePath -Force
  if (-not $LocalPackage) { Remove-Item $pkg -Force -ErrorAction SilentlyContinue }
  Write-Ok "已安装到 $exePath"
}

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
  Start-Sleep -Seconds 5
  $p = Get-Process -Name $exeName -ErrorAction SilentlyContinue
  if ($p) { Write-Ok "奶蛙疯宠已启动（PID $($p[0].Id)）" }
  else { Write-Warn2 "进程未检测到，请手动双击 $exePath 查看" }
}

Write-Host ""
Write-Host "安装完成：$exePath" -ForegroundColor Green
Write-Host "退出请在托盘菜单选择“退出奶蛙”；Ctrl+Alt+P 暂停监听，Ctrl+Alt+J 立即发疯。" -ForegroundColor DarkGray
