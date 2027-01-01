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
        $link | Add-Member ScriptMethod Save {
            if ($failSave) { throw "Shortcut creation failed" }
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
    & "$PSScriptRoot\install.ps1" -Source $source
    foreach ($file in $files) {
        if ([IO.File]::ReadAllText("$destination\$file") -ne $file) { throw $file }
    }
    if (Test-Path "$destination\private.txt") { throw 'Unexpected file' }
    if ([IO.File]::ReadAllText($shortcut) -ne "$destination\Atrium.exe") { throw 'Wrong target' }
    'Installer fixture passed'
} finally {
    $env:LOCALAPPDATA = $previous
    if (Test-Path $root) {
        Get-ChildItem -LiteralPath $root -Recurse -Force | Sort-Object FullName -Descending |
            ForEach-Object { Remove-Item -LiteralPath $_.FullName -Force }
        [IO.Directory]::Delete($root)
    }
}
