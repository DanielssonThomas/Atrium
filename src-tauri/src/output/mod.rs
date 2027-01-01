//! Default render endpoint loopback. Only four normalized levels leave this thread.
mod analyzer;
#[cfg(test)]
mod tests;

use analyzer::Analyzer;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use windows::Win32::Media::{
    Audio::Endpoints::IAudioEndpointVolume,
    Audio::*,
    KernelStreaming::WAVE_FORMAT_EXTENSIBLE,
    Multimedia::{KSDATAFORMAT_SUBTYPE_IEEE_FLOAT, WAVE_FORMAT_IEEE_FLOAT},
};
use windows::Win32::System::Com::*;

struct Apartment;

impl Drop for Apartment {
    fn drop(&mut self) {
        // Created only after successful initialization, released last on this thread.
        unsafe { CoUninitialize() };
    }
}

/// Call on a dedicated worker. Stop or a closed consumer ends this session.
pub fn run(stop: &AtomicBool, mut emit: impl FnMut([f32; 4]) -> bool) -> Result<(), String> {
    if stop.load(Ordering::Acquire) {
        return Ok(());
    }

    // SAFETY: All interfaces stay on this worker within the apartment lifetime.
    unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).ok() }.map_err(source_error)?;
    let _apartment = Apartment;
    let devices: IMMDeviceEnumerator =
        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }.map_err(source_error)?;
    let device =
        unsafe { devices.GetDefaultAudioEndpoint(eRender, eMultimedia) }.map_err(source_error)?;
    let volume: IAudioEndpointVolume =
        unsafe { device.Activate(CLSCTX_ALL, None) }.map_err(source_error)?;
    check_volume(&volume)?;
    let client: IAudioClient =
        unsafe { device.Activate(CLSCTX_ALL, None) }.map_err(source_error)?;
    let format = initialize(&client)?;
    let capture: IAudioCaptureClient = unsafe { client.GetService() }.map_err(source_error)?;
    let mut analyzer = Analyzer::new(format.nSamplesPerSec);
    if stop.load(Ordering::Acquire) {
        return Ok(());
    }

    unsafe { client.Start() }.map_err(source_error)?;
    let result = poll(
        stop,
        &mut emit,
        &volume,
        &capture,
        format.nChannels as usize,
        &mut analyzer,
    );
    let stopped = unsafe { client.Stop() }.map_err(source_error);
    result.and(stopped)
}

fn source_error(error: windows::core::Error) -> String {
    format!("Playback unavailable ({:?})", error.code())
}

fn check_volume(volume: &IAudioEndpointVolume) -> Result<(), String> {
    // SAFETY: The endpoint interface is valid for this session.
    unsafe {
        if volume.GetMute().map_err(source_error)?.as_bool()
            || volume.GetMasterVolumeLevelScalar().map_err(source_error)? <= 0.0
        {
            return Err("Playback muted".into());
        }
    }
    Ok(())
}

fn initialize(client: &IAudioClient) -> Result<WAVEFORMATEX, String> {
    // SAFETY: GetMixFormat allocates a complete format with the COM allocator.
    // Keep the extension alive through Initialize and free on every Result path.
    unsafe {
        let raw = client.GetMixFormat().map_err(source_error)?;
        if raw.is_null() {
            return Err("Missing playback format".into());
        }
        let format = *raw;
        let float = match u32::from(format.wFormatTag) {
            WAVE_FORMAT_IEEE_FLOAT => true,
            WAVE_FORMAT_EXTENSIBLE
                if size_of::<WAVEFORMATEX>() + usize::from(format.cbSize)
                    >= size_of::<WAVEFORMATEXTENSIBLE>() =>
            {
                let subtype = (*raw.cast::<WAVEFORMATEXTENSIBLE>()).SubFormat;
                subtype == KSDATAFORMAT_SUBTYPE_IEEE_FLOAT
            }
            _ => false,
        };
        let result = if float
            && format.wBitsPerSample == 32
            && (1..=32).contains(&{ format.nChannels })
            && format.nBlockAlign == format.nChannels * 4
            && (16000..=192000).contains(&{ format.nSamplesPerSec })
        {
            client
                .Initialize(
                    AUDCLNT_SHAREMODE_SHARED,
                    AUDCLNT_STREAMFLAGS_LOOPBACK,
                    1_000_000,
                    0,
                    raw,
                    None,
                )
                .map_err(source_error)
        } else {
            Err("Unsupported playback format".into())
        };
        CoTaskMemFree(Some(raw.cast()));
        result.map(|_| format)
    }
}

fn poll(
    stop: &AtomicBool,
    emit: &mut impl FnMut([f32; 4]) -> bool,
    volume: &IAudioEndpointVolume,
    capture: &IAudioCaptureClient,
    channels: usize,
    analyzer: &mut Analyzer,
) -> Result<(), String> {
    let mut last = Instant::now();
    while !stop.load(Ordering::Acquire) {
        std::thread::sleep(Duration::from_millis(10));
        if stop.load(Ordering::Acquire) {
            break;
        }
        check_volume(volume)?;
        // Drain promptly even when the endpoint buffer is shorter than one FFT interval.
        let drain_started = Instant::now();
        while !stop.load(Ordering::Acquire)
            && drain_started.elapsed() < Duration::from_millis(10)
            && packet(capture, channels, analyzer)?
        {}
        if last.elapsed() >= Duration::from_millis(50) {
            let levels = analyzer.levels();
            if stop.load(Ordering::Acquire) || !emit(levels) {
                break;
            }
            last = Instant::now();
        }
    }
    Ok(())
}

fn packet(
    capture: &IAudioCaptureClient,
    channels: usize,
    analyzer: &mut Analyzer,
) -> Result<bool, String> {
    let mut data = std::ptr::null_mut();
    let mut frames = 0;
    let mut flags = 0;
    // SAFETY: WASAPI owns the packet until the matching ReleaseBuffer on this thread.
    unsafe {
        capture
            .GetBuffer(&mut data, &mut frames, &mut flags, None, None)
            .map_err(source_error)?;
        if frames == 0 {
            return Ok(false);
        }
        let result = if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 {
            analyzer.clear();
            Ok(())
        } else if data.is_null() || frames > 192000 {
            Err("Invalid playback packet".into())
        } else {
            let bytes = std::slice::from_raw_parts(data, frames as usize * channels * 4);
            analyzer.push(bytes, channels)
        };
        capture.ReleaseBuffer(frames).map_err(source_error)?;
        result.map(|_| true)
    }
}
