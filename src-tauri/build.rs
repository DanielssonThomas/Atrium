fn main() {
    let manifest = tauri_build::AppManifest::new().commands(&["place_views"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("generate Windows resources and scoped permissions");
}
