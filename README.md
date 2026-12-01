# 奶蛙疯宠 Naiwa Magic Pet

一只会跟着你敲键盘、点鼠标，随时可能笑到失控的 Windows 3D 桌宠。窗口全透明、无边框、不抢焦点，输入只驱动动画，不记录、不上传。

<img src="screenshots/01-idle.png" width="210" alt="待机"> <img src="screenshots/04-foot-typing.png" width="210" alt="脚部敲键"> <img src="screenshots/02-rage.png" width="210" alt="暴走"> <img src="screenshots/03-laugh.png" width="210" alt="狂笑">

## 一句话安装（交给 AI 助手）

对豆包、Cursor、Claude 等能执行命令的助手说：

> 帮我安装 GitHub 上 xjsbx8 的 NaiwaMagicPet

助手会按 [`AGENTS.md`](AGENTS.md) 的流程把程序装到 `D:\app\NaiwaMagicPet`（无 D 盘则装到 `%LOCALAPPDATA%\NaiwaMagicPet`），创建桌面与开始菜单快捷方式并启动。

也可以自己跑一行（Windows PowerShell，无需管理员、无需 Node）：

```powershell
powershell -ExecutionPolicy Bypass -c "iwr https://raw.githubusercontent.com/xjsbx8/NaiwaMagicPet/main/install.ps1 -OutFile $env:TEMP\naiwa-install.ps1 -UseBasicParsing; & $env:TEMP\naiwa-install.ps1"
```

指定目录、装完不启动：

```powershell
.\install.ps1 -InstallDir "D:\app\NaiwaMagicPet" -NoLaunch
```

卸载：

```powershell
.\install.ps1 -Uninstall
```

`install.ps1` 做四件事：从 Release 下载目录版压缩包、校验 SHA256、解包到安装目录、建快捷方式并启动。取不到压缩包时自动退回单文件便携版。全程可读，不写注册表、不装服务、不要管理员权限。

## 直接用安装包

到 [Releases](https://github.com/xjsbx8/NaiwaMagicPet/releases) 下载任一版本：

- `Naiwa-Magic-Pet-1.3.1-Windows-x64-unpacked.zip`：目录版，解压即用，**推荐**，启动快。
- `Naiwa-Magic-Pet-1.3.1-Windows-x64.exe`：单文件便携版，双击运行，每次启动会先解压到临时目录，稍慢。

退出走托盘菜单「退出奶蛙」。

安装包没有商业代码签名，Windows 首次运行可能弹 SmartScreen，选「更多信息 → 仍要运行」。只运行自己构建或可信来源的文件。

## 1.3.1：原版完整形象与防穿模

- 奶蛙直接沿用 1.2.0 原版身体、闭眼、手臂和狂笑素材；从透明通道提取轮廓并生成有厚度的 3D 网格，保留原眼睛、短横嘴、奶白肚皮、大腿和脚趾，不重新设计形象。
- 默认只用双脚交替敲键；双手待机时垂在脚背上方，双脚完整露出。旧版默认“手脚并用”配置升级后迁移为脚部模式，之后仍可从菜单手动切换。
- 手脚采用“先抬到键帽前方，再伸向键位”的运动路径，按每个键帽的实际前后深度计算接触位置；脚腕与脚趾保持连接，避免近排键穿插和脚部贴图断裂。
- 手臂、脚部与身体位于真实 3D 空间，支持按键驱动、视线偏移和眨眼；狂笑继续使用原版透明动作与音轨。
- 键盘包含 37 个独立挤出键帽、文字贴图、机械轴座与轴心；按键会下沉并发光，奶蛙的手脚朝对应键位运动。
- 使用本地 Three.js、物理材质、三点布光、柔和接触阴影与 3D 粒子；不访问外部 CDN。
- 默认启用 3D；设备无法初始化 WebGL 时，自动回退到 1.2.0 的原版 2D 分层渲染器。

## 玩法

| 操作 | 效果 |
| --- | --- |
| 打字 | 默认双脚交替敲对应键帽，迷你键盘跟着亮，头顶只留最近 6 个按键气泡 |
| 点击鼠标 | 3D 奶蛙抱肚后仰、张嘴狂笑，鼠标按键同步下沉 |
| 1.2 秒内敲满 8 次 | 约 3.2 秒暴走：狂笑循环、彩虹残影、笑声粒子、随机怪话 |
| 双击奶蛙 | 直接进入暴走 |
| 拖动 | 移动位置并记住 |
| 右键奶蛙 / 托盘图标 | 动作模式（手 / 脚 / 手脚一起）、75%–150% 缩放、静音、置顶、鼠标穿透 |
| `Ctrl+Alt+J` | 立即发疯 |
| `Ctrl+Alt+P` | 暂停监听并隐藏，再按恢复 |

## 从源码运行

Windows 10/11 x64 + Node.js 22 LTS。

```powershell
npm install
npm start
```

或双击 `启动桌宠.bat`。开发预览（不挂全局监听，只在窗口内模拟输入）：

```powershell
npm run demo
```

## 构建与测试

```powershell
npm test        # 13 项逻辑测试
npm run check   # 语法检查
npm run test:ui # 真实 Electron 窗口自动化 + 四张透明通道截图 + 手脚接触深度断言
npm run dist:win
```

国内网络下载 Electron 超时可先设镜像：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
npm run dist:win
```

## 隐私与安全边界

- 键鼠事件只用于当帧动画，最近按键仅存内存，不写日志、不上传、不读剪贴板。
- 配置只存缩放、位置、声音、动作模式。
- 不拦截、不修改、不注入输入。
- 输密码、验证码或共享屏幕前，按 `Ctrl+Alt+P` 暂停，屏幕气泡会立即清空。
- Windows 权限隔离会让全局监听收不到更高权限进程的输入，请保持两者同级权限。

## 素材与许可

代码以 **GPL-3.0-only** 发布，见 [`LICENSE`](LICENSE)。

3D 与 2D 回退模式均使用角色素材（`assets/original-body.webp`、`original-blink.webp`、`original-arm-relaxed.webp`、`original-arm-reach.webp`、`original-laugh.webm`），取自奶蛙桌宠 4.7.7 官方安装包；3D 模式仅沿原贴图透明轮廓生成厚度，不重新绘制角色。素材仅用于本参考实现，**权利归原权利人，不随本项目 GPL 授权转移**。动画代码为独立实现，没有整体复制原版前端程序。这是非官方、非商业的粉丝向项目，与奶蛙品牌方无关。详见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。

输入驱动结构参考 [BongoCat](https://github.com/ayangweb/BongoCat) 思路，全局输入依赖 [uiohook-napi](https://github.com/SnosMe/uiohook-napi)（MIT）与 [libuiohook](https://github.com/kwhat/libuiohook)（GPL/LGPL），3D 渲染使用 [Three.js](https://threejs.org/)（MIT），许可文本在 `licenses/`。
