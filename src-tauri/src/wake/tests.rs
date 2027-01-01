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
        let hit = samples.chunks(1024).any(|frame| detector.feed(frame));
        println!("{name} / {clip} -> {hit}");
        if hit != expected {
            misses.push((name, clip));
        }
    }
    assert!(misses.is_empty(), "{misses:?}");
}
