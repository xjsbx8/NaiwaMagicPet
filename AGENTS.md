# AGENTS.md · 给 AI 助手的安装与运行说明

当用户说「帮我安装 GitHub 上 xjsbx8 的 NaiwaMagicPet / 奶蛙疯宠」或类似表述时，按本文件执行。目标只有两个：**装到本机硬盘、确认进程真的起来了**。

## 仓库信息

| 项目 | 值 |
| --- | --- |
| 仓库 | `xjsbx8/NaiwaMagicPet` |
| 程序名 | 奶蛙疯宠（进程名 `奶蛙疯宠`，主程序 `奶蛙疯宠.exe`） |
| 版本 | 1.3.1 |
| 平台 | Windows 10/11 x64 |
| 运行依赖 | 无。安装包自带 Electron 运行时，不需要 Node、不需要管理员权限 |
| 默认安装目录 | `D:\app\NaiwaMagicPet`；无 D 盘时 `%LOCALAPPDATA%\NaiwaMagicPet` |
| 配置目录 | `%APPDATA%\naiwa-magic-pet`（缩放、位置、声音、动作模式） |
| 许可 | 代码 GPL-3.0-only，原版角色素材权利不转移 |

## 标准流程

1. **确认平台**。只在 Windows 上装。`$PSVersionTable` 不可用时视为非 Windows，停止并说明本程序仅支持 Windows x64。
2. **确认没有正在运行的旧实例**。单实例锁会让新进程静默退出：

   ```powershell
   Get-Process -Name 奶蛙疯宠 -ErrorAction SilentlyContinue | Stop-Process -Force
   ```

3. **下载并运行安装脚本**。优先用仓库主分支的脚本，`-InstallDir` 由用户指定；用户未指定时不要传，让脚本自己挑 D 盘或 `%LOCALAPPDATA%`。

   ```powershell
   $u = "https://raw.githubusercontent.com/xjsbx8/NaiwaMagicPet/main/install.ps1"
   $p = Join-Path $env:TEMP "naiwa-install.ps1"
   Invoke-WebRequest -Uri $u -OutFile $p -UseBasicParsing
   powershell -ExecutionPolicy Bypass -File $p
   ```

   脚本做的事：从 Release 下载 `Naiwa-Magic-Pet-1.3.1-Windows-x64-unpacked.zip` → 校验 SHA256 → 解包到安装目录 → 建桌面与开始菜单快捷方式 → 启动。取不到压缩包时自动退回单文件便携版 `Naiwa-Magic-Pet-1.3.1-Windows-x64.exe`。不写注册表、不装服务。

4. **验证运行**。`install.ps1` 启动后会等 4 秒并打印 PID；助手应再独立核对一次：

   ```powershell
   Get-Process -Name 奶蛙疯宠 -ErrorAction SilentlyContinue | Select-Object Id, ProcessName, Path
   ```

   `Path` 应为安装目录下的 `奶蛙疯宠.exe`。查不到就报告失败，不要声称安装成功。

5. **回报给用户**：安装路径、进程 PID、退出方式（托盘菜单「退出奶蛙」）、快捷键。

## 参数

| 参数 | 说明 |
| --- | --- |
| `-InstallDir <path>` | 安装目录，默认 `D:\app\NaiwaMagicPet` 或 `%LOCALAPPDATA%\NaiwaMagicPet` |
| `-Version <x.y.z>` | 安装版本，默认 `1.3.1` |
| `-NoShortcut` | 不建快捷方式（服务器、无人值守场景） |
| `-NoLaunch` | 装完不启动 |
| `-Uninstall` | 卸载：结束进程、删快捷方式、删安装目录与配置 |

## 失败处理

- **下载 404**：说明该版本 Release 未发布或版本号写错，改用 `https://github.com/xjsbx8/NaiwaMagicPet/releases/latest` 的资产名重试，或如实告知用户。
- **SmartScreen / 杀软拦截**：安装包没有商业代码签名。远端执行 `Invoke-WebRequest` 下载会被标记为「来自 Internet 的文件」，可先 `Unblock-File` 再运行；仍需用户自己确认放行，助手不得绕过安全提示。
- **进程查不到但不是报错**：先确认是否已有隐藏实例占着单实例锁（结束旧进程后重试一次）；仍失败则收集 `%APPDATA%\naiwa-magic-pet` 是否存在、安装目录文件是否完整。
- **监听不响应**：全局键鼠监听收不到更高权限进程的输入，属 Windows 权限隔离，不是故障。
- **不要用 `irm ... | iex`**：安装脚本带 `param()` 声明，`iex` 以表达式模式解析会直接报 `Unexpected token 'param'`。必须先 `-OutFile` 落盘再执行。
- **不要做的事**：不要为了「能跑」关闭 Defender、不要改系统代理、不要写注册表自启动、不要把程序复制到系统目录。

## 源码路线（可选）

只有用户明确要改代码或自行构建时才走：

```powershell
git clone https://github.com/xjsbx8/NaiwaMagicPet.git
cd NaiwaMagicPet
npm install
npm start
npm run dist:win   # 产物在 release/
```

需要 Node.js 22 LTS 与 Windows 桌面环境。
