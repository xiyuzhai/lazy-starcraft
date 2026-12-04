# SC1 碰撞尺寸依据

数据来自 BWAPI 的 [UnitType.cpp](https://github.com/bwapi/bwapi/blob/main/bwapi/BWAPILIB/Source/UnitType.cpp)，本轮读取的源文件 blob SHA 为 `84d7ca243364ce5728c2b98d5dbcdf5c75d71aa5`（这是文件 blob，不是仓库 commit）。[UnitType API](https://bwapi.github.io/class_b_w_a_p_i_1_1_unit_type.html)分别定义建造格、左右上下边界及宽高。

原始 left/up/right/down 是包含端点的像素距离，因此宽度 = left + right + 1，高度 = up + down + 1。实现统一转换成右下开放的矩形。世界像素按 1:1 使用这些实体尺寸，图像宽度、建造网格和实体碰撞分别设置。

| 原型实体 | 对照 SC1 单位 | left/up/right/down | 实体宽×高 | 建造格 |
| --- | --- | --- | --- | --- |
| 普通枪兵 | Terran Marine | 8 / 9 / 8 / 10 | 17×20 | — |
| 工人 | Terran SCV | 11 / 11 / 11 / 11 | 23×23 | — |
| 原始兽群 | Zerg Zergling | 8 / 4 / 7 / 11 | 16×16 | — |
| 指挥中心 | Terran Command Center | 58 / 41 / 58 / 41 | 117×83 | 4×3 |
| 兵营 | Terran Barracks | 48 / 40 / 56 / 32 | 105×73 | 4×3 |
| 哨戒塔 | Terran Missile Turret | 16 / 32 / 16 / 16 | 33×49 | 2×2 |
| 采矿站 | Terran Refinery | 56 / 32 / 56 / 31 | 113×64 | 4×2 |
| 离子塔 | Protoss Photon Cannon | 20 / 16 / 20 / 16 | 41×33 | 2×2 |
| 巢穴 | Zerg Hatchery | 49 / 32 / 49 / 32 | 99×65 | 4×3 |

采矿站、离子塔和敌方原住民是原型中的对应物，不宣称拥有原作单位的完整机制。三个自创英雄目前用 23×23 的实体尺寸，这是选用的原型参数，不是“SC1 英雄标准尺寸”。

代码见 `prototype/dist/geometry.js` 与 `terrain.js`。建造格 32 像素，细寻路格 8 像素。寻路对建筑矩形与地形轮廓按单位体积扩张，实体之间先用空间索引筛选，再做矩形碰撞；寻路搜索分帧执行。待机迟滞、转速和拥堵策略是本项目实现，不能以尺寸参考代替对原作完整寻路的复刻。
