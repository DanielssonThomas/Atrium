// Align short utterances to their onset so the detector does not depend on
// callback boundaries. Silence costs no inference. Suppress continuous audio.
// Treat peaks below about -39 dBFS as quiet. The keyword model gets clean
// padding on both edges, never an ambient recording from before the word.
const MIN_PEAK: u16 = 384;
pub(super) const BEFORE: usize = 4800;
const QUIET: usize = 5600;
const TAIL: usize = 8000;
const LIMIT: usize = 16000 * 4;

#[derive(Default)]
pub(super) struct Gate {
    speech: Vec<f32>,
    quiet: usize,
    blocked: bool,
}
impl Gate {
    pub fn accept(&mut self, pcm: &[i16]) -> Option<Vec<f32>> {
        let mut result = None;
        for &sample in pcm {
            let sound = sample.unsigned_abs() > MIN_PEAK;
            if self.speech.is_empty() && !self.blocked {
                if !sound {
                    continue;
                }
                self.speech.resize(BEFORE, 0.);
            }
            self.quiet = if sound { 0 } else { self.quiet + 1 };
            if !self.blocked {
                self.speech.push(sample as f32 / 32768.);
            }
            if self.speech.len() > LIMIT {
                self.speech.fill(0.);
                self.speech.clear();
                self.blocked = true;
            }
            if self.quiet >= QUIET {
                if !self.blocked && self.speech.len() >= BEFORE + QUIET + 1600 {
                    let end = self.speech.len() - QUIET;
                    self.speech[end..].fill(0.);
                    self.speech.resize(self.speech.len() + TAIL, 0.);
                    result = Some(std::mem::take(&mut self.speech));
                }
                self.speech.fill(0.);
                self.speech.clear();
                self.blocked = false;
                self.quiet = 0;
            }
        }
        result
    }
}
// Measure only this gate's speech segment, excluding synthetic padding.
pub(super) fn peak_rms(audio: &[f32]) -> u16 {
    let speech = &audio[BEFORE..audio.len() - QUIET - TAIL];
    let energy = speech
        .chunks(1024)
        .map(|frame| frame.iter().map(|sample| sample * sample).sum::<f32>())
        .fold(0.0, f32::max);
    // A partial final frame is zero-padded.
    ((energy / 1024.0).sqrt() * 32768.0).round() as u16
}

#[test]
fn rms_excludes_previous_loud_audio_and_survives_callback_boundaries() {
    let mut gate = Gate::default();
    for level in [16000i16, 500, i16::MIN] {
        assert!(gate.accept(&[level; 723]).is_none());
        assert!(gate.accept(&[level; 1000]).is_none());
        let clip = gate.accept(&[0; QUIET]).unwrap();
        assert_eq!(peak_rms(&clip), level.unsigned_abs());
    }
}

// Reject mentions inside a longer turn. The model timestamps mark token onsets,
// so the final syllable needs more slack than the leading edge.
pub(super) fn standalone(times: &[f32], length: usize, padding: usize) -> bool {
    let start = (padding + BEFORE) as f32 / 16000.;
    let end = (padding + length - QUIET - TAIL) as f32 / 16000.;
    matches!((times.first(),times.last()),(Some(&first),Some(&last)) if first<=start+0.32 && last>=end-0.48)
}

#[test]
fn excludes_leading_and_trailing_conversation() {
    let len = BEFORE + 16000 + QUIET + TAIL;
    assert!(standalone(&[0.4, 1.1], len, 0));
    assert!(!standalone(&[0.8, 1.1], len, 0));
    assert!(!standalone(&[0.32, 0.6], len, 0));
    assert!(!standalone(&[], len, 0));
}
impl Drop for Gate {
    fn drop(&mut self) {
        self.speech.fill(0.);
    }
}
#[test]
fn endpoints_survive_low_level_room_noise() {
    let mut gate = Gate::default();
    let mut seed = 12345u32;
    let noise: Vec<i16> = (0..16000)
        .map(|_| {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            ((seed >> 16) as i32 * 320 / 32768 - 320) as i16
        })
        .collect();
    assert!(gate.accept(&noise).is_none());
    assert!(gate.accept(&[4000; 8000]).is_none());
    assert!(gate.accept(&noise).is_some());
}

#[test]
fn rejects_impulses_and_uninterrupted_sound() {
    let mut gate = Gate::default();
    for frame in [
        &[0; QUIET][..],
        &[999],
        &[0; QUIET],
        &[666; LIMIT + 1],
        &[0; QUIET],
    ] {
        assert!(gate.accept(frame).is_none());
    }
    assert!(gate.accept(&[500; 3200]).is_none());
    assert!(gate.accept(&[0; QUIET]).is_some());
}
