# Lazy Starcraft

以永久征服和持续积累为长期目标的低操作 PVE 游戏。玩家是指挥官，通过军团长管理多线战斗，主动参与建造、科技和支援技能。宏观参考《Lazy Galaxy》和《星际争霸 2》战役；2D 美术、比例和战场关系向《星际争霸 1》靠拢。

当前原型包含 2 颗星球、4 块大陆、12 个定居点。V6 加入手动建筑选址、无归属的订单生产、三名唯一英雄、不同军团策略、带目标的命令、宏观暂停和 3072×2048 战场。

## 运行

当前开发入口为本地 Rust / Bevy 原生版：运行 `./run-native.command`，打开 `native/bundle/Lazy Starcraft.app`。开发期间全部声音强制为 0，音量按钮和旧存档不能解除。构建、操作和独立存档说明见 [原生开发版](native/README.md)，当前限制见 [原生核验记录](native/verification/README.md)。

以下是保留的 V6 网页原型运行说明，不再作为当前交付入口：

需要 Node.js，无第三方依赖。

```sh
cd prototype
npm start
```

打开 <http://127.0.0.1:4317/>。`Tab` 打开宏观地图，`1/2/3` 选军团，`A` 后点击区域规划进攻，再 `Tab` 返回战场；战场内的命令可以在主地图或小地图选点。选择建筑后在地图放置。旧版音频入口同样已强制静音。

进度保存在当前浏览器，旧存档保留并迁移。宏观和手动暂停都会停止模拟；以暂停状态退出不会补算离线收益。

## 设计与落实

- [原生版落实表](docs/implementation-native.md)：本地运行、寻路修复、交互核验和仍待完成的项目。
- [近期意见落实表](docs/implementation-v6.md)：采用的最终决定、对应实现和验收状态。
- [质量标准](docs/quality-criteria.md)：从用户批评中形成的交付要求。
- [设计目标](docs/design-goals.md)、[设计方向](docs/design-outline.md)、[当前原型取舍](docs/prototype-decisions.md)。
- [世界结构](docs/world-structure.md)、[后续内容问题](docs/open-questions.md)。
- [美术方向](docs/art-direction.md)、[SC1 碰撞尺寸依据](docs/collision-reference.md)。
- [操作说明](prototype/README.md)、[V6 核验记录](prototype/verification/V6.md)。

V6 已进行隔离逻辑检查与素材静态检查。浏览器访问许可尚未恢复，新 UI、动画、音效和真实操作未完成实机验收，不把这些检查描述为 polish 完成。
