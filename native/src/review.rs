//! Opt-in, isolated visual fixtures. Never read or write the player's campaign.
//! Commands use the normal simulation; recorded frames come from the real renderer.
use crate::{model::*, ui::Ui};
use bevy::{
    prelude::*,
    render::view::screenshot::{Screenshot, ScreenshotCaptured},
};
use std::{
    path::PathBuf,
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
};

#[derive(Resource)]
pub struct Review {
    scenario: String,
    duration: f32,
    clock: f32,
    next: f32,
    frame: usize,
    step: usize,
    pending: Arc<AtomicUsize>,
    root: PathBuf,
    trace: Vec<serde_json::Value>,
    ui_step: usize,
    ui_events: Vec<serde_json::Value>,
    focused_frames: usize,
}
pub fn configure(args: &[String], game: &mut Game, ui: &mut Ui) -> Option<Review> {
    let scenario = args
        .iter()
        .find_map(|a| a.strip_prefix("--review="))
        .unwrap_or("");
    if scenario.is_empty() && !args.iter().any(|a| a == "--record") {
        return None;
    }
    let duration = args
        .iter()
        .find_map(|a| a.strip_prefix("--record-seconds=")?.parse().ok())
        .unwrap_or(match scenario {
            "motion" => 48.,
            "heroes" => 24.,
            "production" => 26.,
            "ui" => 43.,
            "launch" => 6.,
            "base" => 8.,
            _ => 120.,
        });
    if !scenario.is_empty() {
        for r in &mut game.regions {
            r.raid = 100000.;
        }
        let full_base = matches!(scenario, "ui" | "launch" | "base");
        if !full_base {
            game.regions[0].buildings.retain(|b| {
                b.kind != Kind::Tower && (scenario == "production" || b.kind != Kind::Barracks)
            });
        }
        game.regions[0].revision += 1;
        if !full_base {
            game.units.clear();
        }
        ui.camera = Vec2::new(820., 1100.);
        ui.zoom = 0.8;
        match scenario {
            "motion" => {
                game.add_unit(0, 0, 0, false, false, false, Vec2::new(800., 1080.));
                guard(game, 0, Vec2::new(872., 1128.));
            }
            "heroes" => {
                // Keep the entire firing lane clear of the commander top bar.
                ui.camera.x = 1150.;
                for l in 0..3 {
                    let p = Vec2::new(820., 920. + l as f32 * 165.);
                    game.add_unit(l, 0, 12, true, false, false, p);
                    guard(game, l, p + Vec2::new(72., -96.));
                }
            }
            "production" => {
                ui.camera = Vec2::new(820., 1260.);
                ui.zoom = 1.2;
                game.ore = 1000.;
                for l in 0..3 {
                    for slot in 0..13 {
                        if slot == 0 {
                            continue;
                        }
                        let p = Vec2::new(
                            800. + (slot % 4) as f32 * 48.,
                            940. + l as f32 * 150. + (slot / 4) as f32 * 32.,
                        );
                        game.add_unit(l, 0, slot, slot == 12, false, false, p);
                    }
                }
                ui.selected_building = game.regions[0]
                    .buildings
                    .iter()
                    .find(|b| b.kind == Kind::Barracks)
                    .map(|b| b.id);
            }
            "ui" => {
                game.ore = 1000.;
            }
            "base" => {
                *ui = Ui::for_game(game);
                ui.selected_building = game.regions[0]
                    .buildings
                    .iter()
                    .find(|b| b.kind == Kind::Core)
                    .map(|b| b.id);
            }
            "launch" => {}
            _ => panic!("Unknown review fixture"),
        }
        if scenario != "base" {
            // Existing motion/UI fixtures retain their framing; the base fixture
            // uses exactly the normal startup camera and default tactical zoom.
            let height = args
                .iter()
                .find_map(|a| a.strip_prefix("--window=")?.split_once('x'))
                .and_then(|(_, h)| h.parse::<f32>().ok())
                .unwrap_or(820.);
            ui.zoom *= (height - 194.).max(100.) / 420.;
        }
    }
    let name = if scenario.is_empty() {
        "interaction"
    } else {
        scenario
    };
    let root = save_path()
        .parent()
        .unwrap()
        .join(format!("captures/{name}-{}", timestamp()));
    std::fs::create_dir_all(&root).expect("review capture folder");
    println!("REVIEW_OUTPUT={}", root.display());
    Some(Review {
        scenario: scenario.into(),
        duration,
        clock: 0.,
        next: 2.,
        frame: 0,
        step: 0,
        pending: Arc::default(),
        root,
        trace: Vec::new(),
        ui_step: 0,
        ui_events: Vec::new(),
        focused_frames: 0,
    })
}
fn guard(g: &mut Game, l: usize, point: Vec2) {
    g.assign(
        l,
        Order {
            region: 0,
            goal: Goal::Guard,
            point: Some(point),
            target: None,
        },
    );
}
fn strike(g: &mut Game, id: u64, damage: f32) {
    if let Some(u) = g.units.iter().find(|u| u.id == id) {
        let to = u.pos - Vec2::Y * 12.;
        g.fire(
            0,
            to + Vec2::new(100., -40.),
            to,
            id,
            false,
            damage,
            Weapon::Acid,
            None,
        );
    }
}
pub fn advance(
    review: Option<ResMut<Review>>,
    mut game: ResMut<Game>,
    mut ui: ResMut<Ui>,
    time: Res<Time>,
    mut commands: Commands,
    mut exit: MessageWriter<AppExit>,
    window: Single<&Window>,
) {
    let Some(mut r) = review else {
        return;
    };
    r.clock += time.delta_secs();
    if window.focused {
        r.focused_frames += 1;
    }
    let t = game.time;
    match r.scenario.as_str() {
        "base" => {
            // Exercise the real manual construction path in this isolated scene.
            // No extra structure is added to normal startup or to a saved game.
            let point = Vec2::new(800., 928.);
            if r.step == 0 && t > 3. {
                game.placement(Kind::Ion, point)
                    .expect("base review placement");
                ui.armed = Some(crate::ui::Armed::Build(Kind::Ion));
                ui.pointer = Some(point);
                r.step += 1;
            } else if r.step == 1 && t > 5. {
                game.build(Kind::Ion, point)
                    .expect("base review construction");
                ui.armed = None;
                ui.rebuild = true;
                r.step += 1;
            }
        }
        "motion" => {
            let times = [3., 9., 15., 22., 41.];
            if r.step < times.len() && t >= times[r.step] {
                match r.step {
                    0 => guard(&mut game, 0, Vec2::new(1112., 1128.)),
                    1 => guard(&mut game, 0, Vec2::new(872., 1128.)),
                    2 => {
                        let p = game.units[0].pos + Vec2::new(85., 0.);
                        let id = game.add_unit(0, 0, 0, false, true, false, p);
                        game.units.iter_mut().find(|u| u.id == id).unwrap().hp = 5.;
                    }
                    3 => {
                        let id = game.units[0].id;
                        strike(&mut game, id, 32.);
                    }
                    4 => {
                        if let Some(id) = game.units.iter().find(|u| !u.enemy).map(|u| u.id) {
                            strike(&mut game, id, 500.);
                        }
                    }
                    _ => {}
                }
                r.step += 1;
            }
        }
        "heroes" => {
            if r.step == 0 && t > 3. {
                for l in 0..3 {
                    game.add_unit(
                        0,
                        0,
                        0,
                        false,
                        true,
                        false,
                        Vec2::new(970., 920. + l as f32 * 165.),
                    );
                }
                r.step += 1;
            } else if r.step == 1 && t > 9. {
                let ids: Vec<_> = game.units.iter().filter(|u| u.hero).map(|u| u.id).collect();
                for id in ids {
                    strike(&mut game, id, 70.);
                }
                r.step += 1;
            } else if r.step == 2 && t > 17. {
                let ids: Vec<_> = game.units.iter().filter(|u| u.hero).map(|u| u.id).collect();
                for id in ids {
                    strike(&mut game, id, 1000.);
                }
                r.step += 1;
            }
        }
        _ => {}
    }
    if r.clock > r.duration + 2. && r.pending.load(Ordering::Relaxed) == 0 {
        let report = serde_json::json!({"scenario":r.scenario,"frames":r.trace,"game":&*game,
            "focused_frames":r.focused_frames,"ui_events":r.ui_events,
            "ui":{"panel":ui.panel,"selected_building":ui.selected_building,"zoom":ui.zoom}});
        std::fs::write(
            r.root.join("trace.json"),
            serde_json::to_vec(&report).unwrap(),
        )
        .unwrap();
        if !r.scenario.is_empty() {
            exit.write(AppExit::Success);
        }
        commands.remove_resource::<Review>();
        return;
    }
    if r.clock < r.next || r.clock > r.duration || r.pending.load(Ordering::Relaxed) >= 3 {
        return;
    }
    r.next = r.clock + 1. / 12.;
    let n = r.frame;
    r.frame += 1;
    let trace = serde_json::json!({"frame":n,"wall":r.clock,"time":game.time,"ore":game.ore,"energy":game.energy,
        "units":game.units.iter().map(|u|serde_json::json!({"id":u.id,"pos":u.pos,"hero":u.hero,"enemy":u.enemy,
            "legion":u.legion,"hp":u.hp,"facing":u.facing,"moving":u.moving,"retreat":u.retreat,"shot":u.shot_at,"hit":u.hit_until})).collect::<Vec<_>>(),
        "corpses":game.corpses.iter().map(|c|serde_json::json!({"id":c.unit.id,"age":c.age})).collect::<Vec<_>>(),
        "jobs":game.regions[0].buildings.iter().filter_map(|b|b.job.as_ref()).collect::<Vec<_>>()});
    r.trace.push(trace);
    let path = r.root.join(format!("frame-{n:05}.png"));
    let pending = r.pending.clone();
    pending.fetch_add(1, Ordering::Relaxed);
    commands
        .spawn(Screenshot::primary_window())
        .observe(move |event: On<ScreenshotCaptured>| {
            let image = event.image.clone();
            let path = path.clone();
            let pending = pending.clone();
            bevy::tasks::IoTaskPool::get()
                .spawn(async move {
                    if let Ok(image) = image.try_into_dynamic() {
                        let image = image.resize(1280, 820, image::imageops::FilterType::Triangle);
                        if let Err(e) = image.save(&path) {
                            eprintln!("Capture {}: {e}", path.display());
                        }
                    }
                    pending.fetch_sub(1, Ordering::Relaxed);
                })
                .detach();
        });
}

