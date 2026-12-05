# 原生开发版

Rust + Bevy 0.18.1，macOS 原生窗口。当前使用 Apple Silicon 构建；没有浏览器或 WebView。

从仓库根目录运行 `./run-native.command`。脚本会增量编译 release 版本、更新并签名 `native/bundle/Lazy Starcraft.app`，再后台启动应用，避免误开旧二进制。首次构建需要 Rust、Xcode Command Line Tools 和网络；后续复用 Cargo 缓存。

开发启动不抢焦点、不主动切换桌面：启动器使用 `open -g`，窗口初始不聚焦，macOS 事件循环不强制激活应用。Bevy 0.18.1 未开放该设置，最小补丁保存在 `vendor/bevy_winit`，原因和上游版本见 `vendor/README.md`。用户可自行点击窗口进入游戏。最小支持窗口为 1000×640。

开发期间所有声音强制关闭，包括 release 性能构建。`sound::DEVELOPMENT_MUTED` 禁用整个 Bevy 音频插件和播放系统，总音量为 0；按钮、M 快捷键及旧存档不可解除。保留音频源码供后续正式音频开发，当前不得启用。

`1/2/3` 选择军团，`A/D/F` 后点击目标，`Esc` 或右键取消。`Tab` 切换宏观并冻结模拟；宏观可以规划区域目标。`Q/E/R` 使用指挥官技能。点击建筑图标后手动选址，点击已建建筑管理升级。方向键、拖动和滚轮控制视野，小地图可以选目标。军团管理和科技按需打开。

原生存档位于 `~/Library/Application Support/LazyStarcraft/native-v1.json`，每四秒及正常关闭窗口前自动保存。原生存档独立于旧浏览器原型，没有迁移浏览器进度。`--fresh-session` 跳过原生存档读写；`--capture` 启动六秒后保存画面，`F12` 手动保存画面，位置为同一应用目录下的 `captures/native-window.png`。

当前模拟使用固定步长和 Rust 数据结构，渲染及 UI 使用 Bevy ECS；没有宣称战斗已并行化。详见 [核验记录](verification/README.md)。

代码核验：`cargo test --manifest-path native/Cargo.toml --bin lazy-starcraft`。编译后的 `native/target/release/lazy-starcraft --benchmark` 运行 180 秒纯模拟，增加 `--raids` 保留敌方袭击。该指标不代表窗口帧率。

动态验收使用 `--review=motion`、`--review=heroes`、`--review=production`、`--review=ui --window=1000x640`。这些独立场景不读写玩家存档，使用隐藏窗口和真实渲染器，每秒最多采集 12 帧并保存对应时间与状态，结束后自动退出；原始帧位于 Application Support 的 `captures/场景-时间戳/`。`ui` 场景向真实 Bevy 按钮组件注入 Interaction 并经过正常处理系统，属于集成检查，不等于操作系统鼠标检查。`--review=launch` 单独检查普通可见窗口的被动启动，六秒录制后退出。

普通游戏可加 `--record --record-seconds=60` 录制，不自动退出；录制并不会允许声音。记录按实际帧间隔编码，见 `verification/*.mp4` 和连续帧图。
