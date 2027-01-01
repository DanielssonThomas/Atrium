use crate::runtime::Result;
use sentencepiece_rs::SentencePieceProcessor;
use sha2::{Digest, Sha256};
use sherpa_onnx::{KeywordSpotter, KeywordSpotterConfig};
use std::path::Path;

const ASSETS: [(&str, &str); 5] = [
    (
        "bpe.model",
        "c8a2a0129c4ab8e463164c142f82d25649661b122c8cd0b7aab5c9e80b90ad24",
    ),
    (
        "decoder.onnx",
        "e40ff43297abe815e8898494c17e71bba2152d9d40fa3eb803f75d0f7533329a",
    ),
    (
        "encoder.onnx",
        "1e721676515bcd42a186979733981213c66c80db680e1cc582dfedf3be76e678",
    ),
    (
        "joiner.onnx",
        "eae9da0c7e1e6c6a3f4cc42d167899c388f6c6701b94cb96320e4f55df79624c",
    ),
    (
        "tokens.txt",
        "fd2ded4050a55d2b1578870ba8697d02371980217806b7558bd0a5cc60f3ba53",
    ),
];
const MISSING: &str = "Restore the verified English wake model in models/wake.";
const INVALID: &str = "Name wake needs an English name using letters and spaces. Manual recording is still available.";

pub(super) fn normalize(phrase: &str) -> Result<String> {
    if phrase.len() > 100
        || phrase.trim().is_empty()
        || !phrase.bytes().all(|c| c.is_ascii_alphabetic() || c == b' ')
    {
        return Err(INVALID.into());
    }
    Ok(phrase
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_uppercase())
}

pub(super) fn encode(root: &Path, phrase: &str) -> Result<String> {
    let name = normalize(phrase)?;
    let processor = SentencePieceProcessor::open(root.join("bpe.model")).map_err(|_| MISSING)?;
    let pieces = processor.encode(&name).map_err(|_| INVALID)?;
    let tokens = std::fs::read_to_string(root.join("tokens.txt")).map_err(|_| MISSING)?;
    if pieces.is_empty()
        || pieces.iter().any(|piece| {
            !tokens
                .lines()
                .any(|l| l.split_whitespace().next() == Some(piece))
        })
    {
        return Err(INVALID.into());
    }
    Ok(pieces.join(" "))
}

pub(super) struct Detector {
    short: bool,
    gate: super::gate::Gate,
    spotter: KeywordSpotter,
}
impl Detector {
    pub fn open(root: &Path, phrase: &str) -> Result<Self> {
        for (file, hash) in ASSETS {
            let path = root.join(file);
            if path.metadata().map_err(|_| MISSING)?.len() > 10_000_000
                || Sha256::digest(std::fs::read(path).map_err(|_| MISSING)?)
                    .iter()
                    .map(|b| format!("{b:02x}"))
                    .collect::<String>()
                    != hash
            {
                return Err(MISSING.into());
            }
        }
        let mut cfg = KeywordSpotterConfig {
            num_trailing_blanks: 7,
            max_active_paths: 8,
            keywords_score: if phrase.trim().len() >= 5 { 2.5 } else { 1.0 },
            keywords_threshold: if phrase.trim().len() >= 5 { 0.05 } else { 0.45 },
            keywords_buf: Some(format!("{} @wake\n", encode(root, phrase)?)),
            ..Default::default()
        };
        let path = |name: &str| root.join(name).to_str().map(String::from).ok_or(MISSING);
        let model = &mut cfg.model_config;
        model.transducer.encoder = Some(path("encoder.onnx")?);
        model.transducer.decoder = Some(path("decoder.onnx")?);
        model.transducer.joiner = Some(path("joiner.onnx")?);
        model.tokens = Some(path("tokens.txt")?);
        model.num_threads = 1;
        model.provider = Some("cpu".into());
        let spotter = KeywordSpotter::create(&cfg).ok_or(MISSING)?;
        Ok(Self {
            short: phrase.trim().len() < 5,
            gate: Default::default(),
            spotter,
        })
    }

    // None is no match. A match carries the loudest 64 ms RMS in this
    // utterance, in PCM units. The acoustic confidence gate stays independent.
    pub fn feed(&mut self, pcm: &[i16]) -> Option<u16> {
        let mut audio = self.gate.accept(pcm)?;
        let stream = self.spotter.create_stream();
        let padding = if self.short { super::gate::BEFORE } else { 0 };
        if self.short {
            stream.accept_waveform(16000, &[0.; super::gate::BEFORE]);
        }
        stream.accept_waveform(16000, &audio);
        let peak = super::gate::peak_rms(&audio);
        audio.fill(0.0);
        while self.spotter.is_ready(&stream) {
            self.spotter.decode(&stream);
            if self.spotter.get_result(&stream).is_some_and(|r| {
                !r.keyword.is_empty()
                    && super::gate::standalone(&r.timestamps, audio.len(), padding)
            }) {
                self.spotter.reset(&stream);
                return Some(peak);
            }
        }
        None
    }
}
