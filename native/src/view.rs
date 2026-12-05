use crate::{art::Art, model::*, ui::Ui};
use bevy::{camera::Viewport, prelude::*, window::PrimaryWindow};
use std::collections::{HashMap, HashSet};
#[derive(Component)]
pub struct WorldCamera;
#[derive(Component)]
pub struct StaticVisual;
#[derive(Component)]
pub struct DynamicVisual;
#[derive(Resource, Default)]
pub struct Visuals {
    view: Option<usize>,
    revision: u64,
    entities: HashMap<(u64, u8), Entity>,
}
pub fn setup(mut commands: Commands) {
    commands.spawn((Camera2d, WorldCamera, Transform::from_xyz(660., -1100., 0.)));
}
pub fn cameras(
    window: Single<&Window, With<PrimaryWindow>>,
    ui: Res<Ui>,
    mut camera: Single<(&mut Camera, &mut Transform, &mut Projection), With<WorldCamera>>,
) {
    let (cam, t, projection) = &mut *camera;
    let sf = window.scale_factor();
    let top = 36.;
    let bottom = 158.;
    cam.viewport = Some(Viewport {
        physical_position: UVec2::new(0, (top * sf) as u32),
        physical_size: UVec2::new(
            window.physical_width(),
            ((window.height() - top - bottom).max(100.) * sf) as u32,
        ),
        ..default()
    });
    t.translation.x = ui.camera.x;
    t.translation.y = -ui.camera.y;
    if let Projection::Orthographic(p) = &mut **projection {
        p.scale = ui.zoom;
    }
}
fn transform(p: Vec2, z: f32) -> Transform {
    Transform::from_xyz(p.x, -p.y, z)
}
pub fn render(
    mut commands: Commands,
    game: Res<Game>,
    art: Res<Art>,
    ui: Res<Ui>,
    mut cache: ResMut<Visuals>,
    statics: Query<Entity, With<StaticVisual>>,
    mut visuals: Query<(&mut Sprite, &mut Transform), With<DynamicVisual>>,
    mut gizmos: Gizmos,
) {
    let r = &game.regions[game.view];
    if cache.view != Some(game.view) || cache.revision != r.revision {
        for e in &statics {
            commands.entity(e).despawn();
        }
        cache.view = Some(game.view);
        cache.revision = r.revision;
        let mut sprite = Sprite::from_image(
            art.textures[if game.view < 6 { "forest" } else { "ember" }].clone(),
        );
        sprite.custom_size = Some(WORLD);
        commands.spawn((sprite, transform(WORLD * 0.5, -20.), StaticVisual));
        for b in &r.buildings {
            if b.kind == Kind::Nest && b.hp <= 0. {
                continue;
            }
            let (sprite, delta) = art.sprite("structures", b.kind.art(), b.kind.width());
            let depth = crate::nav::body(b.kind).down * 0.6;
            commands.spawn((
                Sprite {
                    image: art.shadow.clone(),
                    custom_size: Some(Vec2::new(
                        b.kind.width() * 1.15,
                        crate::nav::body(b.kind).down * 1.6,
                    )),
                    ..default()
                },
                transform(b.pos + Vec2::Y * 3., -2.),
                StaticVisual,
            ));
            commands.spawn((
                sprite,
                transform(b.pos + delta + Vec2::Y * depth, 10. + b.pos.y / 10000.),
                StaticVisual,
            ));
        }
    }
    let mut wanted = HashSet::new();
    let mut specs = Vec::new();
    for u in game.units.iter().filter(|u| u.region == game.view) {
        let moving = u.moving;
        let col = if moving {
            1 + (u.gait * 6.) as usize % 6
        } else {
            0
        };
        let combat = if game.time < u.hit_until {
            Some(3)
        } else if !moving && game.time - u.shot_at < 0.09 {
            Some(1)
        } else if !moving && game.time - u.shot_at < 0.19 {
            Some(2)
        } else if !moving && u.aim > 0.1 {
            Some(0)
        } else {
            None
        };
        let (key, index, height) = if u.worker {
            ("worker", [1, 2, 5, 8, 7, 6, 3, 0][u.facing], 30.)
        } else if let Some(frame) = combat {
            (combat_key(u), u.facing * 8 + frame, actor_height(u))
        } else if u.enemy {
            (
                "creature",
                u.facing * 8 + if game.time - u.shot_at < 0.2 { 7 } else { col },
                25.,
            )
        } else if u.hero {
            (
                ["hero0", "hero1", "hero2"][u.legion],
                u.facing * 8 + if !moving && u.aim > 0.1 { 7 } else { col },
                35.,
            )
        } else {
            ("walk", u.facing * 8 + col, 27.)
        };
        let (sprite, delta) = art.sprite(key, index, height);
        specs.push((
            (u.id, 0),
            sprite,
            transform(u.pos + delta, 10. + u.pos.y / 10000.),
        ));
        specs.push((
            (u.id, 1),
            Sprite {
                image: art.shadow.clone(),
                custom_size: Some(Vec2::new(if u.hero { 28. } else { 20. }, 9.)),
                ..default()
            },
            transform(u.pos, -1.),
        ));
        if !u.enemy && !u.worker && u.legion == game.selected {
            let c = [
                Color::srgb(0.49, 0.86, 0.67),
                Color::srgb(0.84, 0.72, 0.44),
                Color::srgb(0.68, 0.6, 0.85),
            ][u.legion];
            gizmos.ellipse_2d(
                Isometry2d::from_translation(Vec2::new(u.pos.x, -u.pos.y)),
                Vec2::new(if u.hero { 12. } else { 8. }, 5.),
                c,
            );
        }
    }
    for corpse in game
        .corpses
        .iter()
        .filter(|c| c.unit.region == game.view && !c.unit.worker)
    {
        let u = &corpse.unit;
        let frame = 4 + (corpse.age / 0.13).min(3.) as usize;
        let (mut sprite, delta) = art.sprite(combat_key(u), u.facing * 8 + frame, actor_height(u));
        let alpha = ((4.5 - corpse.age) / 1.2).clamp(0., 1.);
        sprite.color = Color::srgba(1., 1., 1., alpha);
        specs.push((
            (u.id, 4),
            sprite,
            transform(u.pos + delta, 9. + u.pos.y / 10000.),
        ));
    }
    for p in game.shots.iter().filter(|p| p.region == game.view) {
        let k = (p.age / p.duration).min(1.);
        let arc = match p.kind {
            Weapon::Shell => 13.,
            Weapon::Acid => 20.,
            _ => 0.,
        } * (k * std::f32::consts::PI).sin();
        let point = p.from.lerp(p.to, k) - Vec2::Y * arc;
        let color = match p.kind {
            Weapon::Rifle => Color::srgb(1., 0.9, 0.65),
            Weapon::Ion => Color::srgb(0.55, 0.8, 1.),
            Weapon::Shell => Color::srgb(1., 0.7, 0.3),
            Weapon::Acid => Color::srgb(0.65, 0.8, 0.35),
        };
        if p.kind == Weapon::Rifle {
            let tail = (p.to - p.from).normalize_or_zero() * 7.;
            gizmos.line_2d(
                Vec2::new(point.x, -point.y),
                Vec2::new(point.x - tail.x, -point.y + tail.y),
                color,
            );
        } else {
            gizmos.circle_2d(
                Isometry2d::from_translation(Vec2::new(point.x, -point.y)),
                2.5,
                color,
            );
        }
    }
    for e in game.effects.iter().filter(|e| e.region == game.view) {
        let f = (e.age / e.life * 8.).min(7.) as usize;
        let frame = &art.frames["fx"][e.row * 8 + f];
        let mut sprite = Sprite::from_image(art.textures["fx"].clone());
        sprite.rect = Some(frame.rect);
        sprite.custom_size = Some(Vec2::splat(e.size));
        sprite.color = Color::srgba(1., 1., 1., 1. - e.age / e.life * 0.5);
        specs.push(((e.id, 2), sprite, transform(e.pos, 25.)));
    }
    if let Some(crate::ui::Armed::Build(kind)) = ui.armed {
        if let Some(p) = ui.pointer {
            let valid = game.placement(kind, p);
            let point = crate::nav::snap(kind, p);
            let (mut sprite, delta) = art.sprite("structures", kind.art(), kind.width());
            sprite.color = Color::srgba(1., 1., 1., 0.65);
            specs.push(((0, 3), sprite, transform(point + delta, 30.)));
            gizmos.rect_2d(
                Isometry2d::from_translation(Vec2::new(point.x, -point.y)),
                crate::nav::tiles(kind),
                if valid.is_ok() {
                    Color::srgb(0.65, 0.9, 0.6)
                } else {
                    Color::srgb(0.9, 0.45, 0.35)
                },
            );
        }
    }
    if let Some(p) = game.legions[game.selected].order.point {
        if game.legions[game.selected].order.region == game.view {
            gizmos.rect_2d(
                Isometry2d::from_translation(Vec2::new(p.x, -p.y)),
                Vec2::splat(22.),
                Color::srgb(0.8, 0.75, 0.5),
            );
        }
    }
    for (key, sprite, t) in specs {
        wanted.insert(key);
        if let Some(e) = cache.entities.get(&key) {
            if let Ok((mut s, mut old_t)) = visuals.get_mut(*e) {
                *s = sprite;
                *old_t = t;
            }
        } else {
            let e = commands.spawn((sprite, t, DynamicVisual)).id();
            cache.entities.insert(key, e);
        }
    }
    cache.entities.retain(|key, e| {
        if !wanted.contains(key) {
            commands.entity(*e).despawn();
            false
        } else {
            true
        }
    });
}
fn combat_key(u: &Unit) -> &'static str {
    if u.enemy {
        "combat_enemy"
    } else if u.hero {
        ["combat0", "combat1", "combat2"][u.legion]
    } else {
        "combat_infantry"
    }
}
fn actor_height(u: &Unit) -> f32 {
    if u.hero {
        35.
    } else if u.enemy {
        25.
    } else {
        27.
    }
}
