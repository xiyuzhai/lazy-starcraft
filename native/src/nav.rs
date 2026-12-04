use crate::model::{Building, Kind, WORLD};
use crate::terrain_data;
use bevy::prelude::*;
use std::cmp::Ordering;
use std::collections::{BinaryHeap, HashMap};
use std::sync::Arc;
const CELL: f32 = 8.;
const COLS: usize = 384;
const ROWS: usize = 256;
#[derive(Clone, Copy, Debug)]
pub struct Body {
    pub left: f32,
    pub up: f32,
    pub right: f32,
    pub down: f32,
}
impl Body {
    pub fn unit(hero: bool, worker: bool, enemy: bool) -> Self {
        if hero || worker {
            Self::new(11., 11., 12., 12.)
        } else if enemy {
            Self::new(8., 4., 8., 12.)
        } else {
            Self::new(8., 9., 9., 11.)
        }
    }
    pub const fn new(left: f32, up: f32, right: f32, down: f32) -> Self {
        Self {
            left,
            up,
            right,
            down,
        }
    }
}
pub fn body(k: Kind) -> Body {
    match k {
        Kind::Core => Body::new(58., 41., 59., 42.),
        Kind::Mine => Body::new(56., 32., 57., 32.),
        Kind::Barracks => Body::new(48., 40., 57., 33.),
        Kind::Tower => Body::new(16., 32., 17., 17.),
        Kind::Ion => Body::new(20., 16., 21., 17.),
        Kind::Nest => Body::new(49., 32., 50., 33.),
    }
}
pub fn overlap(a: Vec2, ab: Body, b: Vec2, bb: Body, pad: f32) -> bool {
    a.x - ab.left - pad < b.x + bb.right
        && a.x + ab.right + pad > b.x - bb.left
        && a.y - ab.up - pad < b.y + bb.down
        && a.y + ab.down + pad > b.y - bb.up
}
pub fn tiles(k: Kind) -> Vec2 {
    match k {
        Kind::Core | Kind::Barracks | Kind::Nest => Vec2::new(128., 96.),
        Kind::Mine => Vec2::new(128., 64.),
        _ => Vec2::splat(64.),
    }
}
pub fn snap(k: Kind, p: Vec2) -> Vec2 {
    let half = tiles(k) * 0.5;
    ((p - half) / 32.).round() * 32. + half
}
fn cross(a: Vec2, b: Vec2, c: Vec2) -> f32 {
    (b - a).perp_dot(c - a)
}
fn hull(mut ps: Vec<Vec2>) -> Vec<Vec2> {
    ps.sort_by(|a, b| a.x.total_cmp(&b.x).then(a.y.total_cmp(&b.y)));
    let mut l = Vec::new();
    for &p in &ps {
        while l.len() > 1 && cross(l[l.len() - 2], l[l.len() - 1], p) <= 0. {
            l.pop();
        }
        l.push(p);
    }
    let mut u = Vec::new();
    for &p in ps.iter().rev() {
        while u.len() > 1 && cross(u[u.len() - 2], u[u.len() - 1], p) <= 0. {
            u.pop();
        }
        u.push(p);
    }
    l.pop();
    u.pop();
    l.extend(u);
    l
}
fn inside(p: Vec2, poly: &[Vec2]) -> bool {
    let mut sign = 0.;
    for i in 0..poly.len() {
        let c = cross(poly[i], poly[(i + 1) % poly.len()], p);
        if c.abs() < 0.0001 {
            continue;
        }
        if sign != 0. && c.signum() != sign {
            return false;
        }
        sign = c.signum();
    }
    true
}
#[derive(Clone)]
pub struct Geometry {
    pub polygons: Vec<Vec<Vec2>>,
    pub buildings: Vec<(Vec2, Body)>,
    pub revision: u64,
    pub towers: Spatial,
    expanded: [Vec<Vec<Vec2>>; 3],
    building_index: Spatial,
}
impl Geometry {
    pub fn new(region: usize, buildings: &[Building], revision: u64) -> Self {
        let polys = if region >= 6 {
            terrain_data::EMBER
        } else {
            terrain_data::VERDANT
        };
        let mut towers = Spatial::default();
        for (i, b) in buildings.iter().enumerate() {
            if b.kind == Kind::Tower || b.kind == Kind::Ion {
                towers.insert(i, b.pos);
            }
        }
        let polygons: Vec<Vec<Vec2>> = polys
            .iter()
            .map(|p| hull(p.iter().map(|p| Vec2::from_array(*p)).collect()))
            .collect();
        let expanded = [
            Body::unit(false, false, false),
            Body::unit(true, false, false),
            Body::unit(false, false, true),
        ]
        .map(|b| {
            polygons
                .iter()
                .map(|poly| {
                    hull(
                        poly.iter()
                            .flat_map(|p| {
                                [
                                    *p + Vec2::new(-b.right, -b.down),
                                    *p + Vec2::new(b.left, -b.down),
                                    *p + Vec2::new(-b.right, b.up),
                                    *p + Vec2::new(b.left, b.up),
                                ]
                            })
                            .collect(),
                    )
                })
                .collect()
        });
        let solids = buildings
            .iter()
            .filter(|b| b.kind != Kind::Nest || b.hp > 0.)
            .map(|b| (b.pos, body(b.kind)))
            .collect::<Vec<_>>();
        let mut building_index = Spatial::default();
        for (i, (p, _)) in solids.iter().enumerate() {
            building_index.insert(i, *p);
        }
        Self {
            expanded,
            building_index,
            polygons: polys
                .iter()
                .map(|p| hull(p.iter().map(|p| Vec2::from_array(*p)).collect()))
                .collect(),
            buildings: buildings
                .iter()
                .filter(|b| b.kind != Kind::Nest || b.hp > 0.)
                .map(|b| (b.pos, body(b.kind)))
                .collect(),
            revision,
            towers,
        }
    }
    pub fn free(&self, p: Vec2, b: Body) -> bool {
        if p.x < b.left + 8.
            || p.y < b.up + 8.
            || p.x > WORLD.x - b.right - 8.
            || p.y > WORLD.y - b.down - 8.
        {
            return false;
        }
        let corners = [
            Vec2::new(p.x - b.left, p.y - b.up),
            Vec2::new(p.x + b.right, p.y - b.up),
            Vec2::new(p.x - b.left, p.y + b.down),
            Vec2::new(p.x + b.right, p.y + b.down),
        ];
        let polygon_hit = if let Some(k) = body_index(b) {
            self.expanded[k].iter().any(|poly| inside(p, poly))
        } else {
            self.polygons
                .iter()
                .any(|poly| corners.iter().any(|c| inside(*c, poly)) || inside(p, poly))
        };
        !polygon_hit
            && !self
                .building_index
                .near(p, b.left.max(b.right).max(b.up).max(b.down) + 80.)
                .iter()
                .any(|i| {
                    let (bp, bb) = self.buildings[*i];
                    overlap(p, b, bp, bb, 0.)
                })
    }
    pub fn sight(&self, a: Vec2, b: Vec2) -> bool {
        !self.polygons.iter().any(|p| ray_poly(a, b, p))
            && !self
                .buildings
                .iter()
                .any(|(q, qb)| !nav_point(a, *q, *qb) && ray_box(a, b, *q, *qb))
    }
    pub fn clear(&self, a: Vec2, b: Vec2, body: Body) -> bool {
        if !self.free(a, body) || !self.free(b, body) {
            return false;
        }
        if let Some(k) = body_index(body) {
            if self.expanded[k].iter().any(|p| ray_poly(a, b, p)) {
                return false;
            }
        } else {
            let steps = (a.distance(b) / 4.).ceil().max(1.) as usize;
            if !(0..=steps).all(|i| self.free(a.lerp(b, i as f32 / steps as f32), body)) {
                return false;
            }
        }
        !self.buildings.iter().any(|(p, bb)| {
            ray_box(
                a,
                b,
                *p,
                Body::new(
                    bb.left + body.right,
                    bb.up + body.down,
                    bb.right + body.left,
                    bb.down + body.up,
                ),
            )
        })
    }
    pub fn nearest(&self, p: Vec2, b: Body, occupied: &[(Vec2, Body)]) -> Vec2 {
        let accept =
            |q| self.free(q, b) && !occupied.iter().any(|(v, vb)| overlap(q, b, *v, *vb, 1.));
        if accept(p) {
            return p;
        }
        for rad in 0..128 {
            for dx in -rad..=rad {
                for dy in [-rad, rad] {
                    let q = Vec2::new(
                        (p.x / CELL).floor() * CELL + 4. + dx as f32 * CELL,
                        (p.y / CELL).floor() * CELL + 4. + dy as f32 * CELL,
                    );
                    if accept(q) {
                        return q;
                    }
                }
            }
            for dy in -rad + 1..rad {
                for dx in [-rad, rad] {
                    let q = Vec2::new(
                        (p.x / CELL).floor() * CELL + 4. + dx as f32 * CELL,
                        (p.y / CELL).floor() * CELL + 4. + dy as f32 * CELL,
                    );
                    if accept(q) {
                        return q;
                    }
                }
            }
        }
        p
    }
}
#[derive(Default, Clone)]
pub struct Spatial {
    pub cells: HashMap<(i32, i32), Vec<usize>>,
}
impl Spatial {
    pub fn insert(&mut self, i: usize, p: Vec2) {
        self.cells
            .entry(((p.x / 64.).floor() as i32, (p.y / 64.).floor() as i32))
            .or_default()
            .push(i);
    }
    pub fn near(&self, p: Vec2, r: f32) -> Vec<usize> {
        let mut v = Vec::new();
        for y in ((p.y - r) / 64.).floor() as i32..=((p.y + r) / 64.).floor() as i32 {
            for x in ((p.x - r) / 64.).floor() as i32..=((p.x + r) / 64.).floor() as i32 {
                if let Some(c) = self.cells.get(&(x, y)) {
                    v.extend(c);
                }
            }
        }
        v.sort_unstable();
        v.dedup();
        v
    }
}
#[derive(Clone, Copy)]
struct Open {
    score: f32,
    i: usize,
}
impl PartialEq for Open {
    fn eq(&self, o: &Self) -> bool {
        self.i == o.i && self.score == o.score
    }
}
impl Eq for Open {}
impl PartialOrd for Open {
    fn partial_cmp(&self, o: &Self) -> Option<Ordering> {
        Some(self.cmp(o))
    }
}
impl Ord for Open {
    fn cmp(&self, o: &Self) -> Ordering {
        o.score.total_cmp(&self.score).then(o.i.cmp(&self.i))
    }
}
fn cell(p: Vec2) -> usize {
    (p.y / CELL).clamp(0., ROWS as f32 - 1.) as usize * COLS
        + (p.x / CELL).clamp(0., COLS as f32 - 1.) as usize
}
fn center(i: usize) -> Vec2 {
    Vec2::new((i % COLS) as f32 * CELL + 4., (i / COLS) as f32 * CELL + 4.)
}
struct Search {
    open: BinaryHeap<Open>,
    cost: Vec<f32>,
    parent: Vec<usize>,
    closed: Vec<bool>,
    closest: usize,
    goal: usize,
    blockers: Vec<(Vec2, Body)>,
}
impl Search {
    fn new(start: Vec2, goal: Vec2, blockers: Vec<(Vec2, Body)>) -> Self {
        let i = cell(start);
        let g = cell(goal);
        let mut cost = vec![f32::INFINITY; COLS * ROWS];
        cost[i] = 0.;
        Self {
            open: BinaryHeap::from([Open {
                i,
                score: start.distance(goal),
            }]),
            cost,
            parent: vec![usize::MAX; COLS * ROWS],
            closed: vec![false; COLS * ROWS],
            closest: i,
            goal: g,
            blockers,
        }
    }
    fn step(&mut self, geom: &Geometry, body: Body, budget: &mut usize) -> Option<Vec<Vec2>> {
        let target = center(self.goal);
        let mut local = 0;
        while *budget > 0 && local < 96 {
            let Some(Open { i, .. }) = self.open.pop() else {
                return Some(self.result(self.closest));
            };
            if self.closed[i] {
                continue;
            }
            self.closed[i] = true;
            *budget -= 1;
            local += 1;
            if center(i).distance_squared(target) < center(self.closest).distance_squared(target) {
                self.closest = i;
            }
            if i == self.goal {
                return Some(self.result(i));
            }
            let x = (i % COLS) as i32;
            let y = (i / COLS) as i32;
            for dy in -1..=1 {
                for dx in -1..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let nx = x + dx;
                    let ny = y + dy;
                    if nx < 0 || ny < 0 || nx >= COLS as i32 || ny >= ROWS as i32 {
                        continue;
                    }
                    let n = ny as usize * COLS + nx as usize;
                    if self.closed[n] {
                        continue;
                    }
                    let p = center(n);
                    if !geom.free(p, body)
                        || self
                            .blockers
                            .iter()
                            .any(|(v, b)| overlap(p, body, *v, *b, 1.))
                    {
                        continue;
                    }
                    if dx != 0
                        && dy != 0
                        && (!geom.free(center(y as usize * COLS + nx as usize), body)
                            || !geom.free(center(ny as usize * COLS + x as usize), body))
                    {
                        continue;
                    }
                    let score = self.cost[i] + if dx != 0 && dy != 0 { 11.3137 } else { 8. };
                    if score < self.cost[n] {
                        self.cost[n] = score;
                        self.parent[n] = i;
                        self.open.push(Open {
                            i: n,
                            score: score + p.distance(target) * 1.15,
                        });
                    }
                }
            }
        }
        None
    }
    fn result(&self, mut i: usize) -> Vec<Vec2> {
        let mut p = Vec::new();
        loop {
            p.push(center(i));
            i = self.parent[i];
            if i == usize::MAX {
                break;
            }
        }
        p.reverse();
        p
    }
}
struct Route {
    goal: Vec2,
    revision: u64,
    search: Option<Search>,
    points: Vec<Vec2>,
    at: usize,
    retry: f32,
    blockers: Vec<(Vec2, Body)>,
}
#[derive(Resource, Default)]
pub struct Navigator {
    geometry: HashMap<usize, Arc<Geometry>>,
    routes: HashMap<u64, Route>,
    pub budget: usize,
    pub expanded: usize,
}
impl Navigator {
    pub fn geometry(
        &mut self,
        region: usize,
        buildings: &[Building],
        revision: u64,
    ) -> Arc<Geometry> {
        if self
            .geometry
            .get(&region)
            .is_none_or(|g| g.revision != revision)
        {
            self.geometry
                .insert(region, Arc::new(Geometry::new(region, buildings, revision)));
        }
        self.geometry[&region].clone()
    }
    pub fn begin(&mut self) {
        self.budget = 768;
        self.expanded = 0;
    }
    pub fn waypoint(
        &mut self,
        id: u64,
        p: Vec2,
        goal: Vec2,
        b: Body,
        g: &Geometry,
        stuck: f32,
        traffic: &[(Vec2, Body)],
        dt: f32,
    ) -> Option<Vec2> {
        let goal = g.nearest(goal, b, &[]);
        if p.distance(goal) < 1.5 {
            self.routes.remove(&id);
            return None;
        }
        if g.clear(p, goal, b)
            && stuck < 0.7
            && self.routes.get(&id).is_none_or(|r| r.blockers.is_empty())
        {
            self.routes.remove(&id);
            return Some(goal);
        }
        let needs = self.routes.get(&id).is_none_or(|r| {
            r.revision != g.revision
                || r.goal.distance(goal) > 32.
                || r.search.is_none() && ((!r.blockers.is_empty() && r.retry <= 0.) || stuck > 0.7)
        });
        if needs {
            let blocks: Vec<(Vec2, Body)> = if stuck > 0.7 {
                traffic
                    .iter()
                    .copied()
                    .filter(|(q, qb)| p.distance(*q) < 180. && !overlap(p, b, *q, *qb, 1.))
                    .collect()
            } else {
                Vec::new()
            };
            let start = g.nearest(center(cell(p)), b, &[]);
            // A* visits cell centers. A free subcell point can still round into
            // an occupied cell, making the search explore the entire map.
            // During a traffic detour, reserve a reachable free endpoint too.
            let destination = g.nearest(center(cell(goal)), b, &blocks);
            self.routes.insert(
                id,
                Route {
                    goal,
                    revision: g.revision,
                    search: Some(Search::new(start, destination, blocks.clone())),
                    blockers: blocks,
                    points: Vec::new(),
                    at: 0,
                    retry: 2.5,
                },
            );
        }
        let r = self.routes.get_mut(&id)?;
        if let Some(search) = &mut r.search {
            let before = self.budget;
            if let Some(points) = search.step(g, b, &mut self.budget) {
                r.points = points;
                r.search = None;
                r.at = 0;
                r.retry = 2.5;
            }
            self.expanded += before - self.budget;
            if r.search.is_some() {
                return None;
            }
        }
        r.retry -= dt;
        while r.at < r.points.len() && p.distance(r.points[r.at]) < 2. {
            r.at += 1;
        }
        while r.at + 1 < r.points.len()
            && g.clear(p, r.points[r.at + 1], b)
            && !r.blockers.iter().any(|(q, qb)| {
                ray_box(
                    p,
                    r.points[r.at + 1],
                    *q,
                    Body::new(
                        qb.left + b.right,
                        qb.up + b.down,
                        qb.right + b.left,
                        qb.down + b.up,
                    ),
                )
            })
        {
            r.at += 1;
        }
        r.points.get(r.at).copied()
    }
    pub fn forget(&mut self, id: u64) {
        self.routes.remove(&id);
    }
}