/// An ECS integration fixture, not OS mouse/keyboard automation. Drive the real
/// visible button Interaction and handler without activating a desktop window.
pub fn widgets(
    review: Option<ResMut<Review>>,
    mut widgets: Query<(&crate::ui::Action, &mut Interaction)>,
    game: Res<Game>,
    mut ui: ResMut<Ui>,
) {
    use crate::ui::Action::*;
    let Some(mut r) = review else {
        return;
    };
    if r.scenario != "ui" {
        return;
    }
    let steps = [
        (3., Tech),
        (4., Research(0)),
        (6., Close),
        (7., Manage),
        (8., Strategy(0)),
        (9., Strategy(1)),
        (10., Legion(1)),
        (11., Strategy(0)),
        (12., Strategy(1)),
        (13., Legion(2)),
        (14., Strategy(0)),
        (15., Strategy(1)),
        (16., Close),
        (17., Skill(1)),
        (18., Skill(2)),
        (19., Music),
        (20., Volume),
        (21., Macro),
        (22., Order(Goal::Attack)),
        (23., Region(1)),
        (24., Macro),
        (26., Tech),
        (28., Close),
        (30., Auto),
        (31., Upgrade),
        (32., Auto),
        (33., Macro),
        (35., Macro),
        (36., Skill(0)),
    ];
    // Selection is fixture setup; production and upgrade widgets remain real.
    if r.clock >= 29. && r.clock < 30. && ui.selected_building.is_none() {
        ui.selected_building = game.regions[game.view]
            .buildings
            .iter()
            .find(|b| b.kind == Kind::Barracks)
            .map(|b| b.id);
        ui.rebuild = true;
    }
    if r.ui_step >= steps.len() || r.clock < steps[r.ui_step].0 {
        return;
    }
    let action = steps[r.ui_step].1;
    let mut found = false;
    for (a, mut interaction) in &mut widgets {
        if *a == action {
            *interaction = Interaction::Pressed;
            found = true;
            break;
        }
    }
    assert!(found, "Review widget is absent: {action:?}");
    let event = serde_json::json!({"at":r.clock,"action":format!("{action:?}"),"time":game.time,"ore":game.ore,
        "tech":game.tech,"macro":game.macro_map,"strategies":game.legions.iter().map(|l|l.strategy).collect::<Vec<_>>()});
    r.ui_events.push(event);
    r.ui_step += 1;
}
