use rustfft::{num_complex::Complex32, Fft, FftPlanner};
use std::f32::consts::TAU;
use std::sync::Arc;

pub(super) struct Analyzer {
    fft: Arc<dyn Fft<f32>>,
    window: Vec<f32>,
    bins: Vec<Complex32>,
    scratch: Vec<Complex32>,
    cursor: usize,
    bin_hz: f32,
}

impl Analyzer {
    pub(super) fn new(rate: u32) -> Self {
        // Keep the most recent power-of-two window within one 50 ms update.
        let size = (rate / 20 + 1).next_power_of_two() as usize / 2;
        let fft = FftPlanner::new().plan_fft_forward(size);
        let window = (0..size)
            .map(|i| 0.5 - 0.5 * (TAU * i as f32 / size as f32).cos())
            .collect();
        Self {
            window,
            bins: vec![Complex32::default(); size],
            scratch: vec![Complex32::default(); fft.get_inplace_scratch_len()],
            fft,
            cursor: 0,
            bin_hz: rate as f32 / size as f32,
        }
    }

    pub(super) fn push(&mut self, data: &[u8], channels: usize) -> Result<(), String> {
        if !(1..=32).contains(&channels) || !data.len().is_multiple_of(channels * 4) {
            return Err("Invalid playback packet layout".into());
        }
        for frame in data.chunks_exact(channels * 4) {
            let mut sum = 0.0;
            for bytes in frame.as_chunks::<4>().0 {
                let value = f32::from_le_bytes(*bytes);
                if value.is_finite() {
                    sum += value.clamp(-1.0, 1.0);
                }
            }
            self.bins[self.cursor].re = sum / channels as f32;
            self.cursor = (self.cursor + 1) % self.bins.len();
        }
        Ok(())
    }

    pub(super) fn clear(&mut self) {
        self.bins.fill(Complex32::default());
        self.cursor = 0;
    }

    pub(super) fn levels(&mut self) -> [f32; 4] {
        self.bins.rotate_left(self.cursor);
        for (sample, weight) in self.bins.iter_mut().zip(&self.window) {
            sample.re *= weight;
        }
        self.fft
            .process_with_scratch(&mut self.bins, &mut self.scratch);
        let mut energy = [0.0; 4];
        for (index, bin) in self.bins[..self.bins.len() / 2].iter().enumerate() {
            let band = match index as f32 * self.bin_hz {
                30.0..200.0 => 0,
                200.0..800.0 => 1,
                800.0..4000.0 => 2,
                4000.0..16000.0 => 3,
                _ => continue,
            };
            energy[band] += bin.norm_sqr();
        }
        // Compensate for Hann energy (3/8) and the negative frequency half.
        let gain = (16.0_f32 / 3.0).sqrt() / self.bins.len() as f32;
        self.clear();
        self.scratch.fill(Complex32::default());
        energy.map(|power| (power.sqrt() * gain).min(1.0))
    }
}
