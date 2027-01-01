# Run from any path with PowerShell 7 or later after npm ci.
#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $manifest = 'src-tauri/Cargo.toml'
    node tools/docs.mjs --check &&
        node --test tools/architecture/*.test.mjs &&
        node tools/architecture/check.mjs &&
        npm run check &&
        npm test &&
        npm run build &&
        cargo fmt --manifest-path $manifest --check &&
        cargo clippy --locked --release --manifest-path $manifest --all-targets -- -D warnings &&
        cargo test --locked --release --manifest-path $manifest &&
        cargo build --locked --release --manifest-path $manifest
    if ($LASTEXITCODE -ne 0) { throw "Verification failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}
