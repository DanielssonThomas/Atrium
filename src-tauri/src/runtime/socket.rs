use super::{
    protocol::{field, local_socket, owner, MISMATCH, PROTOCOL},
    Result,
};
use serde_json::{json, Value};
use std::{
    net::TcpStream,
    time::{Duration, Instant},
};
use tungstenite::{
    client::IntoClientRequest, http::header::SEC_WEBSOCKET_PROTOCOL, Message, WebSocket,
};

pub const LOST: &str = "Connection interrupted. Checking the original session…";
pub(super) const CREATE_INTERRUPTED: &str =
    "Hermes could not prepare the conversation. Reconnect to check it.";
pub struct Socket {
    ws: WebSocket<TcpStream>,
    next: u64,
    pub profile: String,
}

impl Socket {
    pub fn open(data: Value, home: String) -> Result<Self> {
        let endpoint = &data["endpoint"];
        let profile = field(endpoint, "profile_id")?;
        if !profile.eq_ignore_ascii_case(&home)
            || data["protocol"] != PROTOCOL
            || endpoint["runtime_protocol"] != 1
            || (endpoint["code_sha"].is_string() && endpoint["code_sha"] != data["client_code_sha"])
        {
            return Err(MISMATCH.into());
        }
        let url = field(&data, "url")?;
        let address = local_socket(url, field(endpoint, "api_origin")?)?;
        let timeout = Duration::from_secs(8);
        let stream = TcpStream::connect_timeout(&address, timeout).map_err(|_| LOST)?;
        stream.set_read_timeout(Some(timeout)).map_err(|_| LOST)?;
        stream.set_write_timeout(Some(timeout)).map_err(|_| LOST)?;
        let mut request = url.into_client_request().map_err(|_| MISMATCH)?;
        let mut protocol = tungstenite::http::HeaderValue::from_str(&format!(
            "{PROTOCOL}, hermes-gateway-ticket.{}",
            field(&data, "ticket")?
        ))
        .map_err(|_| MISMATCH)?;
        protocol.set_sensitive(true);
        request
            .headers_mut()
            .insert(SEC_WEBSOCKET_PROTOCOL, protocol);
        let (ws, response) = tungstenite::client(request, stream).map_err(|_| LOST)?;
        if response
            .headers()
            .get(SEC_WEBSOCKET_PROTOCOL)
            .is_none_or(|v| v != PROTOCOL)
        {
            return Err(MISMATCH.into());
        }
        let mut client = Self {
            ws,
            next: 0,
            profile: profile.to_string(),
        };
        let identity = client.rpc("runtime.describe", json!({}), &mut |_| {})?;
        owner(endpoint, &identity, profile)?;
        client.rpc(
            "client.capabilities",
            json!({"server_requests":true,"desktop_local":true}),
            &mut |_| {},
        )?;
        Ok(client)
    }
    fn send(&mut self, v: Value) -> Result<()> {
        self.ws
            .send(Message::Text(v.to_string().into()))
            .map_err(|_| LOST.into())
    }
    pub fn rpc(
        &mut self,
        method: &str,
        params: Value,
        events: &mut dyn FnMut(&Value),
    ) -> Result<Value> {
        self.next += 1;
        let id = self.next.to_string();
        self.send(json!({"jsonrpc":"2.0","id":id,"method":method,"params":params}))?;
        let start = Instant::now();
        while start.elapsed() < Duration::from_secs(30) {
            match self.ws.read().map_err(|_| LOST)? {
                Message::Text(t) => {
                    let v: Value = serde_json::from_str(&t).map_err(|_| MISMATCH)?;
                    if v["method"] == "event" {
                        events(&v["params"]);
                        continue;
                    }
                    if v["method"].is_string() {
                        if !v["id"].is_null() {
                            self.send(json!({"jsonrpc":"2.0","id":v["id"],"error":{"code":-32601,"message":"Unsupported client request"}}))?;
                        }
                        continue;
                    }
                    if v["id"] == id {
                        if !v["error"].is_null() {
                            if method == "session.create" && v["error"]["code"] == -32603 {
                                return Err(CREATE_INTERRUPTED.into());
                            }
                            return Err(format!(
                                "Hermes declined {method}. Check the local route and session."
                            ));
                        }
                        return v.get("result").cloned().ok_or_else(|| MISMATCH.into());
                    }
                }
                Message::Close(_) => return Err(LOST.into()),
                _ => {}
            }
        }
        Err(LOST.into())
    }
}
