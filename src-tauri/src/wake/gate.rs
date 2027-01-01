// Align short utterances to their onset so the detector does not depend on
// callback boundaries. Silence costs no inference. Suppress continuous audio.
use std::collections::VecDeque;
pub(super) const BEFORE: usize = 4800;
const QUIET: usize = 5600;
const TAIL: usize = 8000;
const LIMIT: usize = 16000 * 4;

#[derive(Default)]
pub(super) struct Gate {
    before: VecDeque<i16>,
    speech: Vec<f32>,
    quiet: usize,
    blocked: bool,
}
impl Gate {
    pub fn accept(&mut self, pcm: &[i16]) -> Option<Vec<f32>> {
        let mut result = None;
        for &sample in pcm {
            let sound = sample.unsigned_abs() > 200;
            if self.speech.is_empty() && !self.blocked {
                if !sound {
                    if self.before.len() == BEFORE {
                        self.before.pop_front();
                    }
                    self.before.push_back(sample);
                    continue;
                }
                self.speech.resize(BEFORE - self.before.len(), 0.);
                self.speech
                    .extend(self.before.drain(..).map(|s| s as f32 / 32768.));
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
        self.before.make_contiguous().fill(0);
        self.speech.fill(0.);
    }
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
