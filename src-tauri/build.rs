fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&[
        "place_views",
        "inspect_runtime",
        "clear_usage",
        "configure_runtime",
        "resume_session",
        "send_turn",
        "resolve_turn",
        "cancel_turn",
        "lab_mode",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("generate Windows resources and scoped permissions");
}
