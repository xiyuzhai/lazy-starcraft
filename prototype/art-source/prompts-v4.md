# V4 地形生成记录

生成方式：内置 imagegen。森林地图以 V3 森林地形为参考重构；火山地图以最终 V4 森林地图为参考，保留地形几何。没有使用游戏原始美术资源。

## 森林地形

Use case: precise-object-edit. Asset type: production playable RTS terrain, no interface. Image 1 is the previous terrain layer; keep its orthographic high-angle camera, consistent upper-left lighting, restrained StarCraft Remastered-like pre-rendered materials and fine game-scale texture, but REBUILD the map layout so it looks authored rather than an empty rectangle. 1536x1024 landscape. This image corresponds to a 960x640 game world: multiply ALL coordinates below by 1.6 for image pixels. A colony clearing in the left third: flat buildable stone/soil inside x=75..380, y=155..550; a blue crystal mineral crescent along x=35..85, y=200..465. Three connected eastern clearings, flat ground centered (715,180),(795,365),(655,510), radius about75 world units; no alien buildings baked in. CRITICAL central terrain geometry: one substantial irregular mossy raised stone plateau has its entire footprint inside rectangle x=435..560,y=115..280; a second substantial raised plateau entirely inside x=440..565,y=400..565. These two landforms have clear cliff fronts, top surfaces, vegetation on top and natural shadow, they are actual landforms rather than loose isolated boulders. Keep the wide middle passage between y=290..390 OPEN across the entire map. Also provide an OPEN northern flanking path above the upper plateau at y=80..105 and an OPEN southern path below the lower plateau at y=575..605, connecting west and east. Broader map boundary has varied stepped cliffs and evergreen forest at the corners, a few ferns and moss patches, and uneven blends of stone and dirt; no uniform ring border and no empty flat rectangle. Fine earth roads link colony mineral clearing, middle choke and all three eastern clearings. Break up large empty ground with quiet darker rock strata, sparse grasses and subtle tire scuffs, NOT repetitive noisy texture or random decorative debris. No structures, units, people, three repeated rock piles, water, artificial bridges, labels, text, grid, vignette or UI. Physical gameplay geography, cohesive professional RTS map, understated lighting, high readability. Keep every specified traversable corridor clear and every specified buildable area flat.

输出：`dist/assets/terrain-verdant-v4.png`，1536 × 1024。

注意：生成图的实际高地位置与提示词的指定坐标不同。实现按最终图片描出碰撞多边形，并调整建筑位置；没有直接采用提示词坐标作为通行数据。

## 火山地形

Use case: precise-object-edit. Production RTS terrain bitmap. Repaint the supplied 1536x1024 playable forest battlefield as a volcanic badlands biome, preserving EXACT camera, ALL elevation silhouettes and their pixel positions, clearings, roads and traversable corridors. The two central large plateaus must have the identical shapes and footprints. Replace moss with worn charcoal basalt and muted iron-red dust, evergreen boundary vegetation with dark sparse mineral spires, blue crystals at the left with restrained amber crystals in the same places. Keep understated upper-left lighting, material texture and true rock volume like a professionally authored late-1990s pre-rendered RTS battlefield. The floor stays walkable throughout the existing clearings and three connecting paths. No lava rivers or new obstacles; no structures, units, grids, text, HUD, decorative icons or vignette. No orange color wash: basalt stays dark desaturated gray, dust accents reddish brown, a few tiny warm fissures limited to unwalkable outer cliffs.

输出：`dist/assets/terrain-ember-v4.png`，1536 × 1024。

## 接入

两个场景共享实际地形轮廓。取消 V3 的三块重复岩石实体；高地作为地形障碍参与路径和视线判断。建筑和单位继续使用 V3 图集，底部头像和技能沿用 V2 图集。
