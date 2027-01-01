# Cargo may place test binaries in a hashed output folder. Windows searches
# System32 before PATH, which can load an older, incompatible ONNX Runtime.
param([Parameter(Mandatory)][string]$Manifest)
$ErrorActionPreference = 'Stop'
$metadata = cargo metadata --locked --format-version 1 --no-deps --manifest-path $Manifest | ConvertFrom-Json
if ($LASTEXITCODE) { throw 'Cargo metadata failed' }
$release = Join-Path $metadata.target_directory 'release'
$targets = cargo test --locked --release --no-run --message-format json-render-diagnostics --manifest-path $Manifest |
    ForEach-Object { $_ | ConvertFrom-Json } |
    Where-Object { $_.executable -and $_.target.name -eq 'atrium' -and $_.profile.test }
if ($LASTEXITCODE -or !$targets) { throw 'Could not locate Atrium test executable' }
foreach ($target in $targets) {
    $out = Split-Path -Parent $target.executable
    if ($out -eq $release) { continue }
    foreach ($dll in 'sherpa-onnx-c-api.dll','onnxruntime.dll','onnxruntime_providers_shared.dll') {
        Copy-Item -LiteralPath (Join-Path $release $dll) -Destination $out -Force
    }
}
