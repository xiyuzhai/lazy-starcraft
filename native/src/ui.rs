use crate::{art::Art, model::*, view::WorldCamera};
use bevy::{
    input::mouse::{MouseMotion, MouseWheel},
    prelude::*,
    window::PrimaryWindow,
};
#[derive(Clone, Copy, PartialEq)]
pub enum Armed {
    Order(Goal),
    Build(Kind),
}
#[derive(Resource)]
pub struct Ui {
    pub camera: Vec2,
    pub zoom: f32,
    pub armed: Option<Armed>,
    pub pointer: Option<Vec2>,
    pub selected_building: Option<u64>,
    pub panel: u8,
    pub rebuild: bool,
    pub toast: String,
    pub toast_until: f32,
    pub drag: Option<(Vec2, Vec2, bool)>,
    minimap_state: (usize, u64, Vec<u64>),
}
impl Default for Ui {
    fn default() -> Self {
        Self {
            camera: Vec2::new(660., 1100.),
            zoom: 1.,
            armed: None,
            pointer: None,
            selected_building: None,
            panel: 0,
            rebuild: true,
            toast: String::new(),
            toast_until: 0.,
            drag: None,
            minimap_state: (usize::MAX, 0, Vec::new()),
        }
    }
}
impl Ui {
    // Preserve an RTS tactical field of view on large/Retina windows. Window
    // size must not silently turn the default camera into a strategic overview.
    pub fn world_per_pixel(&self, window: &Window) -> f32 {
        420. * self.zoom / (window.height() - 194.).max(100.)
    }
    pub fn world_span(&self, window: &Window) -> Vec2 {
        Vec2::new(window.width(), (window.height() - 194.).max(100.)) * self.world_per_pixel(window)
    }
    pub fn for_game(game: &Game) -> Self {
        Self {
            camera: game.regions[game.view]
                .buildings
                .iter()
                .find(|b| b.kind == Kind::Core)
                .map_or_else(|| focus(game), |b| b.pos + Vec2::new(64., 24.)),
            ..default()
        }
    }
}
fn focus(game: &Game) -> Vec2 {
    let positions: Vec<_> = game
        .units
        .iter()
        .filter(|u| {
            u.region == game.view && u.legion == game.selected && !u.enemy && !u.worker && u.hp > 0.
        })
        .map(|u| u.pos)
        .collect();
    if positions.is_empty() {
        return game.base(game.view) + Vec2::new(200., 80.);
    }
    // A retreating hero or straggler must not pull the camera off the army.
    let mut xs: Vec<_> = positions.iter().map(|p| p.x).collect();
    let mut ys: Vec<_> = positions.iter().map(|p| p.y).collect();
    xs.sort_by(f32::total_cmp);
    ys.sort_by(f32::total_cmp);
    Vec2::new(xs[xs.len() / 2], ys[ys.len() / 2])
}
pub fn refresh_minimap(game: Res<Game>, mut ui: ResMut<Ui>) {
    let state = (
        game.view,
        game.regions[game.view].revision,
        game.units
            .iter()
            .filter(|u| u.region == game.view)
            .map(|u| u.id)
            .collect(),
    );
    if ui.minimap_state != state {
        ui.minimap_state = state;
        ui.rebuild = true;
    }
}
#[derive(Component, Clone, Copy, PartialEq, Debug)]
pub enum Action {
    Macro,
    Legion(usize),
    Order(Goal),
    Build(Kind),
    Skill(usize),
    Region(usize),
    Manage,
    Tech,
    Research(usize),
    Strategy(usize),
    Upgrade,
    Auto,
    Music,
    Volume,
    Pause,
    Speed,
    Center,
    Close,
}
#[derive(Component)]
pub struct UiRoot;
#[derive(Component, Clone, Copy)]
pub enum Label {
    Resources,
    Region,
    Selection,
    Hint,
    Skill(usize),
    Music,
    Pause,
    Speed,
    Upgrade,
    Research(usize),
    Production,
    Volume,
    Energy,
}
#[derive(Component)]
pub struct MiniDot(pub u64);
#[derive(Component)]
pub struct MiniCamera;
const TEXT: Color = Color::srgb(0.81, 0.83, 0.75);
const METAL: Color = Color::srgb(0.10, 0.14, 0.14);
const EDGE: Color = Color::srgb(0.34, 0.38, 0.31);
fn label(
    p: &mut ChildSpawnerCommands,
    text: impl Into<String>,
    font: &Handle<Font>,
    size: f32,
    kind: Option<Label>,
) {
    let mut e = p.spawn((
        Text::new(text),
        TextFont {
            font: font.clone(),
            font_size: size,
            ..default()
        },
        TextColor(TEXT),
    ));
    if let Some(k) = kind {
        e.insert(k);
    }
}
fn button(
    p: &mut ChildSpawnerCommands,
    title: &str,
    action: Action,
    art: &Art,
    width: f32,
    kind: Option<Label>,
    icon: Option<(&str, usize)>,
) {
    p.spawn((
        Button,
        action,
        Node {
            min_width: px(width),
            height: px(if icon.is_some() { 66. } else { 28. }),
            padding: UiRect::axes(px(8.), px(4.)),
            border: UiRect::all(px(1.)),
            justify_content: JustifyContent::Center,
            align_items: AlignItems::Center,
            flex_direction: FlexDirection::Column,
            row_gap: px(2.),
            ..default()
        },
        BackgroundColor(Color::srgb(0.16, 0.20, 0.18)),
        BorderColor::all(EDGE),
    ))
    .with_children(|p| {
        if let Some((sheet, index)) = icon {
            p.spawn((
                art.ui_image(sheet, index),
                Node {
                    width: px(48.),
                    height: px(34.),
                    ..default()
                },
            ));
        }
        label(p, title, &art.font, 12., kind);
    });
}
fn panel_node() -> Node {
    Node {
        position_type: PositionType::Absolute,
        right: px(18.),
        bottom: px(174.),
        width: px(350.),
        padding: UiRect::all(px(18.)),
        border: UiRect::all(px(1.)),
        flex_direction: FlexDirection::Column,
        row_gap: px(14.),
        ..default()
    }
}
pub fn rebuild(
    mut commands: Commands,
    mut ui: ResMut<Ui>,
    game: Res<Game>,
    art: Res<Art>,
    roots: Query<Entity, With<UiRoot>>,
) {
    if !ui.rebuild {
        return;
    }
    ui.rebuild = false;
    for e in &roots {
        commands.entity(e).despawn();
    }
    commands
        .spawn((
            UiRoot,
            Node {
                width: percent(100.),
                height: percent(100.),
                ..default()
            },
        ))
        .with_children(|root| {
            root.spawn((
                Node {
                    position_type: PositionType::Absolute,
                    top: px(0.),
                    left: px(0.),
                    width: percent(100.),
                    height: px(36.),
                    align_items: AlignItems::Center,
                    padding: UiRect::axes(px(10.), px(3.)),
                    column_gap: px(12.),
                    border: UiRect::bottom(px(1.)),
                    ..default()
                },
                BackgroundColor(METAL),
                BorderColor::all(EDGE),
            ))
            .with_children(|p| {
                button(
                    p,
                    if game.macro_map {
                        "战场 Tab"
                    } else {
                        "星图 Tab"
                    },
                    Action::Macro,
                    &art,
                    90.,
                    None,
                    None,
                );
                label(p, NAMES[game.view], &art.font, 13., Some(Label::Region));
                p.spawn(Node {
                    flex_grow: 1.,
                    ..default()
                });
                label(p, "", &art.font, 13., Some(Label::Resources));
                button(
                    p,
                    "配乐",
                    Action::Music,
                    &art,
                    64.,
                    Some(Label::Music),
                    None,
                );
                button(
                    p,
                    "0%",
                    Action::Volume,
                    &art,
                    54.,
                    Some(Label::Volume),
                    None,
                );
                button(p, "Ⅱ", Action::Pause, &art, 36., Some(Label::Pause), None);
                button(p, "1×", Action::Speed, &art, 36., Some(Label::Speed), None);
            });
            if !game.macro_map {
                root.spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        top: px(36.),
                        left: percent(50.),
                        margin: UiRect::left(px(-139.)),
                        padding: UiRect::all(px(5.)),
                        column_gap: px(5.),
                        border: UiRect::all(px(1.)),
                        ..default()
                    },
                    BackgroundColor(METAL),
                    BorderColor::all(EDGE),
                ))
                .with_children(|p| {
                    p.spawn(Node {
                        width: px(49.),
                        height: px(66.),
                        flex_direction: FlexDirection::Column,
                        align_items: AlignItems::Center,
                        row_gap: px(3.),
                        ..default()
                    })
                    .with_children(|portrait| {
                        portrait.spawn((
                            art.ui_image("hud", 0),
                            Node {
                                width: px(49.),
                                height: px(49.),
                                ..default()
                            },
                        ));
                        label(portrait, "", &art.font, 10., Some(Label::Energy));
                    });
                    for k in 0..3 {
                        button(
                            p,
                            ["Q 轨道打击", "E 庇护力场", "R 生产过载"][k],
                            Action::Skill(k),
                            &art,
                            66.,
                            Some(Label::Skill(k)),
                            Some(("hud", 3 + k)),
                        );
                    }
                });
            }
            root.spawn((
                Node {
                    position_type: PositionType::Absolute,
                    left: px(0.),
                    bottom: px(0.),
                    width: percent(100.),
                    height: px(158.),
                    padding: UiRect::all(px(12.)),
                    column_gap: px(14.),
                    border: UiRect::top(px(2.)),
                    ..default()
                },
                BackgroundColor(METAL),
                BorderColor::all(EDGE),
            ))
            .with_children(|p| {
                p.spawn((
                    ImageNode::new(
                        art.textures[if game.view < 6 { "forest" } else { "ember" }].clone(),
                    ),
                    Node {
                        width: px(200.),
                        height: px(134.),
                        border: UiRect::all(px(1.)),
                        flex_shrink: 0.,
                        ..default()
                    },
                    BorderColor::all(EDGE),
                ))
                .with_children(|mini| {
                    for b in &game.regions[game.view].buildings {
                        if b.kind == Kind::Nest && b.hp <= 0. {
                            continue;
                        }
                        mini.spawn((
                            Node {
                                position_type: PositionType::Absolute,
                                left: percent(b.pos.x / WORLD.x * 100.),
                                top: percent(b.pos.y / WORLD.y * 100.),
                                width: px(3.),
                                height: px(3.),
                                ..default()
                            },
                            BackgroundColor(if b.kind == Kind::Nest {
                                Color::srgb(0.8, 0.4, 0.3)
                            } else {
                                TEXT
                            }),
                        ));
                    }
                    for u in game.units.iter().filter(|u| u.region == game.view) {
                        mini.spawn((
                            MiniDot(u.id),
                            Node {
                                position_type: PositionType::Absolute,
                                width: px(2.),
                                height: px(2.),
                                ..default()
                            },
                            BackgroundColor(if u.enemy {
                                Color::srgb(0.85, 0.43, 0.3)
                            } else {
                                Color::srgb(0.55, 0.84, 0.65)
                            }),
                        ));
                    }
                    mini.spawn((
                        MiniCamera,
                        Node {
                            position_type: PositionType::Absolute,
                            border: UiRect::all(px(1.)),
                            ..default()
                        },
                        BorderColor::all(Color::srgb(0.85, 0.8, 0.6)),
                    ));
                });
                p.spawn(Node {
                    flex_grow: 1.,
                    min_width: px(290.),
                    flex_direction: FlexDirection::Column,
                    row_gap: px(10.),
                    ..default()
                })
                .with_children(|p| {
                    p.spawn(Node {
                        column_gap: px(6.),
                        ..default()
                    })
                    .with_children(|p| {
                        for i in 0..3 {
                            button(
                                p,
                                ["Ⅰ 军团  1", "Ⅱ 军团  2", "Ⅲ 军团  3"][i],
                                Action::Legion(i),
                                &art,
                                86.,
                                None,
                                None,
                            );
                        }
                    });
                    label(p, "", &art.font, 13., Some(Label::Selection));
                    if ui.selected_building.is_some() {
                        p.spawn(Node {
                            column_gap: px(6.),
                            ..default()
                        })
                        .with_children(|p| {
                            button(
                                p,
                                "升级",
                                Action::Upgrade,
                                &art,
                                90.,
                                Some(Label::Upgrade),
                                None,
                            );
                            button(p, "自动升级", Action::Auto, &art, 110., None, None);
                        });
                        label(p, "", &art.font, 11., Some(Label::Production));
                    } else {
                        p.spawn(Node {
                            column_gap: px(6.),
                            ..default()
                        })
                        .with_children(|p| {
                            for (title, goal) in [
                                ("进攻 A", Goal::Attack),
                                ("守卫 D", Goal::Guard),
                                ("骚扰 F", Goal::Harass),
                            ] {
                                button(p, title, Action::Order(goal), &art, 64., None, None);
                            }
                            button(p, "管理", Action::Manage, &art, 50., None, None);
                        });
                    }
                });
                p.spawn(Node {
                    flex_direction: FlexDirection::Column,
                    row_gap: px(10.),
                    ..default()
                })
                .with_children(|p| {
                    p.spawn(Node {
                        column_gap: px(5.),
                        ..default()
                    })
                    .with_children(|p| {
                        for k in [
                            Kind::Core,
                            Kind::Tower,
                            Kind::Mine,
                            Kind::Barracks,
                            Kind::Ion,
                        ] {
                            if k == Kind::Core
                                && game.regions[game.view]
                                    .buildings
                                    .iter()
                                    .any(|b| b.kind == k)
                            {
                                continue;
                            }
                            button(
                                p,
                                &format!("{} {}", k.name(), k.cost().0 as u32),
                                Action::Build(k),
                                &art,
                                66.,
                                None,
                                Some(("structures", k.art())),
                            );
                        }
                    });
                    p.spawn(Node {
                        justify_content: JustifyContent::End,
                        column_gap: px(6.),
                        ..default()
                    })
                    .with_children(|p| {
                        button(p, "定位军团", Action::Center, &art, 88., None, None);
                        button(p, "科技", Action::Tech, &art, 64., None, None);
                    });
                });
            });
            root.spawn(Node {
                position_type: PositionType::Absolute,
                bottom: px(170.),
                left: percent(28.),
                ..default()
            })
            .with_children(|p| label(p, "", &art.font, 13., Some(Label::Hint)));
            if game.macro_map {
                root.spawn((
                    Node {
                        position_type: PositionType::Absolute,
                        top: px(36.),
                        bottom: px(158.),
                        left: px(0.),
                        width: percent(100.),
                        padding: UiRect::all(px(28.)),
                        flex_direction: FlexDirection::Column,
                        row_gap: px(18.),
                        ..default()
                    },
                    BackgroundColor(Color::srgb(0.035, 0.065, 0.08)),
                ))
                .with_children(|p| {
                    label(p, "战略地图     ·     模拟已暂停", &art.font, 22., None);
                    p.spawn(Node {
                        width: percent(100.),
                        flex_grow: 1.,
                        column_gap: px(24.),
                        ..default()
                    })
                    .with_children(|p| {
                        for planet in 0..2 {
                            p.spawn((
                                ImageNode::new(
                                    art.textures[if planet == 0 { "forest" } else { "ember" }]
                                        .clone(),
                                ),
                                Node {
                                    width: percent(50.),
                                    height: percent(100.),
                                    border: UiRect::all(px(1.)),
                                    ..default()
                                },
                                BorderColor::all(EDGE),
                            ))
                            .with_children(|p| {
                                p.spawn((
                                    Node {
                                        position_type: PositionType::Absolute,
                                        top: px(0.),
                                        left: px(0.),
                                        width: percent(100.),
                                        height: px(48.),
                                        padding: UiRect::all(px(12.)),
                                        ..default()
                                    },
                                    BackgroundColor(Color::srgba(0.03, 0.07, 0.07, 0.85)),
                                ))
                                .with_children(|p| {
                                    label(
                                        p,
                                        if planet == 0 {
                                            "青岚 IV   ·   翡翠海岸 / 雾隐高原"
                                        } else {
                                            "烬沙 II   ·   赤铜盆地 / 黑曜裂谷"
                                        },
                                        &art.font,
                                        16.,
                                        None,
                                    )
                                });
                                for n in 0..6 {
                                    let rid = planet * 6 + n;
                                    p.spawn(Node {
                                        position_type: PositionType::Absolute,
                                        left: percent(6. + (n % 3) as f32 * 31.),
                                        top: percent(if n < 3 { 30. } else { 68. }),
                                        ..default()
                                    })
                                    .with_children(|p| {
                                        button(
                                            p,
                                            &format!(
                                                "{}{}",
                                                NAMES[rid],
                                                if game.regions[rid].owned {
                                                    " · 领地"
                                                } else if !game.unlocked(rid) {
                                                    " · 锁定"
                                                } else {
                                                    ""
                                                }
                                            ),
                                            Action::Region(rid),
                                            &art,
                                            90.,
                                            None,
                                            None,
                                        );
                                    });
                                }
                            });
                        }
                    });
                });
            }
            if ui.panel == 1 {
                root.spawn((panel_node(), BackgroundColor(METAL), BorderColor::all(EDGE)))
                    .with_children(|p| {
                        let l = game.selected;
                        label(
                            p,
                            [
                                "伊岚 · 突击军团长",
                                "诺瓦 · 防御军团长",
                                "赛恩 · 游击军团长",
                            ][l],
                            &art.font,
                            18.,
                            None,
                        );
                        label(p, format!("英雄 · {}", HEROES[l]), &art.font, 13., None);
                        let opts = match l {
                            0 => [["稳步推进", "强行突破"], ["均衡补员", "预留建造资源"]],
                            1 => [["守住目标", "外圈拦截"], ["提早整备", "坚守阵地"]],
                            _ => [["南侧绕行", "北侧绕行"], ["避开兽群", "顺路清剿"]],
                        };
                        for (k, options) in opts.iter().enumerate() {
                            button(
                                p,
                                options[game.legions[l].strategy[k] as usize],
                                Action::Strategy(k),
                                &art,
                                200.,
                                None,
                                None,
                            );
                        }
                        button(p, "关闭", Action::Close, &art, 60., None, None);
                    });
            }
            if ui.panel == 2 {
                root.spawn((panel_node(), BackgroundColor(METAL), BorderColor::all(EDGE)))
                    .with_children(|p| {
                        label(p, "科技", &art.font, 18., None);
                        for k in 0..3 {
                            button(
                                p,
                                "",
                                Action::Research(k),
                                &art,
                                290.,
                                Some(Label::Research(k)),
                                None,
                            );
                        }
                        button(p, "关闭", Action::Close, &art, 60., None, None);
                    });
            }
        });
}
fn notify(ui: &mut Ui, time: &Time, message: &str) {
    ui.toast = message.into();
    ui.toast_until = time.elapsed_secs() + 3.;
}
fn action(a: Action, game: &mut Game, ui: &mut Ui, time: &Time) {
    match a {
        Action::Macro => {
            game.toggle_macro();
            ui.armed = None;
            ui.panel = 0;
        }
        Action::Legion(l) => {
            game.selected = l;
            ui.selected_building = None;
        }
        Action::Order(g) => {
            ui.armed = Some(Armed::Order(g));
            ui.selected_building = None;
        }
        Action::Build(k) => {
            if !game.macro_map {
                ui.armed = Some(Armed::Build(k));
                ui.selected_building = None;
            }
        }
        Action::Skill(k) => {
            if let Err(e) = game.cast(k) {
                notify(ui, time, e);
            }
        }
        Action::Region(r) => {
            if game.unlocked(r) {
                if let Some(Armed::Order(g)) = ui.armed {
                    game.assign(
                        game.selected,
                        Order {
                            region: r,
                            goal: g,
                            point: None,
                            target: None,
                        },
                    );
                    ui.armed = None;
                } else {
                    game.view = r;
                    game.regions[r].visited = true;
                    ui.camera = focus(game);
                }
            } else {
                notify(ui, time, "需要 4 块领地");
            }
        }
        Action::Manage => ui.panel = if ui.panel == 1 { 0 } else { 1 },
        Action::Tech => ui.panel = if ui.panel == 2 { 0 } else { 2 },
        Action::Research(k) => {
            if let Err(e) = game.research(k) {
                notify(ui, time, e);
            }
        }
        Action::Strategy(k) => {
            game.legions[game.selected].strategy[k] = !game.legions[game.selected].strategy[k]
        }
        Action::Upgrade => {
            if let Some(id) = ui.selected_building {
                if let Err(e) = game.upgrade(id) {
                    notify(ui, time, e);
                }
            }
        }
        Action::Auto => {
            if let Some(id) = ui.selected_building {
                if let Some(b) = game.regions[game.view]
                    .buildings
                    .iter_mut()
                    .find(|b| b.id == id)
                {
                    b.auto = !b.auto;
                    notify(
                        ui,
                        time,
                        if b.auto {
                            "自动升级已开启"
                        } else {
                            "自动升级已关闭"
                        },
                    );
                }
            }
        }
        Action::Music if crate::sound::DEVELOPMENT_MUTED => {
            crate::sound::enforce_mute(game);
            notify(ui, time, "开发期间静音");
        }
        Action::Volume if crate::sound::DEVELOPMENT_MUTED => {
            crate::sound::enforce_mute(game);
            notify(ui, time, "开发期间静音");
        }
        Action::Music => game.music = !game.music,
        Action::Volume => {
            game.volume = if game.volume > 0.85 {
                0.15
            } else {
                game.volume + 0.2
            };
        }
        Action::Pause => {
            if !game.macro_map {
                game.paused = !game.paused;
            }
        }
        Action::Speed => {
            game.speed = if game.speed >= 4. {
                1.
            } else {
                game.speed * 2.
            }
        }
        Action::Center => {
            game.view = game.legions[game.selected].order.region;
            ui.camera = focus(game);
        }
        Action::Close => ui.panel = 0,
    }
    ui.rebuild = true;
}
pub fn buttons(
    mut q: Query<
        (
            &Interaction,
            &Action,
            &mut BackgroundColor,
            &mut BorderColor,
        ),
        Changed<Interaction>,
    >,
    mut game: ResMut<Game>,
    mut ui: ResMut<Ui>,
    time: Res<Time>,
) {
    for (interaction, a, mut bg, mut edge) in &mut q {
        match interaction {
            Interaction::Pressed => {
                action(*a, &mut game, &mut ui, &time);
            }
            Interaction::Hovered => {
                bg.0 = Color::srgb(0.24, 0.30, 0.24);
                *edge = BorderColor::all(Color::srgb(0.7, 0.74, 0.55));
            }
            Interaction::None => {
                bg.0 = Color::srgb(0.16, 0.20, 0.18);
                *edge = BorderColor::all(EDGE);
            }
        }
    }
}
pub fn input(
    keys: Res<ButtonInput<KeyCode>>,
    mouse: Res<ButtonInput<MouseButton>>,
    mut wheel: MessageReader<MouseWheel>,
    mut motion: MessageReader<MouseMotion>,
    window: Single<&Window, With<PrimaryWindow>>,
    camera: Single<(&Camera, &GlobalTransform), With<WorldCamera>>,
    art: Res<Art>,
    mut game: ResMut<Game>,
    mut ui: ResMut<Ui>,
    time: Res<Time>,
) {
    let mapping = [
        (KeyCode::Digit1, Action::Legion(0)),
        (KeyCode::Digit2, Action::Legion(1)),
        (KeyCode::Digit3, Action::Legion(2)),
        (KeyCode::KeyA, Action::Order(Goal::Attack)),
        (KeyCode::KeyD, Action::Order(Goal::Guard)),
        (KeyCode::KeyF, Action::Order(Goal::Harass)),
        (KeyCode::Tab, Action::Macro),
        (KeyCode::Space, Action::Pause),
        (KeyCode::KeyQ, Action::Skill(0)),
        (KeyCode::KeyE, Action::Skill(1)),
        (KeyCode::KeyR, Action::Skill(2)),
        (KeyCode::KeyM, Action::Music),
    ];
    for (k, a) in mapping {
        if keys.just_pressed(k) {
            action(a, &mut game, &mut ui, &time);
        }
    }
    if keys.just_pressed(KeyCode::Escape) || mouse.just_pressed(MouseButton::Right) {
        ui.armed = None;
        ui.panel = 0;
        ui.drag = None;
        ui.rebuild = true;
    }
    let delta = motion.read().map(|m| m.delta).sum::<Vec2>();
    let cursor = window.cursor_position();
    let scroll = wheel.read().map(|w| w.y).sum::<f32>();
    if !game.macro_map {
        if cursor.is_some_and(|p| p.y > 36. && p.y < window.height() - 158.) {
            ui.zoom = (ui.zoom * (1. - scroll * 0.08)).clamp(0.45, 1.8);
        }
        let mut pan = Vec2::ZERO;
        for (key, dir) in [
            (KeyCode::ArrowLeft, Vec2::NEG_X),
            (KeyCode::ArrowRight, Vec2::X),
            (KeyCode::ArrowUp, Vec2::NEG_Y),
            (KeyCode::ArrowDown, Vec2::Y),
        ] {
            if keys.pressed(key) {
                pan += dir;
            }
        }
        ui.camera += pan * 700. * time.delta_secs();
        if mouse.pressed(MouseButton::Middle) {
            let z = ui.world_per_pixel(&window);
            ui.camera -= delta * z;
        }
    }
    if let Some(p) = cursor {
        let inside = p.y > 36. && p.y < window.height() - 158.;
        let over_panel =
            ui.panel != 0 && p.x > window.width() - 386. && p.y > window.height() - 550.;
        let over_commander = p.y < 116. && (p.x - window.width() / 2.).abs() < 150.;
        let world = camera
            .0
            .viewport_to_world_2d(camera.1, p)
            .ok()
            .map(|v| Vec2::new(v.x, -v.y));
        ui.pointer = if inside { world } else { None };
        if mouse.just_pressed(MouseButton::Left)
            && !game.macro_map
            && !over_panel
            && !over_commander
        {
            if inside {
                ui.drag = Some((p, p, false));
            } else if p.x >= 12.
                && p.x <= 212.
                && p.y >= window.height() - 146.
                && p.y <= window.height() - 12.
            {
                let point = Vec2::new(
                    (p.x - 12.) / 200. * WORLD.x,
                    (p.y - (window.height() - 146.)) / 134. * WORLD.y,
                );
                if matches!(ui.armed, Some(Armed::Order(_))) {
                    confirm(point, &mut game, &mut ui, &time);
                } else {
                    ui.camera = point;
                }
            }
        }
        if mouse.pressed(MouseButton::Left) {
            if let Some((start, last, moved)) = ui.drag {
                let changed = moved || start.distance(p) > 5.;
                if changed && ui.armed.is_none() {
                    let z = ui.world_per_pixel(&window);
                    ui.camera += (last - p) * z;
                }
                ui.drag = Some((start, p, changed));
            }
        }
        if mouse.just_released(MouseButton::Left) {
            if let Some((_, _, moved)) = ui.drag.take() {
                if !moved {
                    if let Some(point) = world {
                        if ui.armed.is_some() {
                            confirm(point, &mut game, &mut ui, &time);
                        } else {
                            ui.selected_building = game.regions[game.view]
                                .buildings
                                .iter()
                                .rev()
                                .find(|b| {
                                    b.kind != Kind::Nest
                                        && art.building_bounds(b.kind).contains(point - b.pos)
                                })
                                .map(|b| b.id);
                            ui.rebuild = true;
                        }
                    }
                }
            }
        }
    }
    let half_view = (ui.world_span(&window) * 0.5).min(WORLD * 0.5);
    ui.camera = ui.camera.clamp(half_view, WORLD - half_view);
}
fn confirm(p: Vec2, game: &mut Game, ui: &mut Ui, time: &Time) {
    match ui.armed {
        Some(Armed::Order(goal)) => {
            let target = game
                .units
                .iter()
                .find(|u| u.region == game.view && u.enemy && u.pos.distance(p) < 28.)
                .map(|u| u.id)
                .or_else(|| {
                    game.regions[game.view]
                        .buildings
                        .iter()
                        .find(|b| b.kind == Kind::Nest && b.hp > 0. && b.pos.distance(p) < 70.)
                        .map(|b| b.id)
                });
            game.assign(
                game.selected,
                Order {
                    region: game.view,
                    goal,
                    point: Some(p),
                    target,
                },
            );
            ui.armed = None;
        }
        Some(Armed::Build(k)) => match game.build(k, p) {
            Ok(id) => {
                ui.selected_building = Some(id);
                ui.armed = None;
            }
            Err(e) => notify(ui, time, e),
        },
        _ => {}
    }
    ui.rebuild = true;
}
pub fn labels(
    game: Res<Game>,
    ui: Res<Ui>,
    time: Res<Time>,
    mut labels: Query<(&Label, &mut Text)>,
    mut dots: Query<(&MiniDot, &mut Node, &mut Visibility), Without<MiniCamera>>,
    mut mini_cam: Query<&mut Node, With<MiniCamera>>,
    window: Single<&Window, With<PrimaryWindow>>,
) {
    let l = &game.legions[game.selected];
    for (label, mut text) in &mut labels {
        let value = match label {
            Label::Resources => format!(
                "◆ {:0.0}     晶 {:0.0}",
                game.ore.floor(),
                game.crystal.floor()
            ),
            Label::Region => {
                let r = &game.regions[game.view];
                if !r.owned && r.capture > 0. {
                    format!("{} · 占领 {:.0}%", NAMES[game.view], r.capture)
                } else {
                    NAMES[game.view].into()
                }
            }
            Label::Energy => format!("能量 {:.0}", game.energy),
            Label::Selection => {
                if let Some(id) = ui.selected_building {
                    game.regions[game.view]
                        .buildings
                        .iter()
                        .find(|b| b.id == id)
                        .map_or(String::new(), |b| {
                            format!("{}  Lv.{}", b.kind.name(), b.level)
                        })
                } else {
                    let o = l.planned.as_ref().unwrap_or(&l.order);
                    format!(
                        "{}{} · {}",
                        if l.planned.is_some() {
                            "已规划 · "
                        } else {
                            ""
                        },
                        o.goal.name(),
                        NAMES[o.region]
                    )
                }
            }
            Label::Hint => {
                if time.elapsed_secs() < ui.toast_until {
                    ui.toast.clone()
                } else if !game.save_error.is_empty() {
                    game.save_error.clone()
                } else if let Some(a) = ui.armed {
                    match a {
                        Armed::Order(g) => format!("{} · 选择目标   Esc 取消", g.name()),
                        Armed::Build(k) => ui
                            .pointer
                            .and_then(|p| game.placement(k, p).err())
                            .unwrap_or("点击放置 · Esc 取消")
                            .into(),
                    }
                } else if game.paused {
                    "已暂停".into()
                } else {
                    String::new()
                }
            }
            Label::Skill(k) => {
                if game.cooldown[*k] > 0. {
                    format!("{}  {:0.0}s", ["Q", "E", "R"][*k], game.cooldown[*k].ceil())
                } else {
                    ["Q 打击", "E 庇护", "R 过载"][*k].into()
                }
            }
            Label::Music => if game.music {
                "配乐 开"
            } else {
                "配乐 关"
            }
            .into(),
            Label::Volume => format!("{}%", (game.volume * 100.).round() as u32),
            Label::Pause => if game.paused { "▶" } else { "Ⅱ" }.into(),
            Label::Speed => format!("{}×", game.speed as u32),
            Label::Upgrade => ui
                .selected_building
                .and_then(|id| {
                    game.regions[game.view]
                        .buildings
                        .iter()
                        .find(|b| b.id == id)
                })
                .map_or(String::new(), |b| {
                    if b.manual {
                        format!(
                            "升级中 {:0.0}s",
                            (b.next_upgrade - game.time).max(0.).ceil()
                        )
                    } else if b.level >= 5 {
                        "已满级".into()
                    } else if b.kind == Kind::Ion {
                        format!("升级 {} / 10", b.level as u32 * 30)
                    } else {
                        "免费升级".into()
                    }
                }),
            Label::Research(k) => {
                if let Some(job) = &game.research {
                    if job.tech == *k {
                        format!("研究中 {:0.0}s", (job.finish - game.time).max(0.).ceil())
                    } else {
                        format!(
                            "{} Lv.{}",
                            ["武器校准", "复合装甲", "柔性制造"][*k],
                            game.tech[*k]
                        )
                    }
                } else {
                    format!(
                        "{} Lv.{}  ·  {} / {}",
                        ["武器校准", "复合装甲", "柔性制造"][*k],
                        game.tech[*k],
                        [80, 70, 90][*k] * (game.tech[*k] + 1) as u32,
                        [15, 15, 20][*k] * (game.tech[*k] + 1) as u32
                    )
                }
            }
            Label::Production => ui
                .selected_building
                .and_then(|id| {
                    game.regions[game.view]
                        .buildings
                        .iter()
                        .find(|b| b.id == id)
                })
                .map_or(String::new(), |b| {
                    if let Some(j) = &b.job {
                        format!(
                            "{} · {} 军团  {:0.0}%",
                            if j.hero { "招募英雄" } else { "补员" },
                            ["Ⅰ", "Ⅱ", "Ⅲ"][j.legion],
                            (1. - j.left / j.total) * 100.
                        )
                    } else if b.kind == Kind::Barracks {
                        "待命".into()
                    } else {
                        String::new()
                    }
                }),
        };
        if **text != value {
            **text = value;
        }
    }
    for (dot, mut node, mut visibility) in &mut dots {
        if let Some(u) = game
            .units
            .iter()
            .find(|u| u.id == dot.0 && u.region == game.view)
        {
            *visibility = Visibility::Inherited;
            node.left = percent(u.pos.x / WORLD.x * 100.);
            node.top = percent(u.pos.y / WORLD.y * 100.);
        } else {
            *visibility = Visibility::Hidden;
        }
    }
    for mut node in &mut mini_cam {
        let size = ui.world_span(&window);
        node.left = percent(((ui.camera.x - size.x / 2.) / WORLD.x * 100.).max(0.));
        node.top = percent(((ui.camera.y - size.y / 2.) / WORLD.y * 100.).max(0.));
        node.width = percent((size.x / WORLD.x * 100.).min(100.));
        node.height = percent((size.y / WORLD.y * 100.).min(100.));
    }
}

pub fn selection_style(
    game: Res<Game>,
    ui: Res<Ui>,
    mut buttons: Query<(
        &Action,
        &Interaction,
        &mut BackgroundColor,
        &mut BorderColor,
    )>,
) {
    for (action, interaction, mut bg, mut border) in &mut buttons {
        let active = match action {
            Action::Legion(l) => *l == game.selected && ui.selected_building.is_none(),
            Action::Order(g) => ui.armed == Some(Armed::Order(*g)),
            Action::Build(k) => ui.armed == Some(Armed::Build(*k)),
            Action::Music => game.music,
            _ => false,
        };
        if active {
            bg.0 = Color::srgb(0.25, 0.31, 0.23);
            *border = BorderColor::all(Color::srgb(0.68, 0.76, 0.5));
        } else if *interaction == Interaction::None {
            bg.0 = Color::srgb(0.16, 0.20, 0.18);
            *border = BorderColor::all(EDGE);
        }
    }
}
