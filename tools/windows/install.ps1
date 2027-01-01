# Windows PowerShell 5.1. Run .\install.ps1 -Source <trusted unpacked preview directory>.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Source)

$ErrorActionPreference = 'Stop'
$package = (Get-Item -LiteralPath $Source -Force).FullName
$programs = Join-Path $env:LOCALAPPDATA 'Programs'
$destination = Join-Path $programs 'Atrium'
$shell = New-Object -ComObject WScript.Shell
$menu = $shell.SpecialFolders.Item('Programs')
$shortcut = Join-Path $menu 'Atrium.lnk'

function Assert-Available($Path) {
    if (Test-Path -LiteralPath $Path) {
        throw "$Path already exists. Review and move it aside before installing this preview."
    }
}

function Assert-PlainItem($Item) {
    if ($Item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Unexpected link at $($Item.FullName)"
    }
}

Assert-Available $destination
Assert-Available $shortcut
if (Test-Path -LiteralPath $programs) {
    Assert-PlainItem (Get-Item -LiteralPath $programs -Force)
}

# Collect the payload before writing. Reject links before entering a subtree.
$files = [Collections.Generic.List[string]]::new()
$directories = [Collections.Generic.Queue[string]]::new()
$directories.Enqueue($package)
while ($directories.Count) {
    $directory = $directories.Dequeue()
    Assert-PlainItem (Get-Item -LiteralPath $directory -Force)
    foreach ($item in Get-ChildItem -LiteralPath $directory -Force) {
        if ($directory -eq $package) {
            if ($item.PSIsContainer) {
                if ($item.Name -notin 'models','notices') { continue }
            } elseif ($item.Name -ne 'Atrium.exe' -and $item.Extension -ne '.dll') {
                continue
            }
        }
        Assert-PlainItem $item
        if ($item.PSIsContainer) {
            $directories.Enqueue($item.FullName)
        } else {
            if (!$item.Length) { throw "Empty file at $($item.FullName)" }
            $files.Add($item.FullName.Substring($package.Length).TrimStart('\'))
        }
    }
}

$required = 'Atrium.exe','sherpa-onnx-c-api.dll','onnxruntime.dll','models\ggml-tiny.en.bin',
    'models\ggml-base.en.bin','models\wake\encoder.onnx','models\wake\decoder.onnx','models\wake\joiner.onnx',
    'models\wake\tokens.txt','models\wake\bpe.model'
foreach ($name in $required) {
    if ($name -notin $files) { throw "Missing $name in $package" }
}
if (!($files -like 'notices\*')) { throw "Missing notices in $package" }

[IO.Directory]::CreateDirectory($programs) | Out-Null
$stage = Join-Path $programs ([guid]::NewGuid().ToString())
$tempLink = Join-Path $menu "$([guid]::NewGuid()).lnk"
$created = [Collections.Generic.Stack[string]]::new()
try {
    foreach ($name in $files) {
        $target = Join-Path $stage $name
        $folder = [IO.Path]::GetDirectoryName($target)
        while (![IO.Directory]::Exists($folder)) {
            $created.Push($folder)
            $folder = [IO.Path]::GetDirectoryName($folder)
        }
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
        [IO.File]::Copy((Join-Path $package $name), $target)
        $created.Push($target)
    }
    $link = $shell.CreateShortcut($tempLink)
    $link.TargetPath = Join-Path $destination 'Atrium.exe'
    $link.WorkingDirectory = $destination
    $link.Save()
    [IO.Directory]::Move($stage, $destination)
    $created.Clear()
    [IO.File]::Move($tempLink, $shortcut)
    "Installed $destination\Atrium.exe with shortcut $shortcut"
} finally {
    [IO.File]::Delete($tempLink)
    foreach ($path in ($created | Sort-Object Length -Descending)) {
        if ([IO.Directory]::Exists($path)) { [IO.Directory]::Delete($path) }
        else { [IO.File]::Delete($path) }
    }
}
