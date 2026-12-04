# V5 动作资源与生成记录

模式：内置 imagegen。所有资源已复制至仓库并接入渲染；未使用 StarCraft 原始素材。生成后的图集不能代替实机动态验收。

## infantry-actions-v5.png

保存位置：[infantry-actions-v5.png](../dist/assets/infantry-actions-v5.png)。

步兵待机与六帧步态；按实际位移驱动。末列旧开火姿势不使用。

完整提示词：

Use case: precise-object-edit. Asset type: production animated RTS infantry sprite atlas on TRUE TRANSPARENT BACKGROUND. The supplied image is a visual reference ONLY: use its charcoal metal armored human marine with red shoulder panels, enclosed helmet and compact rifle. Do not include the aliens. Generate a carefully registered 8 by 8 atlas, square 2048x2048, exactly 64 evenly spaced cells of 256x256 each, no dividers or text. Orthographic high-angle isometric RTS camera, fixed light from screen upper left, restrained late-1990s pre-rendered realistic materials. Same one soldier, identical proportions, equipment and size in every cell. Every cell's pelvis centered at x=128, feet contact baseline y=224, entire figure within x=35..221,y=40..224. Keep the camera and light fixed: only the soldier changes orientation and pose. Row directions: row1 north/back toward screen top, row2 northeast/up-right, row3 east/right, row4 southeast/down-right, row5 south/front toward screen bottom, row6 southwest/down-left, row7 west/left, row8 northwest/up-left. Column1 stationary alert with both boots planted, rifle carried ready. Columns2 through7 are SIX DISTINCT SEQUENTIAL WALK CYCLE FRAMES in that row's heading: left foot forward contact; weight down left knee bends right heel lifts; right leg passes pelvis with raised knee; right foot forward contact; weight down right knee bends left heel lifts; left leg passes pelvis with raised knee. Clear alternating leg and boot silhouette, hips supported over planted foot, torso and rifle stabilized, subtle weight shift, not six identical poses, no sliding stance. Column8 braced FIRING pose: wide planted stance, rifle firmly aimed in row direction, shoulders recoiled slightly, NO flash baked into sprite. Maintain full silhouettes with separated boots and clear knee articulation. Individual images must stay inside their cells with generous transparent margins. No cast shadow, floor, glow, blur, UI, letters, numbering, grid, duplicated unchanged frames or horizontal mirroring of lighting. This atlas will be played as an actual six-frame walk animation, so sequencing and registration matter more than decoration.

## infantry-fire-v5.png

保存位置：[infantry-fire-v5.png](../dist/assets/infantry-fire-v5.png)。

独立的架枪、枪械后坐、恢复和受击姿势。

完整提示词：

Use case: precise-object-edit. Production combat animation sprite sheet, transparent. Use the armored red/charcoal human infantry from the TOP TWO ROWS of the reference, never the aliens. Exactly EIGHT ROWS and FOUR COLUMNS, portrait 1024x2048, 32 cells. Each row is the SAME soldier in the SAME PLANTED firing stance repeated across four frames. Rows clockwise headings: N back view; NE rear three-quarter aiming upper right; E side view aiming right; SE front three-quarter aiming lower right; S front view; SW front three-quarter aiming lower left; W side view aiming left; NW rear three-quarter aiming upper left. Columns 1 calm aimed rifle, 2 rifle recoils toward shoulder and elbows flex a few pixels, 3 rifle returns forward, 4 brief hit reaction with upper torso bent slightly. CRITICAL: BOTH FEET MUST BE WIDE AND PLANTED IN EXACTLY THE SAME SPOTS ACROSS ALL FOUR COLUMNS. Never walking, never lifting a foot, no change of foot positions, body height, size or character center. The ONLY animation is upper body and gun. Consistent high-angle orthographic RTS camera and upper-left lighting. Reuse the compact chunky armor and small rifle silhouette of reference. Same object scale and ground baseline in all cells, enough transparent padding, no overlap. No muzzle flashes, drawn motion lines, floor, shadow, labels, text, border, or UI.

## infantry-death-source-v5.png

保存位置：[infantry-death-source-v5.png](../dist/assets/infantry-death-source-v5.png)。

仅使用末列八个倒地姿势；其余列因仍混入走路姿势被拒收，不用于开火。

完整提示词：

Use case: precise-object-edit. Production animated RTS infantry COMBAT sprite atlas on true transparent background. Reference is the supplied 8x8 infantry movement atlas; preserve exactly the same soldier, charcoal armor, red shoulder plates, helmet, rifle, proportions, orthographic high-angle camera and upper-left illumination. Create 8 rows x 8 columns square 2048x2048, fixed equal cells. All cells match the same foot contact position, body scale and weapon length. Rows N,NE,E,SE,S,SW,W,NW (north means back to viewer; south means face visible). The eight columns show a carefully controlled action sequence: 1 aim/raise rifle; 2 planted braced ready; 3 weapon recoil frame with rifle moved back into shoulder and elbows bent ONLY, boots stay planted; 4 rifle recovers to aim; 5 second short burst recoil with ejection-port visible; 6 relaxed recovery to ready; 7 hit reaction with torso braced and knees flexed, no translation; 8 collapsed inert soldier lying on ground in that heading, same armor and rifle. NO muzzle flashes, bullets, smoke, shock lines or effects baked in. Avoid whole-body bouncing, jumping, walking leg poses in firing frames or changing the actor scale. Keep all silhouettes in their cells with generous transparent margins. No labels, borders, UI or ground. The animation must clearly communicate aiming, firing, recovery, getting hit and death when played sequentially at RTS scale.

