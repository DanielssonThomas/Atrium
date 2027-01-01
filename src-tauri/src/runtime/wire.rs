use serde::Serialize;

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Day {
    pub date: String,
    pub turns: u32,
    pub tokens: Option<u32>,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Reading {
    pub value: Option<u32>,
    pub covered: u32,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Signals {
    pub cpu: Reading,
    pub gpu: Reading,
    pub inference: Reading,
    pub ram: Reading,
    pub estimate: Reading,
    pub settled: Reading,
    pub allowance: Reading,
    pub observed: Option<u32>,
    pub reset: Option<u32>,
}
#[derive(serde::Deserialize)]
#[serde(deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RouteFilter {
    pub from: String,
    pub through: String,
    pub model: String,
    pub provider: String,
    pub outcome: String,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Route {
    #[cfg_attr(test, ts(optional = nullable))]
    pub signals: Option<Signals>,
    pub provider: Option<Provider>,
    pub date: String,
    pub model: Option<String>,
    pub outcome: String,
    pub turns: u32,
    pub covered: u32,
    pub input: Option<u32>,
    pub output: Option<u32>,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Activity {
    pub days: Vec<Day>,
    pub routes: Vec<Route>,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct MemoryReport {
    #[cfg_attr(test, ts(optional = nullable))]
    pub share_preferences: Option<bool>,
    pub historical: Vec<Observation>,
    pub observations: Vec<Observation>,
    pub days: Vec<Day>,
    pub preferences: Option<Vec<String>>,
    pub notes: Option<Vec<String>>,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Observation {
    pub date: String,
    pub preferences: Option<u32>,
    pub notes: Option<u32>,
}

#[derive(Serialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Attribution {
    pub receipts: u32,
    pub covered: u32,
    pub worker: Option<u32>,
    pub voice: Option<u32>,
}
#[derive(Serialize, Default)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Usage {
    #[cfg_attr(test, ts(optional = nullable))]
    pub attribution: Option<Attribution>,
    pub settled: u32,
    pub covered: u32,
    pub tokens: Option<u32>,
    pub input: Option<u32>,
    pub output: Option<u32>,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Line {
    pub role: String,
    pub text: String,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LocalModel {
    pub name: String,
    pub file: Option<String>,
    pub size_mib: Option<u32>,
    pub architecture: Option<String>,
    pub context: Option<u32>,
    pub alias: Option<String>,
    pub parts: u32,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct LocalService {
    pub installed: bool,
    pub port: Option<u16>,
    pub models: Vec<String>,
}
#[derive(Clone, Copy, PartialEq, Eq, Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Provider {
    Hermes,
    Ollama,
    Chatgpt,
}
#[derive(Serialize, serde::Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Reasoning {
    pub levels: Vec<String>,
    pub current: Option<String>,
}
#[derive(Serialize, serde::Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Subscription {
    pub state: String,
    pub models: Vec<String>,
}
#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Setup {
    pub provider: Provider,
    pub local: LocalService,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(test, ts(optional))]
    pub available_mib: Option<u32>,
    pub min_context: u32,
    pub catalog: Vec<LocalModel>,
    pub launcher: Option<String>,
    pub models: Vec<String>,
    pub selected: Option<String>,
    pub automatic: bool,
    pub online: bool,
    pub usage: Usage,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Archived {
    pub session: String,
    pub provider: Provider,
    pub model: String,
    pub changed: u32,
    pub messages: u32,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Snapshot {
    pub context: Context,
    pub session: String,
    pub model: String,
    pub history: Vec<Line>,
    #[cfg_attr(test, ts(optional = nullable))]
    pub submitted_index: Option<u32>,
    pub pending: Option<String>,
    pub running: bool,
    #[cfg_attr(test, ts(optional = nullable))]
    pub active_runs: Option<u32>,
    pub uncertain: bool,
    pub recovery: Option<String>,
    pub decisions: u32,
    pub outcome: Option<String>,
    pub usage: Usage,
}

#[derive(Serialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Context {
    #[cfg_attr(test, ts(optional = nullable))]
    pub handoff: Option<String>,
    pub observed: Option<u32>,
    pub last_input: Option<u32>,
    pub last_output: Option<u32>,
    pub tokens: Option<u32>,
    pub limit: Option<u32>,
    pub source: Option<String>,
}

#[derive(Serialize, serde::Deserialize)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Compression {
    pub enabled: bool,
    pub ratio: f64,
    pub selected: f64,
    pub cap: Option<u32>,
}

#[derive(Serialize, Clone)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Progress {
    pub operation: String,
    pub admission: String,
    pub text: String,
}

#[test]
fn runtime_types_match_renderer() {
    use ts_rs::TS;
    let source = [
        Attribution::decl(),
        Usage::decl(),
        Day::decl(),
        Reading::decl(),
        Signals::decl(),
        RouteFilter::decl(),
        Route::decl(),
        Activity::decl(),
        MemoryReport::decl(),
        Observation::decl(),
        Line::decl(),
        LocalModel::decl(),
        Provider::decl(),
        Subscription::decl(),
        Reasoning::decl(),
        LocalService::decl(),
        Setup::decl(),
        Archived::decl(),
        Snapshot::decl(),
        Context::decl(),
        Compression::decl(),
        Progress::decl(),
        crate::limits::Limits::decl(),
        crate::speech::Recognizer::decl(),
    ]
    .map(|d| format!("export {d}\n"))
    .join("");
    let path = "../src/libs/native/wire.ts";
    if std::env::var_os("ATRIUM_EXPORT_TYPES").is_some() {
        std::fs::write(path, &source).unwrap();
    }
    assert_eq!(
        std::fs::read_to_string(path).unwrap().replace("\r\n", "\n"),
        source
    );
}
