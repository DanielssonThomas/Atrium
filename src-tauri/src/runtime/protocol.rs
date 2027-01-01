use super::Result;
use serde_json::Value;
use std::net::{IpAddr, SocketAddr};

pub const PROTOCOL: &str = "hermes-gateway-v1";
pub const MISMATCH:&str="Hermes identity or protocol mismatch. Restore the original installation and profile, then reconnect.";

pub fn field<'a>(v: &'a Value, k: &str) -> Result<&'a str> {
    v[k].as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| MISMATCH.into())
}
pub fn owner(endpoint: &Value, description: &Value, profile: &str) -> Result<()> {
    let capabilities = &description["capabilities"];
    if field(description, "instance_id")? != field(endpoint, "instance_id")?
        || field(description, "profile_id")? != profile
        || description["authority_epoch"].as_u64().is_none()
        || description["authority_epoch"] != endpoint["authority_epoch"]
        || ![
            "durable-admission-v1",
            "event-replay-v1",
            "local-cli-create-v1",
        ]
        .iter()
        .all(|cap| {
            capabilities
                .as_array()
                .is_some_and(|caps| caps.iter().any(|c| c == *cap))
        })
        || !description["session_create"]["sources"]
            .as_array()
            .is_some_and(|v| v.iter().any(|s| s == "gui"))
    {
        return Err(MISMATCH.into());
    }
    Ok(())
}
pub fn local_socket(url: &str, origin: &str) -> Result<SocketAddr> {
    let endpoint = url::Url::parse(url).map_err(|_| MISMATCH)?;
    let ip = match endpoint.host() {
        Some(url::Host::Ipv4(v)) => IpAddr::V4(v),
        Some(url::Host::Ipv6(v)) => IpAddr::V6(v),
        _ => return Err(MISMATCH.into()),
    };
    let addr = SocketAddr::new(ip, endpoint.port().ok_or(MISMATCH)?);
    if !ip.is_loopback()
        || origin != format!("http://{addr}")
        || url != format!("ws://{addr}/api/ws")
    {
        return Err(MISMATCH.into());
    }
    Ok(addr)
}
pub fn check_receipt<'a>(
    v: &'a Value,
    profile: &str,
    session: &str,
    admission: Option<&str>,
) -> Result<&'a str> {
    let actual = field(v, "admission_id")?;
    if v["ref"]["session_id"] != session
        || v["ref"]["profile_id"] != profile
        || admission.is_some_and(|a| a != actual)
    {
        return Err(MISMATCH.into());
    }
    Ok(actual)
}
