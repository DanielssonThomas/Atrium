use super::*;
use std::f32::consts::TAU;

#[test]
fn preempted_worker_never_opens_an_endpoint() {
    run(&AtomicBool::new(true), |_| panic!("unexpected callback")).unwrap();
}

#[test]
fn downmix_rejects_bad_layout_and_filters_nonfinite_input() {
    let mut analyzer = Analyzer::new(48000);
    assert!(analyzer.push(&[0; 7], 2).is_err());
    assert!(analyzer.push(&[0; 8], 0).is_err());
    analyzer.push(&f32::NAN.to_le_bytes(), 1).unwrap();
    assert_eq!(analyzer.levels(), [0.0; 4]);
}

#[test]
fn stereo_cancellation_and_idle_ticks_leave_no_energy() {
    let mut analyzer = Analyzer::new(48000);
    analyzer
        .push(&[0.4f32.to_le_bytes(), (-0.4f32).to_le_bytes()].concat(), 2)
        .unwrap();
    assert_eq!(analyzer.levels(), [0.0; 4]);
    analyzer
        .push(&1.0f32.to_le_bytes().repeat(1000), 1)
        .unwrap();
    assert_ne!(analyzer.levels(), [0.0; 4]);
    assert_eq!(analyzer.levels(), [0.0; 4]);
}

#[test]
fn each_band_responds_to_its_own_tone_at_common_mix_rates() {
    for rate in [44100, 48000, 96000, 192000] {
        let mut analyzer = Analyzer::new(rate);
        for (index, hz) in [93.75, 500., 1500., 7000.].into_iter().enumerate() {
            let packet: Vec<u8> = (0..rate / 20)
                .flat_map(|frame| {
                    (0.25 * (TAU * hz * frame as f32 / rate as f32).sin()).to_le_bytes()
                })
                .collect();
            for chunk in packet.chunks(400) {
                analyzer.push(chunk, 1).unwrap();
            }
            let bands = analyzer.levels();
            assert!(bands[index] > 0.1, "{hz}: {bands:?}");
            for (other, level) in bands.iter().enumerate() {
                assert!((0.0..=1.0).contains(level));
                assert!(index == other || *level < 0.05, "{hz}: {bands:?}");
            }
        }
    }
}
