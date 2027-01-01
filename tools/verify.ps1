# Run from any path with PowerShell 7 or later after npm ci.
#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    # Generate speech bindings for the target Windows ABI.
    if (-not $env:LIBCLANG_PATH -and (Test-Path "$env:ProgramFiles\LLVM\bin\libclang.dll")) {
        $env:LIBCLANG_PATH = "$env:ProgramFiles\LLVM\bin"
    }
    if (-not (Get-Command cmake -ErrorAction SilentlyContinue)) {
        $vs = Get-Item "${env:ProgramFiles}\Microsoft Visual Studio\*\*\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $vs) { throw 'Install CMake or the Visual Studio C++ CMake tools.' }
        $env:PATH = "$($vs.DirectoryName);$env:PATH"
    }
    $manifest = 'src-tauri/Cargo.toml'
    node tools/docs.mjs --check &&
        node --test tools/architecture/*.test.mjs &&
        .\tools\windows\install.test.ps1 &&
        node tools/architecture/check.mjs &&
        npm run check &&
        npm test &&
        npm run build &&
        cargo fmt --manifest-path $manifest --check &&
        cargo clippy --locked --release --manifest-path $manifest --all-targets -- -D warnings &&
        .\tools\windows\stage-test-runtime.ps1 -Manifest $manifest &&
        cargo test --locked --release --manifest-path $manifest &&
        cargo build --locked --release --manifest-path $manifest
    if ($LASTEXITCODE -ne 0) { throw "Verification failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}
