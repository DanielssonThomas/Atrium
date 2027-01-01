$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot ([guid]::NewGuid().ToString())
$source = "$root\source"
$previous = $env:LOCALAPPDATA
$destination = "$root\Programs\Atrium"
$shortcut = "$root\Menu\Atrium.lnk"

function New-Object($ComObject) {
    if ($ComObject -ne 'WScript.Shell') { throw 'Unexpected COM request' }
    $shell = [pscustomobject]@{ SpecialFolders = @{Programs="$root\Menu"} }
    $shell | Add-Member ScriptMethod CreateShortcut {
        param($path)
        $link = [pscustomobject]@{ Path=$path; TargetPath=''; WorkingDirectory='' }
        if ([IO.File]::Exists($path)) { $link.TargetPath = [IO.File]::ReadAllText($path) }
        $link | Add-Member ScriptMethod Save {
            if ($failSave) { throw "Shortcut creation failed" }
            if ($omitLink) { return }
            [IO.File]::WriteAllText($this.Path, $this.TargetPath)
        }
        return $link
    }
    return $shell
}

function ExpectFailure($pattern) {
    try { & "$PSScriptRoot\install.ps1" -Source $source }
    catch {
        if ($_.Exception.Message -match $pattern) { return }
        throw
    }
    throw "Expected rejection matching $pattern"
}

function Assert-Refused($pattern, [scriptblock]$command) {
    try { & $command }
    catch {
        if ($_.Exception.Message -match $pattern) { return }
        throw
    }
    throw "Expected rejection matching $pattern"
}

