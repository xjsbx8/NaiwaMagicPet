# 第三方说明

本项目是独立实现，未复制下列参考项目的角色素材或源代码。

- [ayangweb/BongoCat](https://github.com/ayangweb/BongoCat)：参考“系统输入事件 → 动画状态 → 透明桌宠窗口”的产品结构。其参考版本使用 Apache-2.0。
- [SnosMe/uiohook-napi](https://github.com/SnosMe/uiohook-napi)：运行时依赖，用于获取本地全局键鼠事件；MIT，许可文本位于 `licenses/uiohook-napi-MIT.txt`。
- [kwhat/libuiohook](https://github.com/kwhat/libuiohook)：`uiohook-napi` 的底层输入库；随包提供 GPL-3.0 与 LGPL-3.0 文本，位于 `licenses/`。本项目的发布许可采用 GPL-3.0-only。
- Electron 与其运行时的第三方许可由 Electron 发行包随附。

当前角色使用 `Naiwa_4.7.7_x64-setup.exe`（奶蛙桌宠 4.7.7 官方安装包）中提取的本地素材，包括 `original-body.webp`、`original-blink.webp`、`original-arm-relaxed.webp`、`original-arm-reach.webp` 与 `original-laugh.webm`。提取目的是参考其分层渲染与动作逻辑完成独立实现；没有修改或重新分发原安装程序本体。新版动画代码为当前项目的独立实现，没有整体复制原版前端程序。

上述奶蛙素材的权利归原权利人，GPL-3.0-only 仅适用于本项目独立代码，不表示对原版素材重新授权。按仓库所有者决定，这五份素材随本仓库一并公开，用于让克隆者可以直接运行；若权利人提出异议，将立即移除素材并改为由使用者自备。

本项目是非官方、非商业授权声明的粉丝向参考实现，与奶蛙品牌方无关。
