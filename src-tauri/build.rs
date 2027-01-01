fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&[
        "place_views",
        "inspect_runtime",
        "locate_server",
        "start_server",
        "register_model",
        "memory_report",
        "read_activity",
        "forget_counts",
        "start_output",
        "stop_output",
        "renew_output",
        "prepare_voice",
        "release_voice",
        "transcribe",
        "start_wake",
        "stop_wake",
        "wake_frame",
        "reveal_workspace",
        "read_limits",
        "save_limits",
        "clear_usage",
        "configure_runtime",
        "resume_session",
        "restart_session",
        "send_turn",
        "resolve_turn",
        "cancel_turn",
        "lab_mode",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("generate Windows resources and scoped permissions");
}
