use super::Bridge;
use serde_json::{json, Value};
use std::io::{self, BufRead, Read, Write};

fn response(message: &Value, profile: &str, tools: &[Value], bridge: &Bridge) -> Option<Value> {
    let id = message.get("id")?;
    let error = |code: i32, text: &str| json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":text}});
    if message["jsonrpc"] != "2.0" || !(id.is_string() || id.is_i64()) {
        return Some(error(-32600, "Invalid request"));
    }
    let params = &message["params"];
    let result = match message["method"].as_str()? {
        "initialize" => json!({
            "protocolVersion":"2025-06-18",
            "capabilities":{"tools":{}},
            "serverInfo":{"name":"atrium-workspace","version":env!("CARGO_PKG_VERSION")}
        }),
        "ping" => json!({}),
        "tools/list" => json!({"tools":tools}),
        "tools/call" => {
            let name = &params["name"];
            let args = &params["arguments"];
            if args["profile"] != profile || !tools.iter().any(|t| t["name"] == *name) {
                return Some(error(-32602, "Invalid workspace request"));
            }
            let receipt = bridge
                .request(name.as_str()?, args)
                .unwrap_or_else(|| json!({"status":"unknown"}));
            let success = matches!(
                receipt["status"].as_str(),
                Some("ok" | "observed" | "applied")
            );
            json!({"content":[{"type":"text","text":receipt.to_string()}],"isError":!success})
        }
        _ => return Some(error(-32601, "Unsupported method")),
    };
    Some(json!({"jsonrpc":"2.0","id":id,"result":result}))
}

pub(super) fn run(bridge: &Bridge, profile: &str, tools: &[Value]) {
    let mut input = io::stdin().lock();
    loop {
        let mut line = Vec::new();
        if input
            .by_ref()
            .take(128 * 1024)
            .read_until(b'\n', &mut line)
            .is_err()
            || line.last() != Some(&b'\n')
        {
            break;
        }
        let reply = match serde_json::from_slice::<Value>(&line) {
            Ok(m) => response(&m, profile, tools, bridge),
            Err(_) => Some(
                json!({"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Invalid JSON"}}),
            ),
        };
        if let Some(reply) = reply {
            let mut out = io::stdout().lock();
            if writeln!(out, "{reply}").and_then(|_| out.flush()).is_err() {
                break;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_other_profiles_and_unknown_tools_and_never_guesses_visibility() {
        let tools = [json!({"name":"workspace.snapshot"})];
        let bridge = Bridge::default();
        let call = |name: &str, profile: &str| {
            response(
                &json!({"jsonrpc":"2.0","id":4,"method":"tools/call",
            "params":{"name":name,"arguments":{"profile":profile,"version":1}}}),
                "a",
                &tools,
                &bridge,
            )
            .unwrap()
        };
        assert_eq!(call("workspace.snapshot", "b")["error"]["code"], -32602);
        assert_eq!(call("run", "a")["error"]["code"], -32602);
        let receipt = call("workspace.snapshot", "a");
        assert_eq!(receipt["result"]["isError"], true);
        assert_eq!(
            receipt["result"]["content"][0]["text"],
            r#"{"status":"unknown"}"#
        );
    }
}
