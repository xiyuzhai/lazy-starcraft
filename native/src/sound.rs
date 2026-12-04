use crate::model::{Game, Weapon};
use bevy::{audio::Volume, prelude::*};
// Development policy, including release builds used for performance checks.
// Preferences, UI actions and saved games must not override this.
pub const DEVELOPMENT_MUTED: bool = true;
pub fn enforce_mute(game: &mut Game) {
    if DEVELOPMENT_MUTED {
        game.music = false;
        game.volume = 0.;
    }
}
#[derive(Component)]
pub struct Music;
#[derive(Resource)]
pub struct Sounds {
    rifle: Handle<AudioSource>,
    heavy: Handle<AudioSource>,
    last: u64,
    last_time: f32,
}
fn wav(samples: &[f32], rate: u32) -> Vec<u8> {
    let n = (samples.len() * 2) as u32;
    let mut b = Vec::new();
    b.extend(b"RIFF");
    b.extend((36 + n).to_le_bytes());
    b.extend(b"WAVEfmt ");
    b.extend(16u32.to_le_bytes());
    b.extend(1u16.to_le_bytes());
    b.extend(1u16.to_le_bytes());
    b.extend(rate.to_le_bytes());
    b.extend((rate * 2).to_le_bytes());
    b.extend(2u16.to_le_bytes());
    b.extend(16u16.to_le_bytes());
    b.extend(b"data");
    b.extend(n.to_le_bytes());
    for &s in samples {
        b.extend(((s.clamp(-1., 1.) * 32760.) as i16).to_le_bytes());
    }
    b
}
fn note(samples: &mut [f32], midi: f32, start: f32, duration: f32, volume: f32, rate: f32) {
    let freq = 440. * 2f32.powf((midi - 69.) / 12.);
    let begin = (start * rate) as usize;
    let end = ((start + duration) * rate) as usize;
    for i in begin..end.min(samples.len()) {
        let t = (i - begin) as f32 / rate;
        let envelope = (t / 0.12).min(1.) * (1. - t / duration).max(0.).powi(2);
        let phase = t * freq * std::f32::consts::TAU;
        samples[i] += ((phase).sin() + 0.16 * (phase * 2.003).sin()) * envelope * volume;
    }
}
pub fn setup(mut commands: Commands, mut sources: ResMut<Assets<AudioSource>>) {
    if DEVELOPMENT_MUTED {
        return;
    }
    let rate = 22050.;
    let length = 60. / 84. * 32.;
    let mut samples = vec![0.; (length * rate) as usize];
    for (bar, root) in [48., 44., 51., 46.].into_iter().enumerate() {
        let start = bar as f32 * 60. / 84. * 8.;
        for interval in [0., 7., 10., 14.] {
            note(&mut samples, root + interval, start, 5.6, 0.055, rate);
        }
        note(&mut samples, root - 12., start, 5.5, 0.10, rate);
        for k in 0..8 {
            note(
                &mut samples,
                root + 24. + [0., 7., 12., 10., 14., 7., 10., 5.][k],
                start + k as f32 * 60. / 84.,
                1.4,
                0.04,
                rate,
            );
        }
    }
    let music = sources.add(AudioSource {
        bytes: wav(&samples, rate as u32).into(),
    });
    commands.spawn((
        AudioPlayer::new(music),
        PlaybackSettings {
            paused: true,
            volume: Volume::Linear(0.),
            ..PlaybackSettings::LOOP
        },
        Music,
    ));
    let mut seed = 12345u32;
    let rifle = (0..1800)
        .map(|i| {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let t = i as f32 / 1800.;
            ((seed >> 16) as f32 / 32768. - 1.) * (1. - t).powi(4) * 0.35
        })
        .collect::<Vec<_>>();
    let heavy = (0..6000)
        .map(|i| {
            let t = i as f32 / 22050.;
            (std::f32::consts::TAU * (100. * t - 75. * t * t)).sin()
                * (1. - i as f32 / 6000.).powi(3)
                * 0.4
        })
        .collect::<Vec<_>>();
    commands.insert_resource(Sounds {
        rifle: sources.add(AudioSource {
            bytes: wav(&rifle, 22050).into(),
        }),
        heavy: sources.add(AudioSource {
            bytes: wav(&heavy, 22050).into(),
        }),
        last: 0,
        last_time: 0.,
    });
}
pub fn control(
    game: Res<Game>,
    mut sinks: Query<&mut AudioSink, With<Music>>,
    mut sounds: ResMut<Sounds>,
    mut commands: Commands,
) {
    if DEVELOPMENT_MUTED || game.volume <= 0. {
        for mut sink in &mut sinks {
            sink.set_volume(Volume::Linear(0.));
            sink.pause();
        }
        return;
    }
    for mut sink in &mut sinks {
        sink.set_volume(Volume::Linear(game.volume));
        if game.music {
            sink.play();
        } else {
            sink.pause();
        }
    }
    let mut latest = sounds.last;
    for p in &game.shots {
        if p.id <= sounds.last {
            continue;
        }
        latest = latest.max(p.id);
        if p.region == game.view && game.time - sounds.last_time > 0.065 {
            commands.spawn((
                AudioPlayer::new(if p.kind == Weapon::Rifle {
                    sounds.rifle.clone()
                } else {
                    sounds.heavy.clone()
                }),
                PlaybackSettings {
                    volume: Volume::Linear(game.volume),
                    ..PlaybackSettings::DESPAWN
                },
            ));
            sounds.last_time = game.time;
        }
    }
    sounds.last = latest;
}
