use bevy::{
    asset::RenderAssetUsages,
    prelude::*,
    render::render_resource::{Extent3d, TextureDimension, TextureFormat},
};
use std::{collections::HashMap, path::PathBuf};
#[derive(Clone)]
pub struct Frame {
    pub rect: Rect,
    pub anchor: Vec2,
    pub measure: f32,
}
#[derive(Resource)]
pub struct Art {
    pub textures: HashMap<&'static str, Handle<Image>>,
    pub frames: HashMap<&'static str, Vec<Frame>>,
    pub font: Handle<Font>,
    pub shadow: Handle<Image>,
}
pub fn asset_root() -> PathBuf {
    if let Some(p) = std::env::var_os("LAZY_STARCRAFT_ASSETS") {
        return PathBuf::from(p);
    }
    if let Ok(p) = std::env::current_exe() {
        let p = p.parent().unwrap().join("../Resources/assets");
        if p.is_dir() {
            return p;
        }
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../prototype/dist/assets")
}
pub fn setup(
    mut commands: Commands,
    server: Res<AssetServer>,
    mut images: ResMut<Assets<Image>>,
    mut fonts: ResMut<Assets<Font>>,
) {
    let root = asset_root();
    let mut textures = HashMap::new();
    let mut frames = HashMap::new();
    for (key, file, cols, rows) in [
        ("forest", "terrain-verdant-v6.png", 1, 1),
        ("ember", "terrain-ember-v6.png", 1, 1),
        ("structures", "structures-v3.png", 4, 2),
        ("walk", "infantry-actions-v5.png", 8, 8),
        ("fire", "infantry-fire-v5.png", 4, 8),
        ("creature", "creature-actions-v5.png", 8, 8),
        ("death", "infantry-death-source-v5.png", 8, 8),
        ("worker", "worker-directions-v5.png", 3, 3),
        ("fx", "weapon-fx-v5.png", 8, 4),
        ("hero0", "hero-assault-v6.png", 8, 8),
        ("hero1", "hero-bastion-v6.png", 8, 8),
        ("hero2", "hero-scout-v6.png", 8, 8),
        ("combat0", "hero-assault-combat-v7.png", 8, 8),
        ("combat1", "hero-bastion-combat-v7.png", 8, 8),
        ("combat2", "hero-scout-combat-v7.png", 8, 8),
        ("combat_enemy", "creature-combat-v7.png", 8, 8),
        ("combat_infantry", "infantry-combat-v7.png", 8, 8),
        ("hud", "hud-v2.png", 3, 2),
    ] {
        textures.insert(key, server.load(file));
        if key == "forest" || key == "ember" {
            continue;
        }
        let image = image::open(root.join(file))
            .expect("read existing artwork")
            .into_rgba8();
        let cw = image.width() as f32 / cols as f32;
        let ch = image.height() as f32 / rows as f32;
        let mut list = Vec::new();
        let mut heights = Vec::new();
        for row in 0..rows {
            let mut baseline = Vec::new();
            let mut anchor = cw / 2.;
            let start = list.len();
            for col in 0..cols {
                let (x, width) = if key == "structures" {
                    [(0., 416.), (416., 368.), (784., 400.), (1184., 352.)][col]
                } else {
                    (col as f32 * cw, cw)
                };
                let y = row as f32 * ch;
                let mut lo = Vec2::new(width, ch);
                let mut hi = Vec2::ZERO;
                for py in 0..ch as u32 {
                    for px in 0..width as u32 {
                        if image.get_pixel(
                            (x as u32 + px).min(image.width() - 1),
                            (y as u32 + py).min(image.height() - 1),
                        )[3] > 220
                        {
                            lo = lo.min(Vec2::new(px as f32, py as f32));
                            hi = hi.max(Vec2::new(px as f32 + 1., py as f32 + 1.));
                        }
                    }
                }
                if lo.x >= hi.x {
                    lo = Vec2::ZERO;
                    hi = Vec2::new(width, ch);
                }
                if key == "structures" || key == "worker" {
                    let rect = Rect::from_corners(Vec2::new(x, y) + lo, Vec2::new(x, y) + hi);
                    list.push(Frame {
                        rect,
                        anchor: Vec2::new(rect.width() / 2., rect.height()),
                        measure: if key == "structures" {
                            rect.width()
                        } else {
                            rect.height().max(rect.width())
                        },
                    });
                } else {
                    if col == 0 {
                        let mut total = 0.;
                        let mut n = 0.;
                        for py in lo.y as u32..(lo.y + (hi.y - lo.y) * 0.3) as u32 {
                            for px in lo.x as u32..hi.x as u32 {
                                if image.get_pixel(
                                    (x as u32 + px).min(image.width() - 1),
                                    (y as u32 + py).min(image.height() - 1),
                                )[3] > 220
                                {
                                    total += px as f32;
                                    n += 1.;
                                }
                            }
                        }
                        if n > 0. {
                            anchor = total / n;
                        }
                    }
                    // Register falling frames against the standing ground plane.
                    // Their shorter silhouette must not rescale or recenter the actor.
                    if !(key.starts_with("combat") && col >= 4 || key == "death" && col == 7) {
                        baseline.push(hi.y);
                        heights.push(hi.y - lo.y);
                    }
                    list.push(Frame {
                        rect: Rect::from_corners(Vec2::new(x, y), Vec2::new(x + width, y + ch)),
                        anchor: Vec2::ZERO,
                        measure: ch,
                    });
                }
            }
            if key != "structures" && key != "worker" {
                baseline.sort_by(f32::total_cmp);
                let ground = baseline[baseline.len() / 2];
                for f in &mut list[start..] {
                    f.anchor = Vec2::new(anchor, ground);
                }
            }
        }
        if key != "structures" && key != "worker" && key != "fx" && key != "hud" {
            heights.sort_by(f32::total_cmp);
            let measure = heights[heights.len() / 2];
            for f in &mut list {
                f.measure = measure;
            }
        }
        frames.insert(key, list);
    }
    let font = fs_font()
        .and_then(|b| Font::try_from_bytes(b).ok())
        .map(|font| fonts.add(font))
        .unwrap_or_default();
    let mut data = Vec::new();
    for y in 0..32 {
        for x in 0..64 {
            let r = ((x as f32 - 31.5) / 32.).powi(2) + ((y as f32 - 15.5) / 16.).powi(2);
            data.extend_from_slice(&[3, 8, 7, ((1. - r).max(0.).powi(2) * 110.) as u8]);
        }
    }
    let shadow = images.add(Image::new(
        Extent3d {
            width: 64,
            height: 32,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        data,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::default(),
    ));
    commands.insert_resource(Art {
        textures,
        frames,
        font,
        shadow,
    });
}
fn fs_font() -> Option<Vec<u8>> {
    for p in [
        "/System/Library/Fonts/STHeiti Medium.ttc",
        "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    ] {
        if let Ok(b) = std::fs::read(p) {
            return Some(b);
        }
    }
    None
}
impl Art {
    pub fn building(&self, kind: crate::model::Kind) -> (Sprite, Vec2) {
        let (sprite, delta) = self.sprite("structures", kind.art(), kind.width());
        (sprite, delta + Vec2::Y * kind.ground_front())
    }
    pub fn building_bounds(&self, kind: crate::model::Kind) -> Rect {
        let f = &self.frames["structures"][kind.art()];
        let size = f.rect.size() * (kind.width() / f.measure);
        Rect::from_corners(
            Vec2::new(-size.x * 0.5, kind.ground_front() - size.y),
            Vec2::new(size.x * 0.5, kind.ground_front()),
        )
    }
    pub fn sprite(&self, key: &str, index: usize, size: f32) -> (Sprite, Vec2) {
        let f = &self.frames[key][index];
        let scale = size / f.measure;
        let dimensions = Vec2::new(f.rect.width(), f.rect.height());
        let mut sprite = Sprite::from_image(self.textures[key].clone());
        sprite.rect = Some(f.rect);
        sprite.custom_size = Some(dimensions * scale);
        (sprite, (dimensions * 0.5 - f.anchor) * scale)
    }
    pub fn ui_image(&self, key: &str, index: usize) -> ImageNode {
        let f = &self.frames[key][index];
        let mut image = ImageNode::new(self.textures[key].clone());
        image.rect = Some(f.rect);
        image
    }
}
