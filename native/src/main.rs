mod art;
mod battle;
mod model;
mod nav;
mod review;
mod sound;
mod terrain_data;
mod ui;
mod view;
use bevy::{
    camera::visibility::RenderLayers,
    prelude::*,
    render::view::screenshot::{Screenshot, save_to_disk},
};
use model::Game;
#[derive(Resource, Default)]
struct Runtime {
    save_clock: f32,
    capture_clock: f32,
    captured: bool,
}
fn main() {
    let args = std::env::args().collect::<Vec<_>>();
    if args.iter().any(|s| s == "--benchmark") {
        benchmark();
        return;
    }
    let mut state = if args
        .iter()
        .any(|s| s == "--fresh-session" || s.starts_with("--review="))
    {
        Game::fresh()
    } else {
        Game::load()
    };
    sound::enforce_mute(&mut state);
    let mut interface = ui::Ui::for_game(&state);
    let review = review::configure(&args, &mut state, &mut interface);
    let size = args
        .iter()
        .find_map(|a| a.strip_prefix("--window=")?.split_once('x'))
        .and_then(|(w, h)| Some((w.parse::<u32>().ok()?, h.parse::<u32>().ok()?)))
        .unwrap_or((1280, 820));
    let mut plugins = DefaultPlugins
        .set(AssetPlugin {
            file_path: art::asset_root().to_string_lossy().into(),
            ..default()
        })
        .set(WindowPlugin {
            primary_window: Some(Window {
                title: "Lazy Starcraft · 星海远征".into(),
                resolution: size.into(),
                resize_constraints: bevy::window::WindowResizeConstraints {
                    min_width: 1000.,
                    min_height: 640.,
                    ..default()
                },
                resizable: true,
                focused: false,
                visible: !args
                    .iter()
                    .any(|s| s.starts_with("--review=") && s != "--review=launch"),
                ..default()
            }),
            ..default()
        });
    if sound::DEVELOPMENT_MUTED {
        // No output device is opened, in debug AND optimized development builds.
        plugins = plugins.disable::<bevy::audio::AudioPlugin>();
    }
    let mut app = App::new();
    app.insert_resource(state)
        .init_resource::<nav::Navigator>()
        .insert_resource(interface)
        .init_resource::<view::Visuals>()
        .init_resource::<Runtime>()
        .insert_resource(Time::<Fixed>::from_hz(30.))
        .insert_resource(bevy::winit::WinitSettings::game())
        .insert_resource(GlobalVolume::new(bevy::audio::Volume::Linear(0.)))
        .add_plugins(plugins)
        .add_systems(Startup, (art::setup, view::setup, ui_camera).chain())
        .add_systems(FixedUpdate, simulate)
        .add_systems(
            Update,
            (
                review::widgets,
                ui::buttons,
                ui::input,
                ui::refresh_minimap,
                ui::rebuild,
                ui::labels,
                ui::selection_style,
                view::cameras,
                view::render,
                persistence,
                review::advance,
            )
                .chain(),
        );
    if let Some(review) = review {
        app.insert_resource(review);
    }
    if !sound::DEVELOPMENT_MUTED {
        app.add_systems(Startup, sound::setup)
            .add_systems(Update, sound::control);
    }
    app.run();
}
fn ui_camera(mut commands: Commands) {
    commands.spawn((
        Camera2d,
        Camera {
            order: 1,
            clear_color: ClearColorConfig::None,
            ..default()
        },
        RenderLayers::layer(1),
        IsDefaultUiCamera,
    ));
}
fn simulate(mut game: ResMut<Game>, mut nav: ResMut<nav::Navigator>, time: Res<Time<Fixed>>) {
    let dt = time.delta_secs();
    let count = game.speed as usize;
    for _ in 0..count {
        game.tick(dt, &mut nav);
    }
}
fn persistence(
    mut game: ResMut<Game>,
    mut run: ResMut<Runtime>,
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mut close: MessageReader<bevy::window::WindowCloseRequested>,
    mut commands: Commands,
) {
    run.save_clock += time.delta_secs();
    run.capture_clock += time.delta_secs();
    let args = std::env::args().collect::<Vec<_>>();
    let closing = close.read().next().is_some();
    if (closing || run.save_clock > 4.)
        && !args
            .iter()
            .any(|s| s == "--fresh-session" || s.starts_with("--review="))
    {
        if let Err(e) = game.save() {
            warn!("Save failed: {e}");
        }
        run.save_clock = 0.;
    }
    if keys.just_pressed(KeyCode::F12)
        || !run.captured && run.capture_clock > 6. && args.iter().any(|s| s == "--capture")
    {
        // Keep app-generated files in Application Support. Writing captures
        // back to the external source checkout can block on macOS file access.
        let path = std::env::var_os("LAZY_STARCRAFT_CAPTURE")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|| {
                model::save_path()
                    .parent()
                    .unwrap()
                    .join("captures/native-window.png")
            });
        if let Some(parent) = path.parent() {
            if let Err(e) = std::fs::create_dir_all(parent) {
                warn!("Cannot create capture directory: {e}");
                run.captured = true;
                return;
            }
        }
        commands
            .spawn(Screenshot::primary_window())
            .observe(save_to_disk(path));
        run.captured = true;
    }
}
fn benchmark() {
    let mut game = Game::fresh();
    let mut nav = nav::Navigator::default();
    let raids = std::env::args().any(|s| s == "--raids");
    if !raids {
        for r in &mut game.regions {
            r.raid = 100000.;
        }
    }
    for l in 0..3 {
        game.assign(
            l,
            model::Order {
                region: 1,
                goal: model::Goal::Attack,
                point: None,
                target: None,
            },
        );
    }
    let start = std::time::Instant::now();
    let mut max = std::time::Duration::ZERO;
    let mut captured_at = None;
    for _ in 0..5400 {
        let now = std::time::Instant::now();
        game.tick(1. / 30., &mut nav);
        max = max.max(now.elapsed());
        if game.regions[1].owned && captured_at.is_none() {
            captured_at = Some(game.time);
        }
    }
    println!(
        "{}",
        serde_json::json!({
            "simulated_seconds":180,
            "wall_ms":start.elapsed().as_millis(),
            "max_step_us":max.as_micros(),
            "capture":game.regions[1].capture,
            "captured_at_seconds":captured_at,
            "active_units":game.units.len(),
            "nests":game.regions[1].buildings.iter().filter(|b|b.kind==model::Kind::Nest).map(|b|b.hp).collect::<Vec<_>>(),
            "raids_enabled":raids,
            "build_profile":if cfg!(debug_assertions) {"debug"} else {"release"},
            "engine":"Rust native"
        })
    );
}
