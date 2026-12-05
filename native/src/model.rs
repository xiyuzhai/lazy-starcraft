use crate::nav::{self, Body, Geometry, Navigator};
use bevy::prelude::*;
use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
pub const WORLD: Vec2 = Vec2::new(3072., 2048.);
pub const HOME: Vec2 = Vec2::new(448., 1024.);
pub const NAMES: [&str; 12] = [
    "曙光港",
    "孢子林地",
    "翡翠滩头",
    "雾原哨站",
    "巨木圣所",
    "风暴之眼",
    "余烬登陆场",
    "赤铜矿脉",
    "熔岩兽巢",
    "黑曜前哨",
    "遗忘熔炉",
    "裂谷之心",
];
pub const HEROES: [&str; 3] = ["烬锋", "铁壁", "夜隼"];
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Kind {
    Core,
    Mine,
    Barracks,
    Tower,
    Ion,
    Nest,
}
impl Kind {
    pub fn name(self) -> &'static str {
        match self {
            Self::Core => "指挥中心",
            Self::Mine => "采矿站",
            Self::Barracks => "兵营",
            Self::Tower => "哨戒塔",
            Self::Ion => "离子塔",
            Self::Nest => "巢穴",
        }
    }
    pub fn cost(self) -> (f32, f32) {
        match self {
            Self::Core => (80., 0.),
            Self::Mine => (40., 0.),
            Self::Barracks => (55., 0.),
            Self::Tower => (25., 0.),
            Self::Ion => (110., 30.),
            Self::Nest => (0., 0.),
        }
    }
    pub fn art(self) -> usize {
        match self {
            Self::Core => 0,
            Self::Mine => 1,
            Self::Barracks => 2,
            Self::Tower => 3,
            Self::Ion => 4,
            Self::Nest => 5,
        }
    }
    pub fn width(self) -> f32 {
        // Visible artwork, not collision dimensions or construction tiles.
        // Keep the headquarters substantial and infantry at human scale.
        [160., 128., 136., 48., 56., 128.][self.art()]
    }
    pub fn ground_front(self) -> f32 {
        nav::body(self).down
    }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Goal {
    Attack,
    Guard,
    Harass,
}
impl Goal {
    pub fn name(self) -> &'static str {
        match self {
            Self::Attack => "进攻",
            Self::Guard => "守卫",
            Self::Harass => "骚扰",
        }
    }
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Order {
    pub region: usize,
    pub goal: Goal,
    pub point: Option<Vec2>,
    pub target: Option<u64>,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Legion {
    pub order: Order,
    pub planned: Option<Order>,
    pub strategy: [bool; 2],
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Job {
    pub legion: usize,
    pub hero: bool,
    pub left: f32,
    pub total: f32,
    pub cost: f32,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Building {
    pub id: u64,
    pub kind: Kind,
    pub pos: Vec2,
    pub level: u8,
    pub auto: bool,
    pub next_upgrade: f32,
    pub manual: bool,
    pub hp: f32,
    pub max: f32,
    pub next_shot: f32,
    pub job: Option<Job>,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Region {
    pub owned: bool,
    pub visited: bool,
    pub level: u8,
    pub development: f32,
    pub capture: f32,
    pub hp: f32,
    pub shield: f32,
    pub raid: f32,
    pub buildings: Vec<Building>,
    pub cursor: usize,
    pub revision: u64,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Unit {
    pub id: u64,
    pub region: usize,
    pub legion: usize,
    pub hero: bool,
    pub enemy: bool,
    pub worker: bool,
    pub slot: usize,
    pub pos: Vec2,
    pub hp: f32,
    pub max: f32,
    pub angle: f32,
    pub facing: usize,
    pub moving: bool,
    pub turning: bool,
    pub gait: f32,
    pub speed: f32,
    pub cooldown: f32,
    pub shot_at: f32,
    #[serde(default)]
    pub hit_until: f32,
    pub aim: f32,
    pub burst: u8,
    pub burst_wait: f32,
    pub retreat: bool,
    pub stuck: f32,
    pub progress: Vec2,
    pub flanked: bool,
    pub ability: f32,
    pub wait: f32,
    pub leg: usize,
}
impl Unit {
    /// Shared by locomotion, combat, corpses and weapon attachment points.
    /// Workers use their longest axis; other actors use standing height.
    pub fn visual_size(&self) -> f32 {
        if self.worker {
            26.
        } else if self.hero {
            29.
        } else {
            22.
        }
    }
    pub fn muzzle_offset(&self) -> Vec2 {
        [
            Vec2::new(2., -21.),
            Vec2::new(8., -20.),
            Vec2::new(12., -17.5),
            Vec2::new(10., -13.),
            Vec2::new(3., -11.),
            Vec2::new(-8., -13.),
            Vec2::new(-12., -17.5),
            Vec2::new(-8., -20.),
        ][self.facing]
            * (self.visual_size() / 27.)
    }
    pub fn body(&self) -> Body {
        Body::unit(self.hero, self.worker, self.enemy)
    }
}
#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
pub enum Weapon {
    Rifle,
    Shell,
    Ion,
    Acid,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Shot {
    pub id: u64,
    pub region: usize,
    pub kind: Weapon,
    pub from: Vec2,
    // Cosmetic attachment point must not change travel time or combat outcomes.
    #[serde(default)]
    pub visual_from: Option<Vec2>,
    pub to: Vec2,
    pub age: f32,
    pub duration: f32,
    pub damage: f32,
    pub target: u64,
    pub nest: bool,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Effect {
    pub id: u64,
    pub region: usize,
    pub pos: Vec2,
    pub row: usize,
    pub age: f32,
    pub life: f32,
    pub size: f32,
}
#[derive(Clone)]
pub struct Corpse {
    pub unit: Unit,
    pub age: f32,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Research {
    pub tech: usize,
    pub finish: f32,
}
#[derive(Resource, Clone, Serialize, Deserialize)]
pub struct Game {
    pub version: u32,
    pub time: f32,
    pub ore: f32,
    pub crystal: f32,
    pub energy: f32,
    pub xp: u32,
    pub serial: u64,
    pub selected: usize,
    pub view: usize,
    pub macro_map: bool,
    pub paused: bool,
    pub speed: f32,
    pub music: bool,
    pub volume: f32,
    pub cooldown: [f32; 3],
    pub surge: f32,
    pub tech: [u8; 3],
    pub research: Option<Research>,
    pub legions: Vec<Legion>,
    pub regions: Vec<Region>,
    pub units: Vec<Unit>,
    pub shots: Vec<Shot>,
    pub effects: Vec<Effect>,
    #[serde(skip)]
    pub corpses: Vec<Corpse>,
    pub saved_at: u64,
    #[serde(skip)]
    pub rates: Vec2,
    #[serde(skip)]
    pub economy_dirty: bool,
    #[serde(skip)]
    pub next_slow: f32,
    #[serde(skip)]
    pub tower_candidates: usize,
    #[serde(skip)]
    pub save_error: String,
}
impl Default for Game {
    fn default() -> Self {
        Self::fresh()
    }
}
pub fn timestamp() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
pub fn save_path() -> PathBuf {
    let root = std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    root.join("Library/Application Support/LazyStarcraft/native-v1.json")
}
impl Game {
    pub fn id(&mut self) -> u64 {
        self.serial += 1;
        self.serial
    }
    pub fn fresh() -> Self {
        let mut s = Self {
            version: 1,
            time: 0.,
            ore: 200.,
            crystal: 45.,
            energy: 100.,
            xp: 0,
            serial: 0,
            selected: 0,
            view: 0,
            macro_map: false,
            paused: false,
            speed: 1.,
            music: false,
            volume: 0.,
            cooldown: [0.; 3],
            surge: 0.,
            tech: [0; 3],
            research: None,
            legions: Vec::new(),
            regions: Vec::new(),
            units: Vec::new(),
            shots: Vec::new(),
            effects: Vec::new(),
            corpses: Vec::new(),
            saved_at: timestamp(),
            rates: Vec2::ZERO,
            economy_dirty: true,
            next_slow: 0.,
            tower_candidates: 0,
            save_error: String::new(),
        };
        for i in 0..12 {
            s.regions.push(Region {
                owned: i == 0,
                visited: i == 0,
                level: 1,
                development: 0.,
                capture: if i == 0 { 100. } else { 0. },
                hp: 800.,
                shield: 0.,
                raid: 30.,
                buildings: Vec::new(),
                cursor: 2,
                revision: 0,
            });
            if i > 0 {
                for p in [
                    Vec2::new(2512., 448.),
                    Vec2::new(2640., 1056.),
                    Vec2::new(2400., 1632.),
                ] {
                    s.add_building(i, Kind::Nest, p);
                }
            }
        }
        for (k, p) in [
            (Kind::Core, HOME),
            (Kind::Mine, Vec2::new(256., 928.)),
            (Kind::Barracks, Vec2::new(448., 1184.)),
            (Kind::Tower, Vec2::new(640., 1024.)),
        ] {
            s.add_building(0, k, p);
        }
        for l in 0..3 {
            s.legions.push(Legion {
                order: Order {
                    region: 0,
                    goal: Goal::Guard,
                    point: None,
                    target: None,
                },
                planned: None,
                strategy: [false; 2],
            });
            for i in 0..13 {
                let p = HOME
                    + Vec2::new(
                        180. + (i % 4) as f32 * 42.,
                        l as f32 * 200. + (i / 4) as f32 * 42.,
                    );
                s.add_unit(l, 0, i, i == 12, false, false, p);
            }
        }
        s.workers(0);
        s
    }
    pub fn add_building(&mut self, r: usize, kind: Kind, pos: Vec2) -> u64 {
        let id = self.id();
        let hp = if kind == Kind::Nest {
            180. + (r % 6 / 2 + r / 6 * 2) as f32 * 35.
        } else {
            800.
        };
        self.regions[r].buildings.push(Building {
            id,
            kind,
            pos,
            level: 1,
            auto: kind != Kind::Ion && kind != Kind::Nest,
            next_upgrade: self.time + 55.,
            manual: false,
            hp,
            max: hp,
            next_shot: 0.,
            job: None,
        });
        self.regions[r].revision += 1;
        self.economy_dirty = true;
        id
    }
    pub fn add_unit(
        &mut self,
        l: usize,
        r: usize,
        slot: usize,
        hero: bool,
        enemy: bool,
        worker: bool,
        pos: Vec2,
    ) -> u64 {
        let id = self.id();
        let max = if enemy {
            43. + (r % 6) as f32 * 5.
        } else if hero {
            [220., 340., 170.][l]
        } else if worker {
            1.
        } else {
            if l == 1 { 55. } else { 40. }
        };
        let b = Body::unit(hero, worker, enemy);
        let geom = Geometry::new(r, &self.regions[r].buildings, self.regions[r].revision);
        let occupied = self
            .units
            .iter()
            .filter(|u| u.region == r)
            .map(|u| (u.pos, u.body()))
            .collect::<Vec<_>>();
        let pos = geom.nearest(pos, b, &occupied);
        self.units.push(Unit {
            id,
            region: r,
            legion: l,
            hero,
            enemy,
            worker,
            slot,
            pos,
            hp: max,
            max,
            angle: std::f32::consts::FRAC_PI_2,
            facing: 2,
            moving: false,
            turning: false,
            gait: slot as f32 * 0.17,
            speed: 0.,
            cooldown: 0.,
            shot_at: -10.,
            hit_until: 0.,
            aim: 0.,
            burst: 0,
            burst_wait: 0.,
            retreat: false,
            stuck: 0.,
            progress: pos,
            flanked: false,
            ability: 0.,
            wait: slot as f32 * 0.2,
            leg: 0,
        });
        id
    }
    pub fn base(&self, r: usize) -> Vec2 {
        self.regions[r]
            .buildings
            .iter()
            .find(|b| b.kind == Kind::Core)
            .map_or(HOME, |b| b.pos)
    }
    pub fn workers(&mut self, r: usize) {
        if !self.regions[r]
            .buildings
            .iter()
            .any(|b| b.kind == Kind::Core)
        {
            return;
        }
        let n = self
            .units
            .iter()
            .filter(|u| u.region == r && u.worker)
            .count();
        for i in n..6 {
            self.add_unit(
                0,
                r,
                i,
                false,
                false,
                true,
                self.base(r) + Vec2::new(-85., 65. + i as f32 * 28.),
            );
        }
    }
    pub fn unlocked(&self, r: usize) -> bool {
        r < 6 || self.regions.iter().filter(|r| r.owned).count() >= 4
    }
    pub fn assign(&mut self, l: usize, order: Order) {
        if !self.unlocked(order.region) {
            return;
        }
        if self.macro_map {
            self.legions[l].planned = Some(order);
            return;
        }
        let old = self.legions[l].order.region;
        let rid = order.region;
        if old != rid {
            let base = self.base(rid);
            let geom = Geometry::new(
                rid,
                &self.regions[rid].buildings,
                self.regions[rid].revision,
            );
            let mut occ = self
                .units
                .iter()
                .filter(|u| u.region == rid && u.legion != l)
                .map(|u| (u.pos, u.body()))
                .collect::<Vec<_>>();
            for u in self
                .units
                .iter_mut()
                .filter(|u| !u.enemy && !u.worker && u.legion == l)
            {
                u.region = rid;
                u.pos = geom.nearest(
                    base + Vec2::new(
                        180. + (u.slot % 4) as f32 * 42.,
                        l as f32 * 200. + (u.slot / 4) as f32 * 42.,
                    ),
                    u.body(),
                    &occ,
                );
                occ.push((u.pos, u.body()));
                u.progress = u.pos;
                u.stuck = 0.;
                u.flanked = false;
            }
        }
        self.legions[l].order = order;
        self.legions[l].planned = None;
        self.regions[rid].visited = true;
    }
    pub fn toggle_macro(&mut self) {
        self.macro_map = !self.macro_map;
        if !self.macro_map {
            for l in 0..3 {
                if let Some(o) = self.legions[l].planned.take() {
                    self.assign(l, o);
                }
            }
        }
    }
    pub fn placement(&self, kind: Kind, p: Vec2) -> Result<Vec2, &'static str> {
        if self.macro_map {
            return Err("返回战场后建造");
        }
        let p = nav::snap(kind, p);
        let half = nav::tiles(kind) * 0.5;
        if p.min_element() < 16.
            || p.x - half.x < 16.
            || p.y - half.y < 16.
            || p.x + half.x > WORLD.x - 16.
            || p.y + half.y > WORLD.y - 16.
        {
            return Err("超出可建区域");
        }
        let r = &self.regions[self.view];
        if kind == Kind::Core && r.buildings.iter().any(|b| b.kind == kind) {
            return Err("已有指挥中心");
        }
        let (ore, crystal) = kind.cost();
        if self.ore < ore || self.crystal < crystal {
            return Err("资源不足");
        }
        let geom = Geometry::new(self.view, &[], r.revision);
        let bb = Body::new(half.x, half.y, half.x, half.y);
        if !geom.free(p, bb) {
            return Err("地形不可建造");
        }
        if r.buildings.iter().any(|b| {
            if b.kind == Kind::Nest && b.hp <= 0. {
                return false;
            }
            let size = nav::tiles(b.kind) * 0.5;
            nav::overlap(p, bb, b.pos, Body::new(size.x, size.y, size.x, size.y), 0.)
        }) {
            return Err("建筑占地重叠");
        }
        if self
            .units
            .iter()
            .any(|u| u.region == self.view && nav::overlap(p, bb, u.pos, u.body(), 2.))
        {
            return Err("单位正在此处");
        }
        Ok(p)
    }
    pub fn build(&mut self, kind: Kind, p: Vec2) -> Result<u64, &'static str> {
        let p = self.placement(kind, p)?;
        let (a, b) = kind.cost();
        self.ore -= a;
        self.crystal -= b;
        let id = self.add_building(self.view, kind, p);
        if kind == Kind::Core {
            self.workers(self.view);
        }
        Ok(id)
    }
    pub fn upgrade(&mut self, id: u64) -> Result<(), &'static str> {
        let Some(b) = self.regions[self.view]
            .buildings
            .iter_mut()
            .find(|b| b.id == id)
        else {
            return Err("请选择建筑");
        };
        if b.level >= 5 || b.manual {
            return Err("无法升级");
        }
        let cost = if b.kind == Kind::Ion {
            b.level as f32 * 30.
        } else {
            0.
        };
        let crystal = if b.kind == Kind::Ion { 10. } else { 0. };
        if self.ore < cost || self.crystal < crystal {
            return Err("资源不足");
        }
        self.ore -= cost;
        self.crystal -= crystal;
        b.manual = true;
        b.next_upgrade = self.time + 8.;
        Ok(())
    }
    pub fn research(&mut self, k: usize) -> Result<(), &'static str> {
        if self.macro_map || self.research.is_some() || self.tech[k] >= 3 {
            return Err("当前无法研究");
        }
        let n = self.tech[k] as f32 + 1.;
        let ore = [80., 70., 90.][k] * n;
        let crystal = [15., 15., 20.][k] * n;
        if self.ore < ore || self.crystal < crystal {
            return Err("资源不足");
        }
        self.ore -= ore;
        self.crystal -= crystal;
        self.research = Some(Research {
            tech: k,
            finish: self.time + 20.,
        });
        Ok(())
    }
    pub fn cast(&mut self, k: usize) -> Result<(), &'static str> {
        if self.macro_map {
            return Err("返回战场后使用技能");
        }
        let cost = [40., 25., 30.][k];
        if self.energy < cost || self.cooldown[k] > 0. {
            return Err("能量不足或正在冷却");
        }
        self.energy -= cost;
        self.cooldown[k] = [24., 18., 30.][k];
        match k {
            0 => {
                let mut ps = Vec::new();
                for b in &mut self.regions[self.view].buildings {
                    if b.kind == Kind::Nest && b.hp > 0. {
                        b.hp = (b.hp - 100.).max(0.);
                        ps.push(b.pos);
                    }
                }
                for u in &mut self.units {
                    if u.region == self.view && u.enemy {
                        u.hp = 0.;
                        ps.push(u.pos);
                    }
                }
                for p in ps {
                    self.fx(self.view, p, 3, 110.);
                }
                self.regions[self.view].revision += 1;
            }
            1 => {
                self.regions[self.view].hp = 800.;
                self.regions[self.view].shield = 15.;
                for u in &mut self.units {
                    if u.region == self.view && !u.enemy {
                        u.hp = (u.hp + u.max * 0.4).min(u.max);
                    }
                }
            }
            _ => self.surge = 20.,
        }
        Ok(())
    }
    pub fn fx(&mut self, r: usize, p: Vec2, row: usize, size: f32) {
        let id = self.id();
        self.effects.push(Effect {
            id,
            region: r,
            pos: p,
            row,
            age: 0.,
            life: if row == 3 { 0.65 } else { 0.36 },
            size,
        });
    }
    pub fn fire(
        &mut self,
        r: usize,
        from: Vec2,
        to: Vec2,
        target: u64,
        nest: bool,
        damage: f32,
        kind: Weapon,
        visual_from: Option<Vec2>,
    ) {
        let id = self.id();
        let duration = (from.distance(to)
            / match kind {
                Weapon::Rifle => 640.,
                Weapon::Shell => 290.,
                Weapon::Ion => 430.,
                Weapon::Acid => 190.,
            })
        .max(0.08);
        self.shots.push(Shot {
            id,
            region: r,
            kind,
            from,
            visual_from,
            to,
            age: 0.,
            duration,
            damage,
            target,
            nest,
        });
        self.fx(
            r,
            visual_from.unwrap_or(from),
            0,
            if kind == Weapon::Rifle { 12. } else { 20. },
        );
    }
    pub fn load() -> Self {
        let p = save_path();
        if !p.exists() {
            return Self::fresh();
        }
        match fs::read(&p)
            .ok()
            .and_then(|b| serde_json::from_slice::<Self>(&b).ok())
        {
            Some(mut s) if s.regions.len() == 12 && s.legions.len() == 3 && s.ore.is_finite() => {
                crate::sound::enforce_mute(&mut s);
                s.economy_dirty = true;
                s.refresh_rates();
                let offline = timestamp().saturating_sub(s.saved_at).min(28800) as f32;
                if !s.paused && !s.macro_map {
                    s.ore += s.rates.x * offline;
                    s.crystal += s.rates.y * offline;
                    s.energy = (s.energy + offline * 0.8).min(100.);
                    for c in &mut s.cooldown {
                        *c = (*c - offline).max(0.);
                    }
                }
                s
            }
            _ => {
                let mut s = Self::fresh();
                s.save_error = "无法读取原存档，自动保存已停用".into();
                s
            }
        }
    }
    pub fn save(&mut self) -> Result<(), String> {
        crate::sound::enforce_mute(self);
        if !self.save_error.is_empty() {
            return Err(self.save_error.clone());
        }
        self.saved_at = timestamp();
        let p = save_path();
        fs::create_dir_all(p.parent().unwrap()).map_err(|e| e.to_string())?;
        let temp = p.with_extension("tmp");
        let data = serde_json::to_vec(self).map_err(|e| e.to_string())?;
        fs::write(&temp, data).map_err(|e| e.to_string())?;
        fs::rename(&temp, &p).map_err(|e| e.to_string())
    }
    fn refresh_rates(&mut self) {
        if !self.economy_dirty {
            return;
        }
        self.rates = Vec2::ZERO;
        for (i, r) in self.regions.iter().enumerate() {
            if !r.owned {
                continue;
            }
            self.rates.x += (0.3
                + r.level as f32 * 0.09
                + r.buildings
                    .iter()
                    .filter(|b| b.kind == Kind::Mine)
                    .map(|b| 0.35 + b.level as f32 * 0.12)
                    .sum::<f32>())
                * if i < 6 { 1.2 } else { 1. };
            self.rates.y += (0.025 + r.level as f32 * 0.008) * if i >= 6 { 1.5 } else { 1. };
        }
        self.economy_dirty = false;
    }
    pub fn tick(&mut self, dt: f32, nav: &mut Navigator) {
        if self.paused || self.macro_map {
            return;
        }
        self.time += dt;
        self.energy = (self.energy + dt * 0.8).min(100.);
        self.surge = (self.surge - dt).max(0.);
        for c in &mut self.cooldown {
            *c = (*c - dt).max(0.);
        }
        self.refresh_rates();
        let multiplier = if self.surge > 0. { 2. } else { 1. };
        self.ore += self.rates.x * dt * multiplier;
        self.crystal += self.rates.y * dt * multiplier;
        if let Some(job) = &self.research {
            if self.time >= job.finish {
                self.tech[job.tech] += 1;
                self.research = None;
            }
        }
        if self.time >= self.next_slow {
            self.next_slow = self.time + 1.;
            for r in &mut self.regions {
                for b in &mut r.buildings {
                    if b.kind == Kind::Nest
                        || b.level >= 5
                        || !b.auto && !b.manual
                        || b.next_upgrade > self.time
                    {
                        continue;
                    }
                    if b.kind == Kind::Ion && !b.manual {
                        let cost = b.level as f32 * 30.;
                        if self.ore < cost || self.crystal < 10. {
                            b.next_upgrade = self.time + 10.;
                            continue;
                        }
                        self.ore -= cost;
                        self.crystal -= 10.;
                    }
                    b.level += 1;
                    b.manual = false;
                    b.next_upgrade = self.time + 45. + b.level as f32 * 10.;
                    self.economy_dirty = true;
                }
            }
        }
        self.production(dt);
        let mut total_enemies = self.units.iter().filter(|u| u.enemy).count();
        let mut spawn = Vec::new();
        for (rid, r) in self.regions.iter_mut().enumerate() {
            r.shield = (r.shield - dt).max(0.);
            r.hp = (r.hp + dt * 2.5).min(800.);
            if r.owned && r.level < 5 {
                r.development += dt;
                if r.development >= 65. {
                    r.development -= 65.;
                    r.level += 1;
                    self.economy_dirty = true;
                }
            }
            if !r.visited && !r.owned {
                continue;
            }
            r.raid -= dt;
            if r.raid <= 0. {
                r.raid = if r.owned { 60. } else { 35. };
                let local = self
                    .units
                    .iter()
                    .filter(|u| u.region == rid && u.enemy)
                    .count();
                if local < 12 && total_enemies < 72 {
                    let p = r
                        .buildings
                        .iter()
                        .find(|b| b.kind == Kind::Nest && b.hp > 0.)
                        .map_or(Vec2::new(2640., 1056.), |b| b.pos);
                    for k in 0..2 {
                        if total_enemies >= 72 || local + k >= 12 {
                            break;
                        }
                        spawn.push((rid, p + Vec2::new(100. + k as f32 * 30., 70.)));
                        total_enemies += 1;
                    }
                }
            }
        }
        for (r, p) in spawn {
            self.add_unit(0, r, 0, false, true, false, p);
        }
        self.battle(dt, nav);
        let mut hits = Vec::new();
        for p in &mut self.shots {
            p.age += dt;
            if p.age >= p.duration {
                hits.push(p.clone());
            }
        }
        self.shots.retain(|p| p.age < p.duration);
        for p in hits {
            if p.nest {
                if let Some(b) = self.regions[p.region]
                    .buildings
                    .iter_mut()
                    .find(|b| b.id == p.target)
                {
                    let before = b.hp;
                    b.hp = (b.hp - p.damage).max(0.);
                    if before > 0. && b.hp == 0. {
                        self.regions[p.region].revision += 1;
                    }
                }
            } else if let Some(u) = self.units.iter_mut().find(|u| u.id == p.target) {
                u.hp = (u.hp - p.damage).max(0.);
                u.hit_until = self.time + 0.14;
            }
            self.fx(
                p.region,
                p.to,
                if p.kind == Weapon::Shell {
                    3
                } else if p.kind == Weapon::Acid {
                    2
                } else {
                    1
                },
                if p.kind == Weapon::Shell { 42. } else { 22. },
            );
        }
        for corpse in &mut self.corpses {
            corpse.age += dt;
        }
        self.corpses.retain(|c| c.age < 4.5);
        self.units.retain(|u| {
            if u.hp <= 0. {
                self.corpses.push(Corpse {
                    unit: u.clone(),
                    age: 0.,
                });
                nav.forget(u.id);
                false
            } else {
                true
            }
        });
        for e in &mut self.effects {
            e.age += dt;
        }
        self.effects.retain(|e| e.age < e.life);
        for rid in 0..12 {
            let r = &mut self.regions[rid];
            if !r.owned
                && r.visited
                && !r
                    .buildings
                    .iter()
                    .any(|b| b.kind == Kind::Nest && b.hp > 0.)
                && self
                    .units
                    .iter()
                    .any(|u| u.region == rid && !u.enemy && !u.worker)
            {
                r.capture = (r.capture + dt * 8.).min(100.);
                if r.capture >= 100. {
                    r.owned = true;
                    r.hp = 800.;
                    r.raid = 60.;
                    self.ore += 90. + (rid % 6) as f32 * 25.;
                    self.crystal += 18. + (rid % 6) as f32 * 5.;
                    self.xp += 100;
                    self.economy_dirty = true;
                    for (l, legion) in self.legions.iter_mut().enumerate() {
                        if legion.order.region == rid {
                            let us = self
                                .units
                                .iter()
                                .filter(|u| u.legion == l && !u.enemy && !u.worker);
                            let mut p = Vec2::ZERO;
                            let mut n: f32 = 0.;
                            for u in us {
                                p += u.pos;
                                n += 1.;
                            }
                            legion.order = Order {
                                region: rid,
                                goal: Goal::Guard,
                                point: Some(p / n.max(1.)),
                                target: None,
                            };
                        }
                    }
                }
            }
        }
    }
    fn production(&mut self, dt: f32) {
        let mut births = Vec::new();
        for rid in 0..12 {
            let r = &mut self.regions[rid];
            let factories = r
                .buildings
                .iter()
                .enumerate()
                .filter(|(_, b)| b.kind == Kind::Barracks)
                .map(|(i, _)| i)
                .collect::<Vec<_>>();
            for &i in &factories {
                let b = &mut r.buildings[i];
                if let Some(j) = &mut b.job {
                    if self.legions[j.legion].order.region != rid {
                        self.ore += j.cost;
                        b.job = None;
                        continue;
                    }
                    j.left -= dt
                        * (1. + self.tech[2] as f32 * 0.2)
                        * if self.surge > 0. { 2. } else { 1. };
                    if j.left <= 0. {
                        births.push((rid, j.legion, j.hero, b.pos + Vec2::new(65., 52.)));
                        b.job = None;
                    }
                }
            }
            for i in factories {
                if r.buildings[i].job.is_some() {
                    continue;
                }
                for off in 1..=3 {
                    let l = (r.cursor + off) % 3;
                    if self.legions[l].order.region != rid {
                        continue;
                    }
                    let count = self
                        .units
                        .iter()
                        .filter(|u| !u.enemy && !u.worker && u.legion == l && u.hp > 0. && !u.hero)
                        .count()
                        + births
                            .iter()
                            .filter(|(_, bl, h, _)| *bl == l && !*h)
                            .count()
                        + r.buildings
                            .iter()
                            .filter(|b| b.job.as_ref().is_some_and(|j| j.legion == l && !j.hero))
                            .count();
                    let hero = !self
                        .units
                        .iter()
                        .any(|u| u.legion == l && u.hero && u.hp > 0.)
                        && !births.iter().any(|(_, bl, h, _)| *bl == l && *h)
                        && !r
                            .buildings
                            .iter()
                            .any(|b| b.job.as_ref().is_some_and(|j| j.legion == l && j.hero));
                    if !hero && count >= 12 {
                        continue;
                    }
                    let cost = if hero { 25. } else { 5. };
                    let reserve = if l == 0 && self.legions[l].strategy[1] {
                        60.
                    } else {
                        0.
                    };
                    if self.ore - cost < reserve {
                        continue;
                    }
                    self.ore -= cost;
                    let total = if hero { 12. } else { 5. }
                        / (1. + (r.buildings[i].level - 1) as f32 * 0.12);
                    r.buildings[i].job = Some(Job {
                        legion: l,
                        hero,
                        left: total,
                        total,
                        cost,
                    });
                    r.cursor = l;
                    break;
                }
            }
        }
        for (r, l, hero, p) in births {
            let slot = if hero {
                12
            } else {
                (0..12)
                    .find(|i| {
                        !self.units.iter().any(|u| {
                            u.legion == l && !u.hero && !u.enemy && !u.worker && u.slot == *i
                        })
                    })
                    .unwrap_or(0)
            };
            self.add_unit(l, r, slot, hero, false, false, p);
            self.fx(r, p, 1, 24.);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn quiet() -> Game {
        let mut g = Game::fresh();
        for r in &mut g.regions {
            r.raid = 100000.;
        }
        g
    }
    fn steps(g: &mut Game, n: &mut Navigator, seconds: usize) {
        for _ in 0..seconds * 30 {
            g.tick(1. / 30., n);
        }
    }
    #[test]
    fn macro_pauses_the_complete_simulation() {
        let mut g = quiet();
        let mut nav = Navigator::default();
        g.units.retain(|u| u.hero || u.worker || u.slot != 0);
        g.production(0.1);
        g.toggle_macro();
        g.assign(
            0,
            Order {
                region: 1,
                goal: Goal::Attack,
                point: Some(Vec2::new(2200., 400.)),
                target: None,
            },
        );
        assert_eq!(g.legions[0].order.region, 0);
        let before = serde_json::to_value(&g).unwrap();
        steps(&mut g, &mut nav, 60);
        assert_eq!(serde_json::to_value(&g).unwrap(), before);
        g.toggle_macro();
        assert_eq!(g.legions[0].order.region, 1);
        assert_eq!(g.legions[0].order.point, Some(Vec2::new(2200., 400.)));
        g.paused = true;
        g.toggle_macro();
        g.toggle_macro();
        assert!(g.paused);
    }
    #[test]
    fn placement_and_upgrade_costs() {
        let mut g = quiet();
        let p = Vec2::new(900., 1050.);
        let old = g.ore;
        assert!(g.placement(Kind::Tower, p).is_ok());
        assert_eq!(old, g.ore);
        let id = g.build(Kind::Tower, p).unwrap();
        assert_eq!(g.ore, old - 25.);
        assert!(g.build(Kind::Tower, p).is_err());
        assert!(g.build(Kind::Tower, Vec2::new(1050., 500.)).is_err());
        let paid = g.ore;
        g.upgrade(id).unwrap();
        assert_eq!(g.ore, paid);
        g.ore = 1000.;
        g.crystal = 100.;
        let id = g.build(Kind::Ion, Vec2::new(1024., 1040.)).unwrap();
        let before = (g.ore, g.crystal);
        g.upgrade(id).unwrap();
        assert_eq!((g.ore, g.crystal), (before.0 - 30., before.1 - 10.));
    }
    #[test]
    fn fair_orders_and_unique_heroes() {
        let mut g = quiet();
        g.ore = 10000.;
        g.units.retain(|u| u.worker || !u.hero && u.slot < 10);
        let mut order = Vec::new();
        let b = g.regions[0]
            .buildings
            .iter()
            .position(|b| b.kind == Kind::Barracks)
            .unwrap();
        let mut previous = None;
        for _ in 0..2100 {
            g.production(1. / 30.);
            let current = g.regions[0].buildings[b]
                .job
                .as_ref()
                .map(|j| (j.legion, j.hero));
            if current != previous {
                if let Some(j) = current {
                    order.push(j.0);
                }
                previous = current;
            }
        }
        assert_eq!(&order[..6], &[0, 1, 2, 0, 1, 2]);
        for l in 0..3 {
            assert_eq!(
                g.units.iter().filter(|u| u.legion == l && u.hero).count(),
                1
            );
            assert_eq!(
                g.units
                    .iter()
                    .filter(|u| u.legion == l && !u.worker && !u.hero)
                    .count(),
                12
            );
        }
        let before = g.units.len();
        g.regions[0].buildings.retain(|b| b.kind != Kind::Barracks);
        g.units.retain(|u| u.worker || u.hero || u.slot != 0);
        for _ in 0..1000 {
            g.production(0.1);
        }
        assert_eq!(g.units.len(), before - 3);
    }
    #[test]
    fn guard_has_no_jitter_or_body_overlap() {
        let mut g = quiet();
        let mut nav = Navigator::default();
        steps(&mut g, &mut nav, 100);
        let before = g
            .units
            .iter()
            .filter(|u| !u.worker)
            .map(|u| (u.pos, u.facing, u.gait))
            .collect::<Vec<_>>();
        steps(&mut g, &mut nav, 10);
        assert_eq!(
            g.units
                .iter()
                .filter(|u| !u.worker)
                .map(|u| (u.pos, u.facing, u.gait))
                .collect::<Vec<_>>(),
            before
        );
        for (i, a) in g.units.iter().enumerate() {
            for b in &g.units[i + 1..] {
                assert!(
                    !nav::overlap(a.pos, a.body(), b.pos, b.body(), 0.),
                    "{} overlaps {}",
                    a.id,
                    b.id
                );
            }
        }
    }
    #[test]
    fn automatic_attack_finishes_without_overlap_or_terrain_clipping() {
        let mut g = quiet();
        let mut nav = Navigator::default();
        for l in 0..3 {
            g.assign(
                l,
                Order {
                    region: 1,
                    goal: Goal::Attack,
                    point: None,
                    target: None,
                },
            );
        }
        for step in 0..5400 {
            g.tick(1. / 30., &mut nav);
            let geom = nav.geometry(1, &g.regions[1].buildings, g.regions[1].revision);
            let units: Vec<_> = g.units.iter().filter(|u| u.region == 1).collect();
            for (i, a) in units.iter().enumerate() {
                assert!(
                    geom.free(a.pos, a.body()),
                    "unit {} clipped terrain at step {step}",
                    a.id
                );
                for b in &units[i + 1..] {
                    assert!(
                        !nav::overlap(a.pos, a.body(), b.pos, b.body(), 0.),
                        "units {} and {} overlapped at step {step}",
                        a.id,
                        b.id
                    );
                }
            }
        }
        assert!(
            g.regions[1].owned,
            "automatic attack failed to conquer the region"
        );
        assert!(
            g.regions[1]
                .buildings
                .iter()
                .all(|b| b.kind == Kind::Nest && b.hp == 0.)
        );
    }
    #[test]
    fn conquest_and_static_defense_budget() {
        let mut g = quiet();
        g.assign(
            0,
            Order {
                region: 1,
                goal: Goal::Attack,
                point: None,
                target: None,
            },
        );
        for b in &mut g.regions[1].buildings {
            b.hp = 0.;
        }
        g.regions[1].revision += 1;
        let n = g.regions[1].buildings.len();
        let mut nav = Navigator::default();
        steps(&mut g, &mut nav, 14);
        assert!(g.regions[1].owned);
        assert_eq!(g.regions[1].buildings.len(), n);
        for i in 0..3000 {
            let id = g.id();
            g.regions[2].buildings.push(Building {
                id,
                kind: Kind::Tower,
                pos: Vec2::new(2000. + (i % 50) as f32 * 16., 600. + (i / 50) as f32 * 16.),
                level: 5,
                auto: false,
                next_upgrade: 1e6,
                manual: false,
                hp: 800.,
                max: 800.,
                next_shot: 0.,
                job: None,
            });
        }
        g.regions[2].visited = true;
        g.regions[2].revision += 1;
        steps(&mut g, &mut nav, 1);
        assert_eq!(g.tower_candidates, 0);
    }
    #[test]
    fn damage_leaves_a_transient_corpse_and_defender_heals_itself() {
        let mut g = quiet();
        g.units.retain(|u| u.hero && u.legion == 1);
        g.regions[0].buildings.retain(|b| b.kind == Kind::Core);
        g.regions[0].revision += 1;
        let id = g.units[0].id;
        g.units[0].hp = 150.;
        let mut nav = Navigator::default();
        g.tick(1. / 30., &mut nav);
        assert!(
            g.units[0].hp >= 178.,
            "self healing must survive the local unit writeback"
        );
        let p = g.units[0].pos;
        g.fire(0, p, p, id, false, 10., Weapon::Acid, None);
        for _ in 0..3 {
            g.tick(1. / 30., &mut nav);
        }
        assert!(g.units[0].hit_until > g.time);
        g.fire(0, p, p, id, false, 1000., Weapon::Acid, None);
        for _ in 0..3 {
            g.tick(1. / 30., &mut nav);
        }
        assert!(g.units.is_empty());
        assert_eq!(g.corpses.len(), 1);
        assert_eq!(g.corpses[0].unit.id, id);
        assert!(g.corpses[0].unit.hero);
        g.toggle_macro();
        let age = g.corpses[0].age;
        steps(&mut g, &mut nav, 5);
        assert_eq!(g.corpses[0].age, age);
        g.toggle_macro();
        steps(&mut g, &mut nav, 5);
        assert!(g.corpses.is_empty());
    }
    #[test]
    fn persistence_roundtrip_keeps_units_and_orders() {
        let mut g = quiet();
        g.ore = 1234.;
        g.regions[5].owned = true;
        g.paused = true;
        let raw = serde_json::to_vec(&g).unwrap();
        let loaded: Game = serde_json::from_slice(&raw).unwrap();
        assert!(loaded.paused && loaded.regions[5].owned);
        assert_eq!(loaded.ore, 1234.);
        assert_eq!(loaded.units.len(), g.units.len());
    }
}
