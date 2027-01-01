use crate::{runtime::Result, trusted};
use sha2::{Digest, Sha256};
use std::{fs, io::Read, path::Path, sync::Mutex};
use tauri::{Manager, Webview};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

#[derive(serde::Deserialize, Debug, Eq, PartialEq, Clone, Copy)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Recognizer {
    Tiny,
    Base,
}
impl Recognizer {
    fn model(self) -> (&'static str, usize, &'static str) {
        match self {
            Self::Tiny => (
                "models/ggml-tiny.en.bin",
                77_704_715,
                "921e4cf8686fdd993dcd081a5da5b6c365bfde1162e72b08d75ac75289920b1f",
            ),
            Self::Base => (
                "models/ggml-base.en.bin",
                147_964_211,
                "a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002",
            ),
        }
    }
}
const MISSING: &str = "Place the verified English voice model in the models folder beside Atrium.";
const FAILED: &str = "Local dictation failed. Try a shorter recording or type your message.";

#[test]
fn rejects_empty_quiet_or_long_recordings() {
    assert!(validate(&[]).is_err());
    assert!(validate(&[100; 16000]).is_err());
    assert!(validate(&vec![500; 480001]).is_err());
    assert!(validate(&[500; 16000]).is_ok());
}

#[test]
fn synthetic_fixture_if_supplied() {
    let Some(dir) = std::env::var_os("ATRIUM_SPEECH_FIXTURE") else {
        return;
    };
    let root = Path::new(&dir);
    for choice in [Recognizer::Tiny, Recognizer::Base] {
        let ctx = load(root, choice).unwrap();
        let bytes = fs::read(root.join("speech.pcm")).unwrap();
        let samples = bytes
            .as_chunks::<2>()
            .0
            .iter()
            .map(|p| i16::from_le_bytes([p[0], p[1]]))
            .collect::<Vec<_>>();
        let text = recognize(&ctx, &samples).unwrap().to_lowercase();
        assert!(
            text.contains("silver") && text.contains("garden"),
            "{choice:?} {text}"
        );
    }
}

#[derive(Default)]
pub struct Speech(Mutex<Loaded>);
type Loaded = Option<(Recognizer, WhisperContext)>;
fn load(root: &Path, choice: Recognizer) -> Result<WhisperContext> {
    let (filename, size, digest) = choice.model();
    let path = root.join(filename);
    let mut bytes = Vec::new();
    fs::File::open(path)
        .map_err(|_| MISSING)?
        .take(size as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| MISSING)?;
    if bytes.len() != size
        || Sha256::digest(&bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>()
            != digest
    {
        return Err("Voice model integrity check failed. Restore the original model.".into());
    }
    let mut options = WhisperContextParameters::default();
    options.use_gpu(false);
    WhisperContext::new_from_buffer_with_params(&bytes, options).map_err(|_| FAILED.into())
}
fn validate(samples: &[i16]) -> Result<()> {
    if !(4000..=480000).contains(&samples.len()) || !samples.iter().any(|s| s.unsigned_abs() > 300)
    {
        return Err("No clear speech detected. Speak for up to 30 seconds.".into());
    }
    Ok(())
}

fn recognize(ctx: &WhisperContext, samples: &[i16]) -> Result<String> {
    validate(samples)?;
    let mut audio: Vec<f32> = samples.iter().map(|&s| s as f32 / 32768.).collect();
    audio.resize(audio.len().max(16000), 0.);
    let mut p = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    p.set_n_threads(2);
    p.set_language(Some("en"));
    p.set_no_context(true);
    p.set_print_special(false);
    p.set_print_progress(false);
    p.set_print_realtime(false);
    p.set_print_timestamps(false);
    let mut state = ctx.create_state().map_err(|_| FAILED)?;
    state.full(p, &audio).map_err(|_| FAILED)?;
    let mut output = String::new();
    for part in state.as_iter() {
        output.push_str(&part.to_str_lossy().map_err(|_| FAILED)?);
    }
    Ok(output.trim().to_owned())
}

async fn engine<T: Send + 'static>(
    webview: Webview,
    run: impl FnOnce(&mut Loaded) -> Result<T> + Send + 'static,
) -> Result<T> {
    trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = webview.state::<Speech>();
        let mut model = state.0.lock().map_err(|_| FAILED)?;
        run(&mut model)
    })
    .await
    .map_err(|_| FAILED)?
}
fn prepare(model: &mut Loaded, choice: Recognizer) -> Result<&WhisperContext> {
    if model.as_ref().is_none_or(|(current, _)| *current != choice) {
        *model = None;
        let exe = std::env::current_exe().map_err(|_| MISSING)?;
        *model = Some((choice, load(exe.parent().ok_or(MISSING)?, choice)?));
    }
    model
        .as_ref()
        .map(|(_, ctx)| ctx)
        .ok_or_else(|| FAILED.into())
}
// Private commit can include concurrent desktop allocations. Only report the
// observed process delta across a fresh prepare, never an estimated model size.
fn private_bytes() -> Option<i64> {
    use windows::Win32::System::{
        ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS_EX},
        Threading::GetCurrentProcess,
    };
    let mut usage = PROCESS_MEMORY_COUNTERS_EX::default();
    let size = size_of::<PROCESS_MEMORY_COUNTERS_EX>() as u32;
    unsafe { K32GetProcessMemoryInfo(GetCurrentProcess(), (&raw mut usage).cast(), size) }
        .as_bool()
        .then_some(usage.PrivateUsage as i64)
}

#[tauri::command]
pub async fn prepare_voice(webview: Webview, recognizer: Recognizer) -> Result<Option<i64>> {
    engine(webview, move |model| {
        let start = model.is_none().then(private_bytes).flatten();
        prepare(model, recognizer)?;
        Ok(start.and_then(|before| private_bytes().map(|after| after - before)))
    })
    .await
}
#[tauri::command]
pub async fn release_voice(webview: Webview) -> Result<()> {
    engine(webview, |model| {
        *model = None;
        Ok(())
    })
    .await
}
#[tauri::command]
pub async fn transcribe(
    webview: Webview,
    samples: Vec<i16>,
    recognizer: Recognizer,
) -> Result<String> {
    validate(&samples)?;
    engine(webview, move |model| {
        recognize(prepare(model, recognizer)?, &samples)
    })
    .await
}
