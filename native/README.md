# 原生开发版

Rust + Bevy 0.18.1，macOS 原生窗口。当前使用 Apple Silicon 构建；没有浏览器或 WebView。

从仓库根目录运行 `./run-native.command`。脚本会增量编译 release 版本、更新并签名 `native/bundle/Lazy Starcraft.app`，再启动应用，避免误开旧二进制。首次构建需要 Rust、Xcode Command Line Tools 和网络；后续复用 Cargo 缓存。

开发期间所有声音强制关闭，包括 release 性能构建。`sound::DEVELOPMENT_MUTED` 禁用整个 Bevy 音频插件和播放系统，总音量为 0；按钮、M 快捷键及旧存档不可解除。保留音频源码供后续正式音频开发，当前不得启用。

`1/2/3` 选择军团，`A/D/F` 后点击目标，`Esc` 或右键取消。`Tab` 切换宏观并冻结模拟；宏观可以规划区域目标。`Q/E/R` 使用指挥官技能。点击建筑图标后手动选址，点击已建建筑管理升级。方向键、拖动和滚轮控制视野，小地图可以选目标。军团管理和科技按需打开。

原生存档位于 `~/Library/Application Support/LazyStarcraft/native-v1.json`，每四秒及正常关闭窗口前自动保存。原生存档独立于旧浏览器原型，没有迁移浏览器进度。`--fresh-session` 跳过原生存档读写；`--capture` 启动六秒后保存画面，`F12` 手动保存画面，位置为同一应用目录下的 `captures/native-window.png`。

当前模拟使用固定步长和 Rust 数据结构，渲染及 UI 使用 Bevy ECS；没有宣称战斗已并行化。详见 [核验记录](verification/README.md)。

代码核验：`cargo test --manifest-path native/Cargo.toml --bin lazy-starcraft`。编译后的 `native/target/release/lazy-starcraft --benchmark` 运行 180 秒纯模拟，增加 `--raids` 保留敌方袭击。该指标不代表窗口帧率。
