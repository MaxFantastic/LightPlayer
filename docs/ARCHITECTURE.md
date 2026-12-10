# LightPlayer 技术架构文档（ARCHITECTURE）

**文档版本：** V1.0（初始基线）  
**创建日期：** 2026-12-10  
**对应需求：** [PRD.md](./PRD.md)

---

## 1. 技术选型与前置环境

### 1.1 整体技术栈（方案 A：Electron 桌面客户端）
| 层级 | 选型方案 | 选型理由 |
| :--- | :--- | :--- |
| **桌面容器层** | **Electron（最新稳定 LTS）** | Chromium 原生支持高质量 `backdrop-filter`、SVG 光学滤镜与 CSS 合成层动效；Node.js 主进程可直接扫盘、读二进制音频标签与流式传输本地大文件；二期接入 `libmpv` 生态最成熟。 |
| **安全隔离层** | `contextIsolation: true` + `nodeIntegration: false` + 类型化 `preload.ts` | 遵循 Electron 安全最佳实践，渲染进程不直接暴露 Node API，通过受控 IPC 通道访问本地文件与缓存。 |
| **前端视图层** *(推荐)* | **Vite + React 18 + TypeScript + 原生 CSS（Design Tokens）** | 界面状态联动复杂（悬浮控台 × 音视频双态 × 画中画 × 歌词联动 × 队列抽屉），组件化状态管理最稳；手写原生 CSS Tokens 精确控制 Liquid Glass 玻璃质感与动效，**不引入 AntD/MUI 等重型组件库**以防破坏视觉风格。*(注：若偏好零框架纯 Vanilla JS 模块化，状态机与 `IPlaybackEngine` 接口同样可直接复用。)* |
| **媒体元数据解析** | `music-metadata` | 主进程直接解析 MP3/FLAC/OGG/M4A 标题、歌手、专辑、内嵌封面及 `USLT`/`SYLT`/`LYRICS` 内嵌歌词。 |
| **歌词编码处理** | `chardet`（或轻量 BOM/UTF-8 校验） + `iconv-lite` | 自动识别 `UTF-8` / `GBK` / `GB18030` / `UTF-16`，避免 Windows 本地 `.lrc` 中文乱码。 |
| **本地持久化** | 结构化 JSON（原子写入） + 独立封面/缩略图磁盘缓存目录 | 零原生 C++ 编译依赖（如 `better-sqlite3` 易在 Electron ABI 升级时踩坑），V1 规模（万级以内文件）内存索引 + 原子 JSON 足够快且易维护升级。 |
| **打包与分发** | `electron-builder`（NSIS 安装包 + 绿色免安装版） | 生成标准 Windows `.exe` 安装器与便携版。 |

### 1.2 本机环境现状检查与前置步骤（Step 0）
> **实测状态（2026-12-10）：**
> - `git`：已安装（`git version 2.56.1.windows.1`）。
> - `node` / `npm`：**当前系统未检测到 Node.js 与 npm**（PATH 及常见默认安装路径均无）。
>
> **M0 开发前前置动作：** 需先在本机安装 **Node.js LTS（推荐 v20.x 或 v22.x LTS）** 并确认 `node -v` 与 `npm -v` 正常输出后，再初始化 `package.json` 与 Electron 脚手架。

---

## 2. 核心架构设计与关键避坑点

### 2.1 整体进程架构

```text
+-------------------------------------------------------------------+
|                     Electron Main Process (Node.js)               |
|  - WindowManager (无边框主窗 / 置顶迷你小窗 / 状态记忆)            |
|  - MediaProtocol (`lp-media://` HTTP 206 Range 流式读取本地文件)   |
|  - LibraryScanner (后台增量扫盘 + music-metadata 解析 + 封面去重)  |
|  - LyricsResolver (内嵌歌词 / 同名 .lrc / 手动关联 + 编码转换)     |
|  - StoreService (原子 JSON 读写 + Schema 迁移)                   |
+-------------------------------+-----------------------------------+
                                | contextBridge (preload.ts)