try {
    $env:LOCALAPPDATA = $root
    foreach ($dir in 'source\models\wake','source\notices','Menu','Programs') {
        [IO.Directory]::CreateDirectory("$root\$dir") | Out-Null
    }
    $files = 'Atrium.exe','onnxruntime.dll','sherpa-onnx-c-api.dll','extra.dll',
        'models\ggml-tiny.en.bin','models\ggml-base.en.bin','models\wake\encoder.onnx','models\wake\decoder.onnx',
        'models\wake\joiner.onnx','models\wake\tokens.txt','models\wake\bpe.model','notices\license.txt'
    foreach ($file in $files) { [IO.File]::WriteAllText("$source\$file", $file) }
    [IO.File]::WriteAllText("$source\private.txt", 'exclude')
    [IO.File]::WriteAllText($shortcut, 'existing')
    ExpectFailure 'already exists'
    if ([IO.File]::ReadAllText($shortcut) -ne 'existing') { throw 'Shortcut replaced' }
    [IO.File]::Delete($shortcut)
    [IO.Directory]::CreateDirectory($destination) | Out-Null
    ExpectFailure 'already exists'
    [IO.Directory]::Delete($destination)
    [IO.File]::Delete("$source\models\wake\bpe.model")
    ExpectFailure 'bpe.model'
    if ((Test-Path $destination) -or (Test-Path $shortcut)) { throw 'Partial install' }
    [IO.File]::WriteAllText("$source\models\wake\bpe.model", 'models\wake\bpe.model')
    $failSave = $true
    ExpectFailure "Shortcut creation failed"
    if (Get-ChildItem "$root\Programs") { throw "Staging files remain" }
    $failSave = $false
    $omitLink = $true
    Assert-Refused 'file|shortcut' { & "$PSScriptRoot\install.ps1" -Source $source }
    if (Get-ChildItem "$root\Programs") { throw 'Activation failed without cleanup' }
    $omitLink = $false
    Push-Location $root
    try { & "$PSScriptRoot\install.ps1" -Source '.\source' }
    finally { Pop-Location }
    foreach ($file in $files) {
        if ([IO.File]::ReadAllText("$destination\$file") -ne $file) { throw $file }
    }
    if (Test-Path "$destination\private.txt") { throw 'Unexpected file' }
    if ([IO.File]::ReadAllText($shortcut) -ne "$destination\Atrium.exe") { throw 'Wrong target' }
    $script = Join-Path $PSScriptRoot 'install.ps1'
    $profile = "$root\dev.atrium.desktop\atrium\operations.sqlite3"
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($profile)) | Out-Null
    [IO.File]::WriteAllText($profile, 'private journal')
    & $script -Action Verify
    Assert-Refused 'previous' { & $script -Action Rollback }
    $receipt = "$destination\.atrium-preview.sha256"
    [IO.File]::Move($receipt, "$root\record")
    Assert-Refused 'receipt' { & $script -Action Upgrade -Source $source }
    Assert-Refused 'receipt' { & $script -Action Uninstall }
    [IO.File]::Move("$root\record", $receipt)
    [IO.File]::WriteAllText("$source\Atrium.exe", 'v2')
    [IO.File]::Delete("$source\extra.dll")
    [IO.File]::WriteAllText("$source\models\ggml-tiny.en-q5_1.bin", 'optional')
    [IO.File]::WriteAllText("$destination\personal.txt", 'leave alone')
    Assert-Refused 'unexpected|changed' { & $script -Action Upgrade -Source $source }
    Assert-Refused 'unexpected|changed' { & $script -Action Uninstall }
    if ([IO.File]::ReadAllText("$destination\personal.txt") -ne 'leave alone') { throw 'Unknown file lost' }
    [IO.File]::Delete("$destination\personal.txt")
    & $script -Action Upgrade -Source $source
    Assert-Refused 'same|identical|already' { & $script -Action Upgrade -Source $source }
    if ([IO.File]::ReadAllText("$destination\Atrium.exe") -ne 'v2' -or
        (Test-Path "$destination\extra.dll") -or !(Test-Path "$destination\models\ggml-tiny.en-q5_1.bin")) {
        throw 'Upgrade mixed package versions'
    }
    [IO.File]::Delete("$destination\onnxruntime.dll")
    Assert-Refused 'changed|missing' { & $script -Action Verify }
    [IO.File]::WriteAllText("$source\Atrium.exe", 'foreign')
    Assert-Refused 'same' { & $script -Action Repair -Source $source }
    [IO.File]::WriteAllText("$source\Atrium.exe", 'v2')
    [IO.File]::Delete($shortcut)
    [IO.File]::Delete("$destination\notices\license.txt")
    & $script -Action Repair -Source $source
    & $script -Action Verify
    & $script -Action Rollback
    foreach ($file in $files) {
        if ([IO.File]::ReadAllText("$destination\$file") -ne $file) { throw "Rollback lost $file" }
    }
    if (Test-Path "$destination\models\ggml-tiny.en-q5_1.bin") { throw 'Incomplete rollback' }
    [IO.File]::WriteAllText("$source\Atrium.exe", 'v3')
    & $script -Action Upgrade -Source $source
    & $script -Action Rollback
    if ([IO.File]::ReadAllText("$destination\Atrium.exe") -ne 'Atrium.exe') { throw 'Wrong previous preview' }
    [IO.File]::WriteAllText($shortcut, 'foreign')
    Assert-Refused 'shortcut' { & $script -Action Uninstall }
    if ([IO.File]::ReadAllText($shortcut) -ne 'foreign') { throw 'Foreign shortcut removed' }
    [IO.File]::WriteAllText($shortcut, "$destination\Atrium.exe")
    $lock = [IO.File]::Open($shortcut, 'Open', 'Read', 'Read')
    try {
        Assert-Refused 'Move|in use|being used|used by another process' { & $script -Action Uninstall }
    } finally { $lock.Dispose() }
    & $script -Action Verify
    if ([IO.File]::ReadAllText("$destination.previous\Atrium.exe") -ne 'v3') { throw 'Lost rollback point' }
    [IO.Directory]::CreateDirectory("$destination\models\personal") | Out-Null
    Assert-Refused 'changed|unexpected' { & $script -Action Uninstall }
    [IO.Directory]::Delete("$destination\models\personal")
    & $script -Action Uninstall
    if ((Test-Path $destination) -or (Test-Path $shortcut) -or (Get-ChildItem "$root\Programs" -Force)) {
        throw 'Preview payload left behind'
    }
    if ([IO.File]::ReadAllText($profile) -ne 'private journal') { throw 'Profile changed' }
    'Installer fixture passed'
} finally {
    $env:LOCALAPPDATA = $previous
    if (Test-Path $root) {
        Get-ChildItem -LiteralPath $root -Recurse -Force | Sort-Object FullName -Descending |
            ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force }
        [IO.Directory]::Delete($root)
    }
}
