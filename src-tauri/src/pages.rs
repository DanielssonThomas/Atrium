//! Serve exactly two inert documents on a fresh loopback port.
//! They are external origins, separate from the privileged Tauri application.
use std::io::{self, BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;

pub struct Pages(u16);

impl Pages {
    pub fn start() -> io::Result<Self> {
        let listener = TcpListener::bind(("127.0.0.1", 0))?;
        let port = listener.local_addr()?.port();
        std::thread::Builder::new()
            .name("test-pages".into())
            .spawn(move || {
                let a = document("a", "North");
                let b = document("b", "South");
                for stream in listener.incoming().flatten() {
                    // A failed or cancelled load must not end the listener.
                    let _ = respond(stream, &a, &b);
                }
            })?;
        Ok(Self(port))
    }

    pub fn url(&self, id: &str) -> tauri::Url {
        format!("http://127.0.0.1:{}/{id}", self.0).parse().unwrap()
    }
}

fn document(id: &str, title: &str) -> String {
    let rows = (1..=64)
        .map(|row| format!(r#"<p><label><input type="checkbox"> {title} · {row:02}</label></p>"#))
        .collect::<String>();
    include_str!("page.html")
        .replace("@ID@", id)
        .replace("@TITLE@", title)
        .replace("@ROWS@", &rows)
}

fn respond(mut stream: TcpStream, a: &str, b: &str) -> io::Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(1)))?;
    stream.set_write_timeout(Some(Duration::from_secs(1)))?;
    let mut request = BufReader::new((&stream).take(8192));
    let mut line = String::new();
    request.read_line(&mut line)?;
    let (status, body) = match line.trim_end() {
        "GET /a HTTP/1.1" => ("200 OK", a),
        "GET /b HTTP/1.1" => ("200 OK", b),
        _ => ("404 Not Found", ""),
    };
    loop {
        line.clear();
        if request.read_line(&mut line)? == 0 {
            return Ok(());
        }
        if line == "\r\n" {
            break;
        }
    }
    write!(stream, "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\n\
        Content-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\
        Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'\r\n\
        Permissions-Policy: camera=(), microphone=(), geolocation=(), display-capture=()\r\n\r\n{body}",body.len())
}