fn nav_point(p: Vec2, q: Vec2, b: Body) -> bool {
    p.x > q.x - b.left && p.x < q.x + b.right && p.y > q.y - b.up && p.y < q.y + b.down
}

fn body_index(b: Body) -> Option<usize> {
    if b.left == 11. && b.up == 11. {
        Some(1)
    } else if b.left == 8. && b.up == 4. {
        Some(2)
    } else if b.left == 8. && b.up == 9. {
        Some(0)
    } else {
        None
    }
}
fn ray_box(a: Vec2, b: Vec2, p: Vec2, r: Body) -> bool {
    let mut lo: f32 = 0.;
    let mut hi: f32 = 1.;
    for (v, d, min, max) in [
        (a.x, b.x - a.x, p.x - r.left, p.x + r.right),
        (a.y, b.y - a.y, p.y - r.up, p.y + r.down),
    ] {
        if d.abs() < 0.000001 {
            if v <= min || v >= max {
                return false;
            }
        } else {
            let (mut x, mut y) = ((min - v) / d, (max - v) / d);
            if x > y {
                std::mem::swap(&mut x, &mut y);
            }
            lo = lo.max(x);
            hi = hi.min(y);
            if lo >= hi - 0.000001 {
                return false;
            }
        }
    }
    hi > 0.000001 && lo < 0.999999
}
fn ray_poly(a: Vec2, b: Vec2, p: &[Vec2]) -> bool {
    if inside(a, p) || inside(b, p) {
        return true;
    }
    let delta = b - a;
    for i in 0..p.len() {
        let q = p[i];
        let e = p[(i + 1) % p.len()] - q;
        let den = delta.perp_dot(e);
        if den.abs() < 0.000001 {
            continue;
        }
        let rel = q - a;
        let t = rel.perp_dot(e) / den;
        let u = rel.perp_dot(delta) / den;
        if (0.0..=1.).contains(&t) && (0.0..=1.).contains(&u) {
            return true;
        }
    }
    false
}
