//! A single-use note in the profile's journal file. The Windows user, Hermes
//! home, original session, destination and creation request bind the ciphertext.
use super::{storage, Journal, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use windows::Win32::{
    Foundation::{LocalFree, HLOCAL},
    Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
    },
};

const INVALID: &str =
    "The protected handoff could not be verified. Reopen the original conversation.";

pub(super) fn init(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS handoff_v1(
        destination TEXT PRIMARY KEY, checkpoint BLOB NOT NULL);",
    )
}

fn protect(input: &[u8], entropy: &[u8], seal: bool) -> Result<Vec<u8>> {
    fn blob(bytes: &[u8]) -> Result<CRYPT_INTEGER_BLOB> {
        Ok(CRYPT_INTEGER_BLOB {
            cbData: bytes.len().try_into().map_err(|_| INVALID)?,
            pbData: bytes.as_ptr().cast_mut(),
        })
    }
    let data = blob(input)?;
    let scope = blob(entropy)?;
    let mut output = CRYPT_INTEGER_BLOB::default();
    // DPAPI reads both buffers synchronously. Its successful result is owned
    // by this call, copied before LocalFree, and never shared with a webview.
    unsafe {
        if seal {
            CryptProtectData(
                &data,
                None,
                Some(&scope),
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &data,
                None,
                Some(&scope),
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        }
        .map_err(|_| INVALID)?;
        if output.pbData.is_null() {
            return Err(INVALID.into());
        }
        let result = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(output.pbData.cast())));
        Ok(result)
    }
}

pub(in crate::runtime) struct Checkpoint<'a> {
    pub profile: &'a str,
    pub note: &'a str,
    pub epoch: &'a str,
    pub cursor: u64,
}

fn scope(profile: &str, previous: &str, next: &str, request: &str) -> Vec<u8> {
    json!(["atrium-handoff", 1, profile, previous, next, request])
        .to_string()
        .into_bytes()
}

impl Checkpoint<'_> {
    pub(super) fn store(
        self,
        db: &Connection,
        previous: &str,
        next: &str,
        request: &str,
    ) -> Result<()> {
        // Only a settled foreground may renew. Other sessions' operations
        // and approvals stay in their original journals and are never copied.
        let reference:Option<String>=db.query_row("SELECT id FROM turns WHERE session=? AND outcome IS NOT NULL ORDER BY rowid DESC LIMIT 1",[previous],|row|row.get(0)).optional().map_err(storage)?;
        let record = json!({"version":1,"note":self.note,"source":previous,"lastOperation":reference,
            "epoch":self.epoch,"cursor":self.cursor,"openRuns":[],"pendingRequests":[]});
        let sealed = protect(
            record.to_string().as_bytes(),
            &scope(self.profile, previous, next, request),
            true,
        )?;
        db.execute(
            "INSERT INTO handoff_v1(destination,checkpoint) VALUES(?,?)",
            params![next, sealed],
        )
        .map_err(storage)?;
        let restored = read(db, self.profile, next)?.ok_or(INVALID)?;
        if restored != record {
            return Err(INVALID.into());
        }
        Ok(())
    }
}

fn read(db: &Connection, profile: &str, next: &str) -> Result<Option<Value>> {
    let row = db
        .query_row(
            "SELECT c.previous,c.request,h.checkpoint FROM handoff_v1 h
        LEFT JOIN created_v2 c USING(destination) WHERE h.destination=?",
            [next],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, Vec<u8>>(2)?,
                ))
            },
        )
        .optional()
        .map_err(storage)?;
    let Some((previous, request, bytes)) = row else {
        return Ok(None);
    };
    let plaintext = protect(&bytes, &scope(profile, &previous, next, &request), false)?;
    let record: Value = serde_json::from_slice(&plaintext).map_err(|_| INVALID)?;
    if record["version"] != 1 || record["source"] != previous || !record["note"].is_string() {
        return Err(INVALID.into());
    }
    Ok(Some(record))
}

impl Journal {
    pub(in crate::runtime) fn handoff(
        &self,
        profile: &str,
        session: &str,
    ) -> Result<Option<String>> {
        Ok(read(&self.0, profile, session)?.and_then(|v| v["note"].as_str().map(str::to_owned)))
    }
}