+-------------------------------v-----------------------------------+
|                   Electron Renderer Process (Vite UI)             |
|  - AppStore (播放队列、当前媒体、画中画状态、主题/玻璃配置)        |
|  - PlaybackController (调度 IPlaybackEngine + MediaSession SMTC)  |
|  - IPlaybackEngine  --->  [V1] Html5MediaEngine (<audio>/<video>) |
|                     --->  [V2] MpvMediaEngine (未来插件化扩展)     |
|  - Liquid Glass UI (动态环境光画布 / 悬浮侧栏 / 舞台 / 玻璃底栏)   |
+-------------------------------------------------------------------+
```

### 2.2 关键设计一：播放引擎抽象层 (`IPlaybackEngine`)
为确保 V2 扩展 `libmpv` 时 **UI、队列、歌词同步、断点续播逻辑零重写**，渲染进程不直接操作 `<video>`/`<audio>` DOM，而是统一通过接口驱动：

```ts
export type MediaKind = 'audio' | 'video';

export interface PlaybackCapabilities {
  supportsSubtitles: boolean;
  supportsMultipleAudioTracks: boolean;
  supportedExtensions: string[];
}

export interface SubtitleTrack {
  id: string;
  label: string;
  srcUrl: string; // lp-media:// or blob:
  lang?: string;
}

export interface IPlaybackEngine {
  readonly name: string;
  getCapabilities(): PlaybackCapabilities;

  load(source: { url: string; kind: MediaKind; startAtSec?: number }): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(timeSec: number): void;
  setVolume(volume01: number): void;
  setMuted(muted: boolean): void;
  setPlaybackRate(rate: number): void;

  // 视频画布挂载（主舞台 <-> 应用内画中画无缝切换时重新挂载容器，不断流）
  attachVideoHost(container: HTMLElement | null): void;
  setSubtitleTrack(track: SubtitleTrack | null): void;

  on(event: 'timeupdate' | 'durationchange' | 'ended' | 'playing' | 'pause' | 'error', cb: (payload?: unknown) => void): () => void;
  destroy(): void;
}
```
- **V1 `Html5MediaEngine`**：内部长期持有单个 `<video>`（或按媒体切换复用实例），当视频在「正在播放全舞台」和「左下角应用内画中画」之间切换时，**只移动/重挂载同一个 DOM 元素而不重新 `load()`**，保证零卡顿不断流。
- **V2 `MpvMediaEngine`**：实现同一套 `IPlaybackEngine`，通过 IPC 操控主进程 `mpv` 子进程及渲染画面。

### 2.3 关键设计二：自定义本地流媒体协议 `lp-media://`（核心避坑）
在 Electron 中直接用 `file://` 读取本地音视频存在两大致命问题：沙箱权限限制，以及部分情况下自定义协议若不支持字节范围请求（Range Request），拖动几百 MB 的 MP4/FLAC 进度条会导致直接无法 Seek 或瞬间读取整个文件卡死。

**解决方案：** 在主进程使用 `protocol.handle('lp-media', ...)` 注册自定义流协议，**完整实现 HTTP `Range` 分片响应**：
1. 接收请求 URL（如 `lp-media://stream?path=<encodedPath>` 或封面缓存 `lp-media://cache/<hash>.jpg`）。
2. **安全校验**：仅允许访问用户已授权添加的根目录内的文件、用户通过文件对话框/拖放显式打开的临时白名单路径、以及应用自身的缓存目录；拦截 `..` 路径穿越。
3. **Range 响应**：
   - 使用 `fs.stat` 获取文件大小 `totalSize`；
   - 若请求头含 `Range: bytes=start-end`，返回 `206 Partial Content`，附带 `Accept-Ranges: bytes`、`Content-Range: bytes start-end/totalSize`、`Content-Length` 与正确的 MIME Type，通过 `fs.createReadStream(filePath, { start, end })` 流式返回；
   - 若无 `Range` 头，返回 `200 OK` 与 `Accept-Ranges: bytes` 流。

