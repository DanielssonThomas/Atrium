use crate::{runtime::Result, trusted};
use sha2::{Digest, Sha256};
use std::{fs, io::Read, path::Path, sync::Mutex};
use tauri::{Manager, Webview};
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

const MODEL: &str = "models/ggml-tiny.en.bin";
const DIGEST: [u8; 32] = [
    0x92, 0x1e, 0x4c, 0xf8, 0x68, 0x6f, 0xdd, 0x99, 0x3d, 0xcd, 0x08, 0x1a, 0x5d, 0xa5, 0xb6, 0xc3,
    0x65, 0xbf, 0xde, 0x11, 0x62, 0xe7, 0x2b, 0x08, 0xd7, 0x5a, 0xc7, 0x52, 0x89, 0x92, 0x0b, 0x1f,
];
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
    let ctx = load(&root.join(MODEL)).unwrap();
    let bytes = fs::read(root.join("speech.pcm")).unwrap();
    let samples = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|p| i16::from_le_bytes([p[0], p[1]]))
        .collect::<Vec<_>>();
    let text = recognize(&ctx, &samples).unwrap().to_lowercase();
    assert!(text.contains("silver") && text.contains("garden"), "{text}");
}

#[derive(Default)]
pub struct Speech(Mutex<Option<WhisperContext>>);
fn load(path: &Path) -> Result<WhisperContext> {
    let mut bytes = Vec::new();
    fs::File::open(path)
        .map_err(|_| MISSING)?
        .take(77_704_716)
        .read_to_end(&mut bytes)
        .map_err(|_| MISSING)?;
    if bytes.len() != 77_704_715 || Sha256::digest(&bytes)[..] != DIGEST {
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
    run: impl FnOnce(&mut Option<WhisperContext>) -> Result<T> + Send + 'static,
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
fn prepare(model: &mut Option<WhisperContext>) -> Result<&WhisperContext> {
    if model.is_none() {
        let exe = std::env::current_exe().map_err(|_| MISSING)?;
        *model = Some(load(&exe.parent().ok_or(MISSING)?.join(MODEL))?);
    }
    model.as_ref().ok_or_else(|| FAILED.into())
}
#[tauri::command]
pub async fn prepare_voice(webview: Webview) -> Result<()> {
    engine(webview, |model| prepare(model).map(|_| ())).await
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
pub async fn transcribe(webview: Webview, samples: Vec<i16>) -> Result<String> {
    validate(&samples)?;
    engine(webview, move |model| recognize(prepare(model)?, &samples)).await
}
