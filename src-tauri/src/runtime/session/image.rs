//! One static PNG for a verified local skill. Never accept a path from the renderer.
use super::*;
use crate::runtime::{local::paths, setup};
use base64::{engine::general_purpose::STANDARD, Engine};
use sha2::{Digest, Sha256};
use std::{fs::File, io::Read, os::windows::fs::OpenOptionsExt};

const UNSUPPORTED: &str =
    "Select a Hermes Local model with verified native vision and a skill, or remove the PNG.";
const BAD_IMAGE: &str = "Use one static PNG up to 2 MiB, 4 megapixels and 4096 pixels per side.";
const BAD_STAGE: &str = "Hermes could not verify the staged PNG. Remove it and attach it again.";
const MAX_BYTES: usize = 2 * 1024 * 1024;

// Bound encoded input before allocating and decoded pixels before decompressing.
fn decode(png: &str) -> Result<Vec<u8>> {
    if png.len() > MAX_BYTES.div_ceil(3) * 4 {
        return Err(BAD_IMAGE.into());
    }
    let bytes = STANDARD.decode(png).map_err(|_| BAD_IMAGE)?;
    if bytes.len() > MAX_BYTES {
        return Err(BAD_IMAGE.into());
    }
    let mut decoder = png::Decoder::new(std::io::Cursor::new(&bytes));
    decoder.set_limits(png::Limits {
        bytes: 32 * 1024 * 1024,
    });
    let mut reader = decoder.read_info().map_err(|_| BAD_IMAGE)?;
    let info = reader.info();
    if info.animation_control.is_some()
        || info.width > 4096
        || info.height > 4096
        || info.width * info.height > 4 * 1024 * 1024
    {
        return Err(BAD_IMAGE.into());
    }
    let mut pixels = vec![0; reader.output_buffer_size().ok_or(BAD_IMAGE)?];
    reader.next_frame(&mut pixels).map_err(|_| BAD_IMAGE)?;
    reader.finish().map_err(|_| BAD_IMAGE)?;
    Ok(bytes)
}

impl Session {
    pub(in crate::runtime) fn require_vision(
        &self,
        root: &Path,
        db: &Journal,
        draft: &str,
    ) -> Result<()> {
        if self.provider != Provider::Hermes || !draft.starts_with('/') {
            return Err(UNSUPPORTED.into());
        }
        let binding = setup::binding(db)?.ok_or(MISMATCH)?;
        binding.verify()?;
        let home = launch::home(&binding, root)?;
        if binding.provider != self.provider
            || binding.model != self.model
            || home != Path::new(&self.socket.profile)
        {
            return Err(MISMATCH.into());
        }
        let project = paths::installation(&binding.exe)
            .ok_or(UNSUPPORTED)?
            .join("hermes-agent");
        let probe = paths::interpreter(&binding.exe, &home)?
            .arg(include_str!("vision.py"))
            .arg(project)
            .arg(&self.model)
            .output()
            .map_err(|_| UNSUPPORTED)?;
        if !probe.status.success()
            || !matches!(probe.stdout.as_slice(), b"native\n" | b"native\r\n")
        {
            return Err(UNSUPPORTED.into());
        }
        Ok(())
    }

    pub(in crate::runtime) fn attach_png(
        &mut self,
        png: &str,
        command: &str,
        payload: &mut Value,
    ) -> Result<(File, String)> {
        if self.provider != Provider::Hermes || !command.starts_with('/') {
            return Err(UNSUPPORTED.into());
        }
        let bytes = decode(png)?;
        let stage = self.socket.rpc(
            "image.attach_bytes",
            json!({"session_id":self.id,"filename":"skill.png","content_base64":png}),
            &mut |_| {},
        )?;
        let path = Path::new(stage["path"].as_str().ok_or(BAD_STAGE)?);
        let home = Path::new(&self.socket.profile);
        let name = stage["name"].as_str().ok_or(BAD_STAGE)?;
        if stage["attached"] != true
            || stage["mime"] != "image/png"
            || stage["count"] != 1
            || stage["bytes"] != bytes.len()
            || stage["remainder"] != ""
            || !name.starts_with("upload_")
            || !name.ends_with(".png")
            || path.file_name().and_then(|f| f.to_str()) != Some(name)
            || !path.is_absolute()
            || path.parent() != Some(&home.join("cache/images"))
            || path.canonicalize().map_err(|_| BAD_STAGE)?
                != home
                    .canonicalize()
                    .map_err(|_| BAD_STAGE)?
                    .join("cache/images")
                    .join(name)
        {
            return Err(BAD_STAGE.into());
        }
        // Hermes owns cache cleanup and captures durable bytes on prompt.submit.
        let mut file = File::options()
            .read(true)
            .share_mode(1)
            .open(path)
            .map_err(|_| BAD_STAGE)?;
        let mut staged = Vec::new();
        (&mut file)
            .take(bytes.len() as u64 + 1)
            .read_to_end(&mut staged)
            .map_err(|_| BAD_STAGE)?;
        if staged != bytes {
            return Err(BAD_STAGE.into());
        }
        payload["attachments"] = json!([{"path":path,"mime":"image/png"}]);
        Ok((file, STANDARD.encode(Sha256::digest(&bytes))))
    }
}

#[test]
fn rejects_broken_or_unbounded_png() {
    for invalid in [
        "not png".into(),
        "iVBORw0KGgo=".into(),
        "A".repeat(3 * 1024 * 1024),
    ] {
        assert!(decode(&invalid).is_err());
    }
}