### 2.4 关键设计三：媒体扫描与封面/缩略图缓存管线
1. **秒开索引**：启动后立即读取 `userData/library-index.json` 渲染界面，不阻塞首屏。
2. **增量扫描**：后台低优先级遍历已配置的文件夹树，对比每个文件的 `mtimeMs` 和 `size`：
   - 未变化 → 直接复用旧记录；
   - 新增/变更 → 读取 `music-metadata`（音频）或基础文件信息（视频）；
   - 已删除 → 从索引中清理（但保留用户歌单/收藏的失效标记或容错提示）。
3. **封面磁盘去重缓存**：
   - 解析到内嵌封面二进制数据时，计算内容 SHA-1/MD5 哈希，以 `userData/cache/covers/<hash>.<ext>` 落盘去重；
   - 若同一文件夹没有内嵌封面但存在 `cover.jpg` / `folder.jpg` / `front.png`，自动关联为目录/专辑封面；
   - 索引 JSON 中仅保存轻量路径 `coverHash`，绝不把几十 MB 的 Base64 塞进 JSON 或内存。
4. **视频缩略图懒生成**：在视频列表滚动进入视口时再按需抽取首帧/10% 处缩略图并缓存至 `userData/cache/thumbs/`。

### 2.5 关键设计四：动态取色与 Liquid Glass 性能护栏
- **封面动态环境光**：前端使用隐藏小型 `<canvas>`（如 `32×32` 缩采样）从当前封面图提取 2–3 个和谐主色与辅色，平滑插值过渡到全局 CSS 变量 `--ambient-1`、`--ambient-2`、`--ambient-3`。
- **Liquid Glass 分层控制**：
  - 严格限制同一屏幕区域内 `backdrop-filter: blur(...)` 的叠加层数（同一像素最多 2 层玻璃叠层，避免 GPU 合成爆掉）；
  - 动画只触碰 `transform` 与 `opacity`；
  - 在设置中提供「标准 Liquid Glass」与「轻量毛玻璃（降低模糊半径与动态光晕频率）」两档。

### 2.6 Windows 系统集成（SMTC 与迷你小窗）
- **SMTC 多媒体键**：通过标准 `navigator.mediaSession` 写入当前 `MediaMetadata`（歌名、歌手、专辑、封面图路径）并绑定 `play`、`pause`、`previoustrack`、`nexttrack`、`seekto` 回调，Electron/Chromium 会自动对接 Windows 10/11 系统级媒体控制面板。
- **置顶迷你小窗**：支持两种简洁实现之一（V1 推荐复用独立紧凑模式或轻量 `BrowserWindow` 副窗并与主进程同步播放状态；若主窗直接切换尺寸且保留单一播放实例，则音视频切换最不断流——具体可在 M4 验证哪种交互最稳）。

---

## 3. 项目目录结构规划

