use std::{
    fs::File,
    io::{BufReader, Read},
    path::Path,
};

#[derive(Clone)]
pub struct Metadata {
    pub architecture: String,
    pub context: Option<u64>,
}

pub fn inspect(path: &Path) -> Option<Metadata> {
    let file = File::open(path).ok()?;
    if !file.metadata().ok()?.is_file() {
        return None;
    }
    parse(&mut BufReader::new(file.take(32 * 1024 * 1024)))
}

fn bytes<const N: usize>(reader: &mut impl Read) -> Option<[u8; N]> {
    let mut value = [0; N];
    reader.read_exact(&mut value).ok()?;
    Some(value)
}

fn count(reader: &mut impl Read) -> Option<u64> {
    Some(u64::from_le_bytes(bytes(reader)?))
}

fn tag(reader: &mut impl Read) -> Option<u32> {
    Some(u32::from_le_bytes(bytes(reader)?))
}

fn name(reader: &mut impl Read) -> Option<String> {
    let length = count(reader)?;
    if length == 0 || length > 255 {
        return None;
    }
    let mut data = vec![0; length as usize];
    reader.read_exact(&mut data).ok()?;
    String::from_utf8(data).ok()
}

fn skip(reader: &mut impl Read, length: u64) -> Option<()> {
    let copied = std::io::copy(&mut reader.take(length), &mut std::io::sink()).ok()?;
    (copied == length).then_some(())
}

// GGUF v2/v3 scalar tags. Arrays carry one element tag for all values.
fn skip_values(reader: &mut impl Read, kind: u32, n: u64) -> Option<()> {
    let width = match kind {
        0 | 1 | 7 => 1,
        2 | 3 => 2,
        4..=6 => 4,
        10..=12 => 8,
        8 => {
            for _ in 0..n {
                let len = count(reader)?;
                skip(reader, len)?;
            }
            return Some(());
        }
        _ => return None,
    };
    skip(reader, n.checked_mul(width)?)
}

fn parse(reader: &mut impl Read) -> Option<Metadata> {
    if bytes::<4>(reader)? != *b"GGUF" || !matches!(tag(reader)?, 2 | 3) || count(reader)? == 0 {
        return None;
    }
    let fields = count(reader)?;
    if fields > 65536 {
        return None;
    }
    let mut architecture = None;
    let mut lengths = Vec::new();
    for _ in 0..fields {
        let key = name(reader)?;
        let kind = tag(reader)?;
        match key.as_str() {
            "general.architecture" => {
                if kind != 8 || architecture.is_some() {
                    return None;
                }
                let arch = name(reader)?;
                if !arch
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
                    || matches!(
                        arch.as_str(),
                        "clip" | "whisper" | "wavtokenizer-dec" | "t5encoder"
                    )
                    || arch.contains("bert")
                {
                    return None;
                }
                architecture = Some(arch);
            }
            "general.type" => {
                if kind != 8 || name(reader)? != "model" {
                    return None;
                }
            }
            _ if key.ends_with(".context_length") => {
                let length = match kind {
                    4 => u64::from(tag(reader)?),
                    10 => count(reader)?,
                    _ => return None,
                };
                lengths.push((key, length));
            }
            _ if kind == 9 => {
                let element = tag(reader)?;
                let n = count(reader)?;
                if n > 2_000_000 {
                    return None;
                }
                skip_values(reader, element, n)?;
            }
            _ => skip_values(reader, kind, 1)?,
        }
    }
    let architecture = architecture?;
    let key = format!("{architecture}.context_length");
    let context = lengths
        .into_iter()
        .find(|(k, _)| *k == key)
        .map(|(_, n)| n)
        .filter(|n| *n > 0);
    Some(Metadata {
        architecture,
        context,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn string(value: &str) -> Vec<u8> {
        [
            (value.len() as u64).to_le_bytes().as_slice(),
            value.as_bytes(),
        ]
        .concat()
    }

    fn fixture(arch: &str) -> Vec<u8> {
        let mut bytes = b"GGUF".to_vec();
        bytes.extend(3u32.to_le_bytes());
        bytes.extend(1u64.to_le_bytes());
        bytes.extend(2u64.to_le_bytes());
        bytes.extend(string("general.architecture"));
        bytes.extend(8u32.to_le_bytes());
        bytes.extend(string(arch));
        bytes.extend(string("llama.context_length"));
        bytes.extend(4u32.to_le_bytes());
        bytes.extend(8192u32.to_le_bytes());
        bytes
    }

    #[test]
    fn reads_only_matching_capacity() {
        let bytes = fixture("llama");
        let model = parse(&mut bytes.as_slice()).unwrap();
        assert_eq!(model.architecture, "llama");
        assert_eq!(model.context, Some(8192));
        assert_eq!(
            parse(&mut fixture("qwen3").as_slice()).unwrap().context,
            None
        );
    }

    #[test]
    fn rejects_invalid_prefixes() {
        let mut bytes = fixture("llama");
        for end in 0..bytes.len() {
            assert!(parse(&mut &bytes[..end]).is_none());
        }
        bytes[0] = 0;
        assert!(parse(&mut bytes.as_slice()).is_none());
        assert!(parse(&mut fixture("clip").as_slice()).is_none());
    }

    #[test]
    fn skips_token_strings_and_checks_lengths() {
        let mut bytes = fixture("llama");
        bytes[16] = 3;
        bytes.extend(string("tokenizer.ggml.tokens"));
        bytes.extend(9u32.to_le_bytes());
        bytes.extend(8u32.to_le_bytes());
        bytes.extend(1u64.to_le_bytes());
        bytes.extend(string("hello"));
        assert!(parse(&mut bytes.as_slice()).is_some());
        let offset = bytes.len() - 13;
        bytes[offset..offset + 8].fill(255);
        assert!(parse(&mut bytes.as_slice()).is_none());
    }
}
