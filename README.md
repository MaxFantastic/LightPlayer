# LightPlayer

一款面向 Windows 桌面的轻量级本地音视频一体化播放器，融合 **Win10 Groove 音乐** 的清晰空间布局骨架与 **iOS Liquid Glass** 液态玻璃视觉质感。

## 核心特性规划（V1.0）
- **文件夹是一等公民**：原生支持多本地根目录、后台增量扫描、真实目录树与面包屑导航、一键展平子目录、整夹连播与常用目录置顶，拖入临时文件直接播放且不污染媒体库。
- **完整本地歌词系统**：按「内嵌歌词 → 同目录同名 `.lrc` → 手动拖入关联」自动匹配，支持 UTF-8 / GBK / GB18030 自动识别防乱码、双语翻译行排版、点击跳转及单曲时间轴微调记忆。
- **音视频统一沉浸舞台**：
  - 播放音乐时提取封面主色生成柔和动态环境光；
  - 播放视频时控制栏悬浮于画面上方实现真实透射折射，切回侧边栏浏览时自动缩为左下角应用内画中画不断流；
  - 支持常见轻量格式（MP3 / FLAC / WAV / M4A / OGG / OPUS + MP4 / WebM / MOV）与外挂 `.vtt` / `.srt` 字幕。
- **可替换播放引擎架构**：V1 基于 Electron + `Html5MediaEngine` 保持轻量稳健，V2 预留 `IPlaybackEngine` 接口以接入 `libmpv` / `FFmpeg` 支持 MKV、HEVC、多音轨与 ASS 复杂字幕。

## 项目文档
- 产品需求文档：[docs/PRD.md](./docs/PRD.md)
- 技术架构文档：[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)

## 当前状态
- `V1.0` 产品需求与技术架构基线已完成，准备进入 **M0（Electron + Vite 脚手架与 `lp-media://` Range 流媒体协议验证）** 阶段。
