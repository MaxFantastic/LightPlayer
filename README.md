<div align="center">

<img src="./docs/assets/banner.svg" alt="LightPlayer Banner" width="100%" />

<br/>

<img src="./assets/icon.png" alt="LightPlayer Mascot Icon" width="112" height="112" />

# LightPlayer

**Windows 桌面端轻量级音视频一体化播放器 · [Light Suite 家族三件套](https://github.com/MaxFantastic)**  
*Win10 Groove 清晰空间秩序 × iOS Liquid Glass 液态玻璃质感 × 统一浣熊视觉标识*

![Version](https://img.shields.io/badge/Version-v1.0.0-3b82f6?style=flat-square)
![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011%20x64-0ea5e9?style=flat-square)
![Stack](https://img.shields.io/badge/Stack-Electron%20%2B%20React%20%2B%20TypeScript-8b5cf6?style=flat-square)
![Suite](https://img.shields.io/badge/Light%20Suite-LightWindow%20%7C%20LightFrame%20%7C%20LightPlayer-111827?style=flat-square)

</div>

---

## 🦝 Light Suite 家族规范

**LightPlayer** 与浏览器 [**LightWindow**](https://github.com/MaxFantastic/LightWindow)、看图器 [**LightFrame（清览）**](https://github.com/MaxFantastic/LightFrame) 共同构成 **Light Suite Windows 轻量日常三件套**，共享以下体验标准：
- **统一视觉标识**：戴耳机的黑白极简扁平小浣熊 + 微蓝点缀，兼顾浅色与深色桌面环境；
- **共享肌肉记忆**：全局 **`F11`** 沉浸全屏切换、**`Esc`** 逐层退出右键菜单 / 队列 / 全屏 / 迷你小窗 / 搜索或二级页，并支持跟随 Windows 深浅主题；
- **统一安装交付**：Inno Setup 6 Modern 中文向导，默认安装至 `%LOCALAPPDATA%\Programs\LightPlayer`，产物遵循 `LightPlayer-<版本>-win-x64-Setup.exe` + `SHA256SUMS.txt` 规范。

---

## ✨ 为什么做 LightPlayer？

Windows 11 自带媒体播放器在本地听歌与看视频时有不少令人难受的短板——**没有歌词、没有真正的文件夹直览、音视频切换割裂、界面缺乏轻盈感**。

**LightPlayer** 致力于成为一款**零干扰、打开即播、高颜值**的本地桌面音视频播放器：它继承了 Win10 时期 Groove 音乐克制直观的交互骨架，同时注入 iOS Liquid Glass 的通透材质、动态光影与丰富个性主题。

---

## 🎯 核心特性

### 🏠 独立策展主页 & 全局聚合搜索
- **顶部独立「主页」与居中搜索**：支持同时检索本地 **歌曲 / 视频 / 磁盘文件夹**，一键直达目标。
- **个人播放数据与精选区**：记录累计播放次数与聆听时长；「我喜欢的音乐」以拼图歌单形式呈现，配合「精选视频」与「最近播放」。
- **会话记忆恢复**：重新打开软件自动恢复上次的播放队列与断点位置（暂停待命，不突兀出声）。

### 📁 文件夹一等公民
- **原生本地目录直览**：支持添加多个本地媒体根目录与后台增量扫描，哪怕音频完全没整理 ID3 标签，也能按真实硬盘目录与面包屑导航秒找秒播。
- **灵活浏览与连播**：支持一键「包含子文件夹展平」、按全部/仅音乐/仅视频筛选、按名称/时间/时长/大小排序、整夹连播、置顶常用目录及资源管理器定位。
- **即拖即播**：外部拖入或 Windows 右键「使用 LightPlayer 打开」的临时文件立即播放，不污染永久媒体库。

### 🎤 沉浸式本地歌词系统
- **多优先级自动匹配**：`手动关联 .lrc` → `音频内嵌歌词 (USLT / SYLT / LYRICS)` → `同目录同名 .lrc`。
- **中文老文件防乱码**：自动识别 `UTF-8`、`UTF-8 BOM`、`UTF-16` 与 `GBK / GB18030`，同时兼容双语翻译行与多时间戳。
- **60Hz 丝滑滚词**：GPU 合成级柔和上下滚动，支持点击任意歌词跳转、`-0.5s / +0.5s` 时间轴微调单曲记忆，以及列表页底栏单行实时词条。

### 🎬 视频双态舞台 & 有效首帧封面
- **自动有效首帧封面**：后台自动跳过片头黑屏、白屏与纯色过渡，提取视频中**第一个带有图案纹理的有效帧**作为高清封面并持久化缓存。
- **幻灯片全屏 & 跨页画中画**：
  - 支持 `F` / 双击进入真全屏沉浸播放，鼠标静止 2 秒自动隐去顶栏、底栏、右上角按钮与指针；
  - 看视频时切回「文件夹」或「音乐」页，画面自动缩到左下角化作应用内画中画继续播放不断流；
  - 支持 `.srt` / `.vtt` 外挂字幕（含 GBK 自动转码）、`0.5x–2.0x` 倍速与长视频断点续播。
- **置顶迷你小窗（Compact Overlay）**：可随时缩成始终置顶的轻量玻璃微窗，自由拖拽并自动记住上次摆放位置。

### 🎨 三模式背景工作室 & 超级调色盘
1. **纯色主题**（网易云音乐风）：克制利落的深浅纯色底布，配多款精选强调色块。
2. **弥散色主题**（Gemini 流光风）：五团冷暖交织的动态弥散极光，也可切为「跟随专辑封面取色」。
3. **自定义模式 · 超级调色盘**（参考 QQNT）：
   - 自由调制「背景底色 / 流光副色 / 交互强调色」，支持 2D 饱和度-明度画板、色相条、HEX 直输与 8 套精选方案；
   - **支持上传本地图片作背景壁纸**，自动提取图片主色调同步全套界面主题色，并可手动调节背景模糊度与遮罩对比度。

### 🎛️ 桌面端顺手细节
- **5 段 Web Audio 均衡器（EQ）**：内置「原声 / 低音增强 / 人声清晰 / 影院空间 / 深夜轻听」及手动频段微调。
- **完整右键菜单 & 进度条悬停预览**：右键即可下一首播放、加入队列、添加到指定歌单、关联 `.lrc` 歌词；鼠标滑过进度条实时气泡预览时间点，拖动进度条松手才跳转。
- **Windows SMTC 联动**：原生支持键盘物理多媒体键与系统音量浮窗切歌。

---

## 🛠️ 技术架构与扩展规划

- **桌面容器**：Electron（`contextIsolation: true` + `nodeIntegration: false` + 类型化 `preload`）
- **前端界面**：React 18 + TypeScript + Vite + 原生 CSS Liquid Glass Tokens
- **本地流媒体协议**：自定义 `lp-media://` 协议完整实现 HTTP `206 Partial Content` 分片流式读取
- **可替换播放引擎（`IPlaybackEngine`）**：
  - **V1.0**：内置轻量 `Html5MediaEngine`，零额外二进制依赖，覆盖日常高频格式（`MP3` / `FLAC` / `WAV` / `M4A` / `AAC` / `OGG` / `OPUS` + `MP4` / `WebM` / `MOV`）。
  - **V2 规划**：已预留标准引擎接口，后续可直接接入 `libmpv` / `FFmpeg` 无缝扩展 `MKV`、`HEVC (H.265)`、多音轨与 `ASS` 特效字幕。

更多详细设计可查看：
- 产品需求文档：[docs/PRD.md](./docs/PRD.md)
- 技术架构文档：[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)

---

## ⌨️ 常用快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `Space` | 播放 / 暂停 |
| `←` / `→` | 快退 / 快进 5 秒 |
| `↑` / `↓` | 音量 ±5% |
| `M` | 静音开关 |
| `F` / `F11` | 视频全屏 / 全局沉浸全屏开关 |
| `L` | 切换歌词显示 |
| `Ctrl + F` | 聚焦顶部全局搜索框 |
| `Esc` | 逐层退回菜单 / 队列 / 全屏 / 迷你窗 / 搜索与次级页面 |

---

## 🚀 安装与本地开发

### 直接安装（Windows）
在构建输出目录 `release/` 下运行 **Inno Setup 6 Modern 中文安装向导**，默认安装至 `%LOCALAPPDATA%\Programs\LightPlayer`（附带 `SHA256SUMS.txt` 校验文件）：
```text
LightPlayer-1.0.0-win-x64-Setup.exe
SHA256SUMS.txt
```
安装向导支持一键创建桌面快捷方式，并可选注册常见音视频格式的 Windows「打开方式」关联。

### 从源码运行与打包
前置要求：Node.js 20/22 LTS（如需打安装包需本机安装 Inno Setup 6）。

```bash
# 安装依赖
npm install

# 开发模式（Vite 热更新 + Electron）
npm run dev

# 生产构建并启动
npm start

# 打包为免安装目录与 Inno Setup 安装程序
npm run build:installer
```
