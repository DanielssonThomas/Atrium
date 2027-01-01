use super::detector::*;
use std::path::PathBuf;

#[test]
fn rejects_empty_or_injected_keywords() {
    for name in [" ", "A\nB", "A:2", "ALPHA @beta", "123", "A/B", "M+N"] {
        assert!(normalize(name).is_err());
    }
    assert_eq!(normalize("  Hey   Atlas ").unwrap(), "HEY ATLAS");
}

#[test]
fn synthetic_wakes_if_supplied() {
    let Some(dir) = std::env::var_os("ATRIUM_WAKE_FIXTURES") else {
        return;
    };
    let root = PathBuf::from(dir);
    let model = PathBuf::from(std::env::var_os("ATRIUM_WAKE_MODELS").unwrap());
    assert_eq!(encode(&model, "hello world").unwrap(), "▁HE LL O ▁WORLD");
    let cases: Vec<(String, String, bool)> =
        serde_json::from_slice(&std::fs::read(root.join("wake.json")).unwrap()).unwrap();
    let mut misses = Vec::new();
    for (name, clip, expected) in cases {
        let mut detector = Detector::open(&model, &name).unwrap();
        let data = std::fs::read(root.join(format!("{clip}.pcm"))).unwrap();
        let mut samples = vec![0; 8000];
        samples.extend(
            data.as_chunks::<2>()
                .0
                .iter()
                .map(|pair| i16::from_le_bytes(*pair)),
        );
        samples.extend([0; 16000]);
        let hit = samples
            .chunks(1024)
            .any(|frame| detector.feed(frame).is_some());
        println!("{name} / {clip} -> {hit}");
        if hit != expected {
            misses.push((name, clip));
        }
    }
    assert!(misses.is_empty(), "{misses:?}");
}

#[test]
fn noisy_variations_if_supplied() {
    let Some(dir) = std::env::var_os("ATRIUM_WAKE_FIXTURES") else {
        return;
    };
    let root = PathBuf::from(dir);
    let manifest = root.join("wake-noise.json");
    if !manifest.exists() {
        return;
    }
    let model = PathBuf::from(std::env::var_os("ATRIUM_WAKE_MODELS").unwrap());
    let cases: Vec<(String, String, bool)> =
        serde_json::from_slice(&std::fs::read(manifest).unwrap()).unwrap();
    assert!(!cases.is_empty());
    for (name, clip, expected) in cases {
        let mut detector = Detector::open(&model, &name).unwrap();
        let data = std::fs::read(root.join(format!("{clip}.pcm"))).unwrap();
        let mut samples = vec![0; 8000];
        samples.extend(
            data.as_chunks::<2>()
                .0
                .iter()
                .map(|p| i16::from_le_bytes(*p)),
        );
        samples.extend([0; 16000]);
        for seed in [12345u32, 375, 6951] {
            for amplitude in [32, 96, 180, 320] {
                let mut state = seed;
                let noisy = samples
                    .iter()
                    .map(|sample| {
                        state = state.wrapping_mul(1664525).wrapping_add(1013904223);
                        let noise = ((state >> 16) as i32 * amplitude / 32768 - amplitude) as i16;
                        sample.saturating_add(noise)
                    })
                    .collect::<Vec<_>>();
                let mut hits = 0;
                for frame in noisy.chunks(1024) {
                    hits += usize::from(detector.feed(frame).is_some());
                }
                assert_eq!(
                    hits,
                    usize::from(expected),
                    "{name}/{clip} seed {seed}, amplitude {amplitude}"
                );
            }
        }
    }
}
