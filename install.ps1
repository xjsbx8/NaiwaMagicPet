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
  注意：脚本带 param() 声明，不能用 `irm ... | iex` 执行，需先落盘再运行。
#>
param(
  [string]$InstallDir,
  [string]$Version = "1.3.1",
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

# 大文件下载：curl 断点续传 + 多次重试；只有 SHA256 对得上才算成功
function Get-AssetFile($url, $out, $expectedSha) {
  $curl = (Get-Command curl.exe -ErrorAction SilentlyContinue).Source
  if (-not $curl) { $curl = (Get-Command curl -ErrorAction SilentlyContinue).Source }
  for ($i = 1; $i -le 12; $i++) {
    $before = if (Test-Path $out) { (Get-Item $out).Length } else { 0 }
    if ($curl) {
      & $curl -fL -sS -C - --connect-timeout 20 --speed-limit 1024 --speed-time 120 -o $out $url 2>$null
    } else {
      try { Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing } catch { }
    }
    if (-not (Test-Path $out)) { Start-Sleep -Seconds 2; continue }
    $len = (Get-Item $out).Length
    if ($expectedSha) {
      if ((Get-FileHash -Path $out -Algorithm SHA256).Hash.ToLower() -eq $expectedSha) { return $true }
    } elseif ($len -gt 0 -and $len -eq $before) {
      return $true
    }
    if ($len -eq $before) {
      # 没有任何进展：可能是断点续传卡住，删掉重来
      if ($i -ge 3) { Remove-Item $out -Force -ErrorAction SilentlyContinue }
    }
    Write-Warn2 ("下载未完成（第 {0}/12 次），当前 {1:N0} MB" -f $i, ($len / 1MB))
    Start-Sleep -Seconds 2
  }
  return $false
}

# 从发布页 checksums.txt 取某个资产的期望 SHA256
function Get-ExpectedSha($name) {
  $sumFile = Join-Path $env:TEMP "naiwa-checksums.txt"
  Remove-Item $sumFile -Force -ErrorAction SilentlyContinue
  if (Get-AssetFile "$baseUrl/checksums.txt" $sumFile $null) {
    $line = (Get-Content -Path $sumFile -Encoding UTF8) | Where-Object { $_ -match [regex]::Escape($name) } | Select-Object -First 1
    Remove-Item $sumFile -Force -ErrorAction SilentlyContinue
    if ($line) { return ($line.Trim() -split '\s+')[0].ToLower() }
  }
  return $null
}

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
  Start-Sleep -Milliseconds 1500
}

# 解析安装包来源：本地文件 > 在线压缩包 > 在线便携版
$pkg = $null
$isZip = $false
$expected = $null
if ($LocalPackage) {
  if (-not (Test-Path $LocalPackage)) { throw "本地安装包不存在：$LocalPackage" }
  $pkg = $LocalPackage
  $isZip = ([IO.Path]::GetExtension($pkg) -eq ".zip")
  Write-Step "使用本地安装包 $pkg"
} else {
  $tmpZip = Join-Path $env:TEMP "naiwa-$Version-unpacked.zip"
  $tmpExe = Join-Path $env:TEMP "naiwa-$Version-portable.exe"
  Write-Step "下载目录版 $zipName（支持断点续传）"
  $expected = Get-ExpectedSha $zipName
  if (Get-AssetFile "$baseUrl/$zipName" $tmpZip $expected) {
    $pkg = $tmpZip; $isZip = $true
  } else {
    Write-Warn2 "目录版下载失败，改用单文件便携版"
    Remove-Item $tmpZip -Force -ErrorAction SilentlyContinue
    $expected = Get-ExpectedSha $portName
    if (Get-AssetFile "$baseUrl/$portName" $tmpExe $expected) {
      $pkg = $tmpExe; $isZip = $false
    } else {
      throw "安装包下载失败（网络到 GitHub 资源节点不稳定）。`n可手动下载 https://github.com/$Repo/releases/download/v$Version/$zipName 后，用 -LocalPackage 指定文件安装。"
    }
  }
}
Write-Ok ("安装包 {0:N1} MB" -f ((Get-Item $pkg).Length / 1MB))

# 本地包无法预知哈希，在线包已在下载过程中校验
if ($LocalPackage) {
  Write-Warn2 "本地包未做 SHA256 校验"
} elseif ($expected) {
  Write-Ok "SHA256 校验通过"
} else {
  Write-Warn2 "未取到 checksums.txt，跳过校验"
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
  if (-not $LocalPackage) { Remove-Item $pkg -Force -ErrorAction SilentlyContinue }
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
  Start-Sleep -Seconds 6
  $p = Get-Process -Name $exeName -ErrorAction SilentlyContinue
  if ($p) { Write-Ok "奶蛙疯宠已启动（PID $($p[0].Id)）" }
  else { Write-Warn2 "进程未检测到，请手动双击 $exePath 查看" }
}

Write-Host ""
Write-Host "安装完成：$exePath" -ForegroundColor Green
Write-Host "退出请在托盘菜单选择“退出奶蛙”；Ctrl+Alt+P 暂停监听，Ctrl+Alt+J 立即发疯。" -ForegroundColor DarkGray