```text
d:\MP3player\
├── docs\
│   ├── PRD.md                    # 产品需求文档
│   └── ARCHITECTURE.md           # 技术架构文档
├── electron\
│   ├── main.ts                   # Electron 入口、生命周期与窗口管理
│   ├── preload.ts                # 安全 contextBridge 暴露 API
│   ├── protocol\
│   │   └── mediaProtocol.ts      # lp-media:// Range 流媒体协议与白名单校验
│   ├── services\
│   │   ├── libraryScanner.ts     # 文件夹树构建、增量扫盘、封面哈希缓存
│   │   ├── lyricsResolver.ts     # 内嵌歌词提取、同名/关联 .lrc 查找与编码转换
│   │   ├── subtitleService.ts    # .srt -> .vtt 转换与 UTF-8/GBK 编码适配
│   │   └── storeService.ts       # JSON 持久化、原子写入与版本迁移
│   └── ipc\
│       └── registerHandlers.ts   # 统一注册所有 IPC 通道
├── src\
│   ├── main.tsx                  # 前端入口
│   ├── App.tsx                   # 整体 Groove 空间框架 + 悬浮画中画容器
│   ├── styles\
│   │   ├── tokens.css            # Liquid Glass 变量、同心圆角、深/浅主题 tokens
│   │   ├── glass.css             # 玻璃材质工具类（高光描边、内发光、折射背景）
│   │   └── animations.css        # 弹性过渡、渐隐、环境光呼吸动画
│   ├── engine\
│   │   ├── IPlaybackEngine.ts    # 播放引擎抽象接口（为 V2 mpv 留口）
│   │   ├── Html5MediaEngine.ts   # V1 原生音视频引擎实现
│   │   ├── colorExtractor.ts     # 封面动态氛围取色
│   │   └── lrcParser.ts          # LRC 时间戳解析（含多时间戳与双语翻译行）
│   ├── state\
│   │   └── playerStore.ts        # 播放状态、队列、文件夹视图状态、歌词偏移
│   ├── components\
│   │   ├── TitleBar.tsx          # 无边框标题栏与窗口控制
│   │   ├── Sidebar.tsx           # 悬浮液态玻璃侧边栏（含折叠态）
│   │   ├── TransportBar.tsx      # 底部悬浮玻璃播放控台（音乐/视频自适应）
│   │   ├── QueueDrawer.tsx       # 右侧滑出播放队列面板
│   │   └── MiniPipOverlay.tsx    # 应用内左下角悬浮视频画中画
│   └── views\
│       ├── HomeView.tsx          # 最近播放 / 继续观看 / 置顶目录
│       ├── MusicView.tsx         # 音乐库（全部/专辑/歌手）
│       ├── VideoView.tsx         # 视频库（网格/列表 + 断点标识）
│       ├── FoldersView.tsx       # 文件夹一等公民视图（树形/面包屑/展平/过滤）
│       ├── PlaylistsView.tsx     # 自定义歌单/片单
│       ├── NowPlayingView.tsx    # 沉浸舞台（纯封面 / 封面+歌词 / 全屏视频）
│       └── SettingsView.tsx      # 主题、玻璃性能、目录管理、缓存清理
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## 4. IPC 通信契约（Main ↔ Renderer）

所有通道通过 `preload.ts` 暴露为 `window.lightPlayer` 命名空间下的强类型方法：

| 模块 | Channel | 方向 | 说明 |
| :--- | :--- | :--- | :--- |
| **文件与目录** | `dialog:openFiles` | Renderer → Main | 打开文件选择器，返回合规文件列表并加入临时播放白名单 |
| | `dialog:addFolder` | Renderer → Main | 选择本地文件夹加入媒体库根目录 |
| | `shell:revealInExplorer` | Renderer → Main | 在 Windows 资源管理器中定位选中文件/文件夹 |
| **媒体库与目录** | `library:getSnapshot` | Renderer → Main | 读取当前缓存索引与根目录列表 |
| | `library:scan` | Renderer → Main | 触发全量或指定目录增量扫描 |
| | `library:onScanProgress` | Main → Renderer | 推送后台扫描进度与完成后的增量更新 |
| | `folder:listEntries` | Renderer → Main | 按指定目录（及 `flatten` 参数）返回子目录与媒体项 |
| **歌词与字幕** | `lyrics:resolve` | Renderer → Main | 按优先级（内嵌 → 同名 `.lrc` → 手动绑定）返回解码后文本 |
| | `lyrics:bindFile` | Renderer → Main | 手动选择/拖入 `.lrc` 绑定到指定曲目 ID |
| | `subtitle:load` | Renderer → Main | 读取外挂 `.srt`/`.vtt` 并统一转为浏览器可用 VTT 内容 |
| **持久化数据** | `store:getSettings` / `store:saveSettings` | 双向 | 读写主题、玻璃性能档位、置顶文件夹等设置 |
| | `store:savePlaylists` / `store:saveState` | Renderer → Main | 保存歌单、收藏、单曲歌词偏移、视频断点秒数 |
| **窗口控制** | `window:control` | Renderer → Main | `minimize` / `maximize` / `close` / `toggleAlwaysOnTop` / `setCompactMode` |

---

## 5. 本地持久化数据模型（JSON Schema 规划）

统一存放在 Electron `app.getPath('userData')` 下，每个文件均包含 `schemaVersion: 1`：

1. **`settings.json`**：
   - `theme`: `'dark' | 'light' | 'system'`
   - `glassMode`: `'liquid' | 'lite'`
   - `libraryRoots`: `{ id: string; path: string; label: string; pinned?: boolean }[]`
   - `sidebarCollapsed`: `boolean`
   - `showMiniLyricsInBar`: `boolean`
2. **`library-index.json`**：
   - `tracks`: `{ id, path, kind: 'audio'|'video', fileName, dirPath, size, mtimeMs, durationSec, title, artist, album, trackNo, coverHash, hasEmbeddedLyrics, videoMeta?: { width, height } }[]`
3. **`playback-state.json`**：
   - `recentIds`: `string[]`
   - `favorites`: `string[]`
   - `resumePositions`: `Record<string, number>`（视频/长音频断点秒数）
   - `lyricOffsetsMs`: `Record<string, number>`（单曲歌词时间轴微调）
   - `customLyricBindings`: `Record<string, string>`（`trackId -> lrcPath`）
   - `lastVolume`, `lastMuted`, `repeatMode`, `shuffle`
4. **`playlists.json`**：
   - `playlists`: `{ id, name, itemIds: string[], createdAt, updatedAt }[]`

---

## 6. 里程碑开发路线图（M0 → M5 + V2）

### Step 0：环境就绪
- 安装 Node.js LTS（v20 或 v22），确认 `node`、`npm` 可用。

### M0：Electron + Vite 骨架与底层流协议验证
- **目标**：搭建 Electron + Vite + React + TS + `preload` 安全架构；跑通无边框窗口与 `lp-media://` HTTP 206 Range 流媒体协议。
- **验收标准**：拖入一个 500MB+ 的本地 MP4 和一个 FLAC 音频，进度条任意拖拽秒级响应，DevTools 无报错与安全警告。

