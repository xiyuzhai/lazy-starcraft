use crate::{
    model::*,
    nav::{self, Navigator, Spatial},
};
use bevy::prelude::*;
fn rotate(u: &mut Unit, to: Vec2, dt: f32) -> f32 {
    let d = to - u.pos;
    let a = d.x.atan2(-d.y);
    let error = (a - u.angle).sin().atan2((a - u.angle).cos());
    let step = error.clamp(-5.2 * dt, 5.2 * dt);
    u.angle += step;
    u.turning = error.abs() > 0.09;
    let boundary = (u.angle - u.facing as f32 * std::f32::consts::FRAC_PI_4)
        .sin()
        .atan2((u.angle - u.facing as f32 * std::f32::consts::FRAC_PI_4).cos());
    if boundary.abs() > std::f32::consts::FRAC_PI_8 + 0.07 {
        u.facing = ((u.angle / std::f32::consts::FRAC_PI_4).round() as i32).rem_euclid(8) as usize;
    }
    error.abs()
}
impl Game {
    pub fn battle(&mut self, dt: f32, nav: &mut Navigator) {
        let mut fire = Vec::new();
        self.tower_candidates = 0;
        for rid in 0..12 {
            let indices = self
                .units
                .iter()
                .enumerate()
                .filter(|(_, u)| u.region == rid && u.hp > 0.)
                .map(|(i, _)| i)
                .collect::<Vec<_>>();
            if indices.is_empty() {
                continue;
            }
            nav.begin();
            let geom = nav.geometry(
                rid,
                &self.regions[rid].buildings,
                self.regions[rid].revision,
            );
            let base = self.base(rid);
            let mut spatial = Spatial::default();
            for &i in &indices {
                spatial.insert(i, self.units[i].pos);
            }
            let nests = self.regions[rid]
                .buildings
                .iter()
                .filter(|b| b.kind == Kind::Nest && b.hp > 0.)
                .cloned()
                .collect::<Vec<_>>();
            for &i in &indices {
                let mut u = self.units[i].clone();
                if u.worker
                    && rid != self.view
                    && !self.legions.iter().any(|l| l.order.region == rid)
                {
                    continue;
                }
                let old = u.pos;
                u.moving = false;
                u.turning = false;
                u.cooldown = (u.cooldown - dt).max(0.);
                let mut goal = None;
                let mut target = None;
                let mut speed = if u.worker {
                    34.
                } else if u.enemy {
                    44.
                } else if u.legion == 2 {
                    64.
                } else {
                    51.
                };
                if u.worker {
                    u.wait = (u.wait - dt).max(0.);
                    if let Some(mine) = self.regions[rid]
                        .buildings
                        .iter()
                        .find(|b| b.kind == Kind::Mine)
                    {
                        if u.wait <= 0. {
                            let p = if u.leg == 0 {
                                base + Vec2::new(-88., 60. + u.slot as f32 * 28.)
                            } else {
                                mine.pos + Vec2::new(-82., 50. + u.slot as f32 * 28.)
                            };
                            let p = geom.nearest(p, u.body(), &[]);
                            if u.pos.distance(p) < 3. {
                                u.leg = 1 - u.leg;
                                u.wait = 1.4;
                            } else {
                                goal = Some(p);
                            }
                        }
                    }
                } else if u.enemy {
                    let closest = spatial
                        .near(u.pos, 220.)
                        .into_iter()
                        .filter(|j| {
                            !self.units[*j].enemy
                                && !self.units[*j].worker
                                && self.units[*j].hp > 0.
                        })
                        .min_by(|a, b| {
                            u.pos
                                .distance_squared(self.units[*a].pos)
                                .total_cmp(&u.pos.distance_squared(self.units[*b].pos))
                        });
                    if let Some(j) = closest {
                        let victim = &self.units[j];
                        if u.pos.distance(victim.pos) < 30. {
                            if rotate(&mut u, victim.pos, dt) < 0.16 && u.cooldown <= 0. {
                                self.units[j].hp -= (3. + (rid % 6) as f32 * 0.3)
                                    * (1. - self.tech[1] as f32 * 0.12);
                                self.units[j].hit_until = self.time + 0.14;
                                u.cooldown = 0.9;
                                u.shot_at = self.time;
                            }
                        } else {
                            goal = Some(victim.pos);
                        }
                    } else {
                        goal = Some(base + Vec2::new(90., 0.));
                        if u.pos.distance(base) < 145. && self.regions[rid].shield <= 0. {
                            self.regions[rid].hp = (self.regions[rid].hp - dt * 2.).max(0.);
                        }
                    }
                } else {
                    let legion = &self.legions[u.legion];
                    let st = legion.strategy;
                    let retreat = if u.legion == 1 {
                        if st[1] { 0.22 } else { 0.48 }
                    } else if u.legion == 2 {
                        0.45
                    } else if st[0] {
                        0.22
                    } else {
                        0.35
                    };
                    if u.hp / u.max < retreat {
                        u.retreat = true;
                    }
                    if u.hp / u.max > 0.86 {
                        u.retreat = false;
                    }
                    if u.legion == 0 && st[0] {
                        speed = 59.;
                    }
                    if u.retreat {
                        let p = base
                            + Vec2::new(
                                130. + (u.slot % 4) as f32 * 46.,
                                u.legion as f32 * 200. + (u.slot / 4) as f32 * 46.,
                            );
                        let p = geom.nearest(p, u.body(), &[]);
                        goal = Some(p);
                        if u.pos.distance(p) < 28. {
                            u.hp = (u.hp + dt * (4. + self.tech[1] as f32)).min(u.max);
                        }
                    } else {
                        let engage = if u.legion == 1 {
                            if st[0] { 320. } else { 170. }
                        } else if u.legion == 2 {
                            if st[1] { 170. } else { 85. }
                        } else {
                            180.
                        };
                        let explicit = legion.order.target.and_then(|id| {
                            self.units
                                .iter()
                                .find(|v| v.id == id && v.hp > 0. && v.enemy)
                        });
                        let nearby = spatial
                            .near(u.pos, engage)
                            .into_iter()
                            .filter(|j| {
                                self.units[*j].enemy
                                    && self.units[*j].hp > 0.
                                    && self.units[*j].pos.distance(u.pos) < engage
                            })
                            .min_by(|a, b| {
                                u.pos
                                    .distance_squared(self.units[*a].pos)
                                    .total_cmp(&u.pos.distance_squared(self.units[*b].pos))
                            })
                            .map(|j| &self.units[j]);
                        if let Some(e) = explicit.or(nearby) {
                            target = Some((e.id, e.pos, false));
                        }
                        if target.is_none() && legion.order.goal != Goal::Guard {
                            let chosen = legion
                                .order
                                .target
                                .and_then(|id| nests.iter().find(|b| b.id == id))
                                .or_else(|| {
                                    if let Some(p) = legion.order.point {
                                        nests
                                            .iter()
                                            .filter(|n| {
                                                n.pos.distance(p) < 150.
                                                    || n.pos.distance(u.pos) < 170.
                                            })
                                            .min_by(|a, b| {
                                                a.pos
                                                    .distance_squared(u.pos)
                                                    .total_cmp(&b.pos.distance_squared(u.pos))
                                            })
                                    } else if legion.order.goal == Goal::Harass {
                                        nests.last()
                                    } else {
                                        nests.first()
                                    }
                                });
                            if let Some(n) = chosen {
                                if legion.order.goal == Goal::Harass && !u.flanked {
                                    let p = Vec2::new(
                                        n.pos.x - 350.,
                                        if st[0] { 200. } else { WORLD.y - 180. },
                                    );
                                    if u.pos.distance(p) < 80. {
                                        u.flanked = true;
                                    } else {
                                        goal = Some(p);
                                    }
                                }
                                if goal.is_none() {
                                    target = Some((n.id, n.pos, true));
                                }
                            }
                        }
                        if let Some((id, p, nest)) = target {
                            let range = if u.hero && u.legion == 2 {
                                220.
                            } else if u.legion == 1 {
                                110.
                            } else {
                                124.
                            };
                            let preferred = range * (0.76 + (u.slot % 4) as f32 * 0.05);
                            let distance = u.pos.distance(p);
                            let end = u.pos
                                + (p - u.pos).normalize_or_zero()
                                    * (distance - if nest { 70. } else { 5. }).max(0.);
                            if distance <= range && geom.sight(u.pos, end) {
                                u.speed = (u.speed - 240. * dt).max(0.);
                                if rotate(&mut u, p, dt) < 0.16 && u.speed < 2. {
                                    u.aim += dt;
                                } else {
                                    u.aim = 0.;
                                }
                                if u.aim > 0.18 && u.cooldown <= 0. {
                                    if u.burst == 0 {
                                        u.burst = if u.hero && u.legion == 2 { 1 } else { 3 };
                                        u.burst_wait = 0.;
                                    }
                                    u.burst_wait -= dt;
                                    if u.burst_wait <= 0. {
                                        let damage = (if u.hero {
                                            if u.legion == 2 { 16. } else { 7. }
                                        } else if nest {
                                            1.4
                                        } else {
                                            2.8
                                        }) * (1. + self.tech[0] as f32 * 0.18)
                                            * if self.surge > 0. { 1.5 } else { 1. }
                                            / if u.hero && u.legion == 2 { 1. } else { 3. };
                                        // Keep the simulation origin stable when artwork changes.
                                        let origin = [
                                            Vec2::new(2., -21.),
                                            Vec2::new(8., -18.),
                                            Vec2::new(12., -13.),
                                            Vec2::new(10., -10.),
                                            Vec2::new(3., -9.),
                                            Vec2::new(-8., -10.),
                                            Vec2::new(-12., -14.),
                                            Vec2::new(-8., -20.),
                                        ][u.facing];
                                        fire.push((
                                            rid,
                                            u.pos + origin,
                                            p - Vec2::Y * if nest { 14. } else { 10. },
                                            id,
                                            nest,
                                            damage,
                                            Weapon::Rifle,
                                            Some(u.pos + u.muzzle_offset()),
                                        ));
                                        u.shot_at = self.time;
                                        u.burst -= 1;
                                        u.burst_wait = 0.085;
                                        if u.burst == 0 {
                                            u.cooldown = if u.hero { 0.7 } else { 1.05 };
                                        }
                                    }
                                }
                            } else {
                                let offset = (u.pos - p).normalize_or_zero();
                                goal = Some(p + offset * preferred);
                                u.aim = 0.;
                                u.burst = 0;
                            }
                        } else if goal.is_none() {
                            // Legion spacing belongs to the default base rally.
                            // A player-selected point already is the formation center.
                            let anchor = legion
                                .order
                                .point
                                .unwrap_or(base + Vec2::new(260., 80. + u.legion as f32 * 200.));
                            goal = Some(
                                anchor
                                    + Vec2::new(
                                        (u.slot % 4) as f32 * 48. - 72.,
                                        (u.slot / 4) as f32 * 48. - 48.,
                                    ),
                            );
                        }
                    }
                    if u.hero && self.time >= u.ability {
                        if u.legion == 1 {
                            let mut healed = false;
                            for j in spatial.near(u.pos, 150.) {
                                if j == i {
                                    if u.hp / u.max < 0.8 {
                                        u.hp = (u.hp + 28.).min(u.max);
                                        healed = true;
                                    }
                                    continue;
                                }
                                let v = &mut self.units[j];
                                if !v.enemy && v.hp / v.max < 0.8 && v.pos.distance(u.pos) < 150. {
                                    v.hp = (v.hp + 28.).min(v.max);
                                    healed = true;
                                }
                            }
                            if healed {
                                u.ability = self.time + 12.;
                            }
                        } else if let Some(j) = spatial.near(u.pos, 230.).into_iter().find(|j| {
                            self.units[*j].enemy
                                && self.units[*j].hp > 0.
                                && self.units[*j].pos.distance(u.pos)
                                    < if u.legion == 2 { 230. } else { 155. }
                        }) {
                            let v = &self.units[j];
                            let direction = v.pos - u.pos;
                            let error = direction.x.atan2(-direction.y) - u.angle;
                            if !u.retreat
                                && u.speed < 2.
                                && error.sin().atan2(error.cos()).abs() < 0.16
                            {
                                fire.push((
                                    rid,
                                    u.pos - Vec2::Y * 20.,
                                    v.pos - Vec2::Y * 10.,
                                    v.id,
                                    false,
                                    if u.legion == 2 { 25. } else { 18. },
                                    if u.legion == 2 {
                                        Weapon::Ion
                                    } else {
                                        Weapon::Shell
                                    },
                                    Some(u.pos + u.muzzle_offset()),
                                ));
                                u.ability = self.time + 10.;
                                u.shot_at = self.time;
                            }
                        }
                    }
                }
                if let Some(dest) = goal {
                    let traffic = spatial
                        .near(u.pos, 180.)
                        .into_iter()
                        .filter(|j| *j != i)
                        .map(|j| (self.units[j].pos, self.units[j].body()))
                        .collect::<Vec<_>>();
                    let old_stuck = u.stuck;
                    if let Some(way) =
                        nav.waypoint(u.id, u.pos, dest, u.body(), &geom, u.stuck, &traffic, dt)
                    {
                        if old_stuck > 0.7 {
                            u.stuck = 0.;
                        }
                        let error = rotate(&mut u, way, dt);
                        let distance = u.pos.distance(way);
                        let desired = if error > 0.62 {
                            0.
                        } else {
                            speed * (distance / 18.).clamp(0.25, 1.)
                        };
                        u.speed += (desired - u.speed).clamp(-240. * dt, 170. * dt);
                        let step = if error > 0.62 {
                            0.
                        } else {
                            (u.speed * dt).min(distance)
                        };
                        let next = u.pos + (way - u.pos).normalize_or_zero() * step;
                        let occupied = spatial.near(next, 48.).into_iter().any(|j| {
                            j != i
                                && self.units[j].hp > 0.
                                && nav::overlap(
                                    next,
                                    u.body(),
                                    self.units[j].pos,
                                    self.units[j].body(),
                                    1.1,
                                )
                        });
                        if step > 0. && geom.clear(u.pos, next, u.body()) && !occupied {
                            u.pos = next;
                            spatial.insert(i, next);
                        } else {
                            u.speed = 0.;
                        }
                    } else {
                        u.speed = 0.;
                    }
                    if u.pos.distance(u.progress) > 3. {
                        u.progress = u.pos;
                        u.stuck = 0.;
                    } else if u.pos.distance(dest) > 4. {
                        u.stuck += dt;
                    }
                }
                let distance = u.pos.distance(old);
                u.moving = distance > 0.03;
                if u.moving {
                    u.gait += distance / 25.;
                }
                self.units[i] = u;
            }
            let mut towers = std::collections::HashSet::new();
            for &i in &indices {
                if self.units[i].enemy && self.units[i].hp > 0. {
                    for j in geom.towers.near(self.units[i].pos, 370.) {
                        towers.insert(j);
                    }
                }
            }
            self.tower_candidates += towers.len();
            for j in towers {
                let b = &mut self.regions[rid].buildings[j];
                if self.time < b.next_shot {
                    continue;
                }
                let range = if b.kind == Kind::Ion { 360. } else { 270. };
                let target = indices
                    .iter()
                    .filter(|i| {
                        self.units[**i].enemy
                            && self.units[**i].hp > 0.
                            && self.units[**i].pos.distance(b.pos) < range
                    })
                    .min_by(|a, c| {
                        b.pos
                            .distance_squared(self.units[**a].pos)
                            .total_cmp(&b.pos.distance_squared(self.units[**c].pos))
                    });
                if let Some(&i) = target {
                    let v = &self.units[i];
                    if geom.sight(b.pos, v.pos - Vec2::Y * 5.) {
                        fire.push((
                            rid,
                            b.pos - Vec2::Y * 27.,
                            v.pos - Vec2::Y * 10.,
                            v.id,
                            false,
                            (if b.kind == Kind::Ion {
                                25. + b.level as f32 * 5.
                            } else {
                                10. + b.level as f32 * 3.
                            }) * (1. + self.tech[0] as f32 * 0.18),
                            if b.kind == Kind::Ion {
                                Weapon::Ion
                            } else {
                                Weapon::Shell
                            },
                            None,
                        ));
                        b.next_shot = self.time + if b.kind == Kind::Ion { 1.1 } else { 0.85 };
                    }
                }
            }
            for n in self.regions[rid]
                .buildings
                .iter_mut()
                .filter(|b| b.kind == Kind::Nest && b.hp > 0.)
            {
                if self.time < n.next_shot {
                    continue;
                }
                if let Some(&i) = indices.iter().find(|i| {
                    !self.units[**i].enemy
                        && !self.units[**i].worker
                        && self.units[**i].pos.distance(n.pos) < 170.
                }) {
                    let v = &self.units[i];
                    fire.push((
                        rid,
                        n.pos - Vec2::Y * 22.,
                        v.pos - Vec2::Y * 10.,
                        v.id,
                        false,
                        5. + (rid % 6) as f32,
                        Weapon::Acid,
                        None,
                    ));
                    n.next_shot = self.time + 1.7;
                }
            }
        }
        for (r, a, b, id, nest, damage, kind, visual_from) in fire {
            self.fire(r, a, b, id, nest, damage, kind, visual_from);
        }
    }
}
