---
name: naiwa-magic-pet
description: 在 Windows 上安装、启动、暂停和卸载「奶蛙疯宠」桌宠（GitHub xjsbx8/NaiwaMagicPet）。用户说「装奶蛙桌宠」「帮我安装 xjsbx8 的 NaiwaMagicPet / 奶蛙疯宠」「桌宠不听话怎么关」时使用。仅 Windows 10/11 x64。
---

# 奶蛙疯宠 · 安装与运维

会跟着键鼠敲字、点一下就抱肚狂笑的透明 Windows 桌宠。安装包自带运行时，不需要 Node、不需要管理员权限。

## 安装

```powershell
$u = "https://raw.githubusercontent.com/xjsbx8/NaiwaMagicPet/main/install.ps1"
$p = Join-Path $env:TEMP "naiwa-install.ps1"
Invoke-WebRequest -Uri $u -OutFile $p -UseBasicParsing
powershell -ExecutionPolicy Bypass -File $p
```

默认装到 `D:\app\NaiwaMagicPet`（无 D 盘则 `%LOCALAPPDATA%\NaiwaMagicPet`）。用户指定目录时加 `-InstallDir "<path>"`；无人值守加 `-NoLaunch`，不要快捷方式加 `-NoShortcut`。

装前先结束旧实例，单实例锁会让新进程静默退出：

```powershell
Get-Process -Name 奶蛙疯宠 -ErrorAction SilentlyContinue | Stop-Process -Force
```

## 验证

```powershell
Get-Process -Name 奶蛙疯宠 -ErrorAction SilentlyContinue | Select-Object Id, Path
```

`Path` 指向安装目录下的 `奶蛙疯宠.exe` 才算装好。查不到就如实报告失败。

## 卸载

```powershell
powershell -ExecutionPolicy Bypass -File $p -Uninstall
```

会结束进程、删快捷方式、删安装目录和 `%APPDATA%\naiwa-magic-pet`。

## 使用要点

- 打字驱动手脚动作，1.2 秒内敲满 8 次触发暴走，鼠标点击触发原版狂笑视频。
- `Ctrl+Alt+P` 暂停监听并隐藏（输密码前用），`Ctrl+Alt+J` 立即发疯。
- 退出走托盘菜单「退出奶蛙」，不是直接关窗口。
- 监听收不到更高权限进程的输入，是 Windows 权限隔离，不是故障。
- 安装包无商业签名，SmartScreen 需用户本人放行，不要绕过安全提示。

完整流程与失败处理见仓库 `AGENTS.md`。