## creature-actions-v5.png

保存位置：[creature-actions-v5.png](../dist/assets/creature-actions-v5.png)。

兽群待机、六帧爬行和攻击姿势。

完整提示词：

Use case: precise-object-edit. Production animated RTS alien creature sprite atlas, transparent RGBA. Reference image supplies the small purple-brown six-legged armored insect in its third row: use that creature only. Same fixed high-angle orthographic camera, upper-left light, gritty pre-rendered game materials, clear small-scale silhouette. Exactly 8 rows by 8 columns, square 2048x2048, 64 separate frames, each creature consistently centered in its own equal cell with plenty of margin, ground-contact center 50% across and 70% down the cell. Rows are eight compass headings in clockwise order: N (back toward top), NE, E, SE, S (face toward bottom), SW, W, NW. Columns: 1 neutral idle; 2-7 SIX successive frames of a convincing alternating-tripod insect walking cycle (three feet planted, other three lifting/passing/landing, then reverse), with visibly different leg silhouettes, body stable; 8 melee lunge attack with head extended and front claws out. Preserve creature anatomy, size, shell pattern and position frame to frame; do not simply duplicate the same pose. No people, text, cells drawn as lines, cast shadow, ground plane, glows or UI. Make these usable animation frames, not a concept-art contact sheet.

## worker-directions-v5.png

保存位置：[worker-directions-v5.png](../dist/assets/worker-directions-v5.png)。

矿车八方向，正面/侧面/背面已分别绘制，中央留空。

完整提示词：

Use case: precise-object-edit. Make a production RTS VEHICLE TURNAROUND sprite sheet of the small red-and-gray tracked mining vehicle at bottom-right of the reference image. TRUE transparent background. Exactly EIGHT isolated sprites in a 3x3 grid with the CENTER CELL EMPTY. Orthographic high-angle isometric camera, upper-left world lighting fixed, identical model size and details throughout. Arrange views like compass directions: TOP CENTER is NORTH = REAR VIEW, looking directly at the REAR of the vehicle, front yellow drill is on the far side mostly HIDDEN, show rear exhaust pipes and metal rear access hatch, NO FRONT WINDSCREEN VISIBLE. TOP LEFT = northwest, REAR three-quarter with rear hatch facing us and vehicle's FRONT drill pointing away upper-left. TOP RIGHT = northeast, REAR three-quarter with rear hatch facing us and FRONT drill pointing away upper-right. MIDDLE LEFT = WEST side view, drill points left. MIDDLE RIGHT = EAST side view, drill points right. BOTTOM LEFT = southwest FRONT three-quarter, yellow drill points lower-left. BOTTOM CENTER = SOUTH FRONT VIEW, yellow drill and blue front windshield face the viewer. BOTTOM RIGHT = southeast FRONT three-quarter, yellow drill points lower-right. This must contain genuinely different FRONT, SIDE and BACK renderings of the SAME vehicle. Backside does not have a blue windshield or yellow drill facing the viewer. Keep red cab roof, two dark continuous treads, dull gray chassis, yellow two-arm drill, rear exhaust pipes and rear access hatch. Large transparent gutters, no shadows, ground, labels, text, arrows, frame borders, lines, people or buildings.

## weapon-fx-v5.png

保存位置：[weapon-fx-v5.png](../dist/assets/weapon-fx-v5.png)。

枪口、命中火花、生物命中和爆炸/烟尘，四行八帧。

完整提示词：

Use case: stylized-concept. Asset type: production 2D RTS weapon VFX sprite atlas, TRUE transparent background, no scene. Exactly 8 columns x 4 rows, 32 clean separate equal cells, landscape 1536x768. Each row is an eight-frame animation, same center and camera, chronological left to right. Row1: a compact realistic rifle muzzle flash facing screen-right: tiny initial ignition, sharp hot-white core with short amber prongs, irregular second burst, rapidly shrinking orange sparks, faint gray wisp, wisp dissipating; keep all eight frames visible as distinct stages. Row2: bullet impact on armor/stone: small contact spark, crisp white-yellow star fragments, tiny orange sparks flying outward, gray dust puff expanding then fading. Row3: small alien projectile impact: dark violet shell fragments and muted ochre fluid spray, then dust settling; not cartoon slime or blood gore. Row4: small artillery impact: restrained white-hot core into orange fireball, rolling charcoal smoke and debris, then fading smoke; keep individual effect within its own cell. Fine textured, physically shaped smoke and sparks, compatible with gritty late-1990s pre-rendered RTS sprites, no broad halo disks. No weapons, people, ground, background, lines connecting things, UI, cell borders, labels, numbering, symbols. Generous transparent padding between all cells.

## 拒收记录

- 首版矿车 4×8 动作图集重复了正面，缺少真正背面；未接入，改成八方向独立视图。
- 首版步兵战斗 8×8 图集沿用了走路腿姿，不符合双脚站稳开火的要求；仅保留末列倒地帧，其余列不使用。重新生成 4×8 架枪/后坐/恢复/受击图集。
- 帧数不是质量证据。真实步态、支撑脚、转身、枪口和命中对齐仍需逐项验收；目前尚不能标为全部通过。