### M1：Liquid Glass 视觉骨架 + 单文件播放 Demo
- **目标**：落成 `tokens.css` / `glass.css`、悬浮玻璃侧边栏、底部悬浮控台、动态封面取色环境光画布、基础 `Html5MediaEngine` 播放与队列。
- **验收标准**：深浅主题切换自然，玻璃边缘高光与动态氛围底光质感还原到位，能流畅播放拖入的本地音视频。

### M2：文件夹管理（P0）与媒体库扫描
- **目标**：实现多目录管理、后台增量扫描、封面哈希去重缓存、`FoldersView`（真实目录树 + 面包屑 + 展平切换 + 目录整夹连播 + 置顶目录）及首页「最近播放」。
- **验收标准**：数千首混杂无标签的本地文件夹秒级开屏与流畅浏览；支持目录一键播放与资源管理器定位。

### M3：沉浸式歌词系统（P0）
- **目标**：实现 `lyricsResolver`（内嵌 → 同名 `.lrc` → 手动关联 + 中文编码识别）与 `lrcParser`（双语行、多时间戳）、正在播放页「封面/歌词」分栏、点击跳转、`-0.5s/+0.5s` 微调持久化和底部轻量单行词条。
- **验收标准**：GBK 与 UTF-8 `.lrc` 均无乱码；滚动同步准确、点击跳转平滑、微调偏移重启后保留。

### M4：视频沉浸态、画中画、字幕与 Windows 集成
- **目标**：实现视频全画布 2 秒自动隐栏、切出页面自动左下角应用内玻璃画中画、`.srt`/`.vtt` 外挂字幕、长视频断点续播、全局快捷键、Windows SMTC 多媒体键联动、置顶迷你小窗（Compact Overlay）。
- **验收标准**：播放视频切去逛文件夹时画面不断流、声音不断；键盘多媒体键可正常切歌暂停。

### M5：打包分发与全量回归测试
- **目标**：完善异常文件容错、设置页与缓存清理、轻量玻璃模式、使用 `electron-builder` 输出 Windows 安装包与便携版并实机回归测试。

### V2（后期扩展）：重度视频引擎
- 实现 `MpvMediaEngine` 替换/补充 `Html5MediaEngine`，无缝补齐 MKV、HEVC(H.265)、多音轨、ASS 复杂字幕与系统默认关联。
