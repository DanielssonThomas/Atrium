# Windows PowerShell 5.1 or later. See docs/windows.md for trusted offline preview maintenance.
[CmdletBinding()]
param(
    [string]$Source,
    [ValidateSet('Install','Verify','Upgrade','Repair','Rollback','Uninstall')]
    [string]$Action = 'Install'
)

$ErrorActionPreference = 'Stop'
$fromPackage = $Action -in 'Install','Upgrade','Repair'
if ($fromPackage -ne (![string]::IsNullOrWhiteSpace($Source))) {
    throw 'Supply -Source only for Install, Upgrade and Repair. Each requires a trusted unpacked preview.'
}
$programs = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Programs'))
$destination = Join-Path $programs 'Atrium'
$previous = Join-Path $programs 'Atrium.previous'
$shell = New-Object -ComObject WScript.Shell
$menu = $shell.SpecialFolders.Item('Programs')
$shortcut = Join-Path $menu 'Atrium.lnk'
$exe = Join-Path $destination 'Atrium.exe'
$receipt = '.atrium-preview.sha256'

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

# Always obtain paths from the filesystem. The receipt is comparison data only.
function Read-Payload([string]$Path, [switch]$Installed, [switch]$AllowMissing) {
    $package = (Get-Item -LiteralPath $Path -Force).FullName
    $files = [Collections.Generic.List[string]]::new()
    $folders = [Collections.Generic.List[string]]::new()
    $rows = [Collections.Generic.List[string]]::new()
    $directories = [Collections.Generic.Queue[string]]::new()
    $directories.Enqueue($package)
    while ($directories.Count) {
        $directory = $directories.Dequeue()
        Assert-PlainItem (Get-Item -LiteralPath $directory -Force)
        foreach ($item in Get-ChildItem -LiteralPath $directory -Force) {
            if ($directory -eq $package) {
                if ($Installed -and $item.Name -eq $receipt) {
                    Assert-PlainItem $item
                    continue
                }
                $allowed = if ($item.PSIsContainer) { $item.Name -in 'models','notices' }
                    else { $item.Name -eq 'Atrium.exe' -or $item.Extension -eq '.dll' }
                if (!$allowed) {
                    if ($Installed) { throw "Unexpected item at $($item.FullName)" }
                    continue
                }
            }
            Assert-PlainItem $item
            $name = $item.FullName.Substring($package.Length).TrimStart('\')
            if ($item.PSIsContainer) {
                $folders.Add($name)
                $rows.Add("dir *$name")
                $directories.Enqueue($item.FullName)
            } else {
                if (!$item.Length) { throw "Empty file at $($item.FullName)" }
                $files.Add($name)
                $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $item.FullName).Hash
                $rows.Add("$hash *$name")
            }
        }
    }
    if (!$AllowMissing) {
        $required = 'Atrium.exe','sherpa-onnx-c-api.dll','onnxruntime.dll','models\ggml-tiny.en.bin',
            'models\ggml-base.en.bin','models\wake\encoder.onnx','models\wake\decoder.onnx',
            'models\wake\joiner.onnx','models\wake\tokens.txt','models\wake\bpe.model'
        foreach ($name in $required) {
            if ($name -notin $files) { throw "Missing $name in $package" }
        }
        if (!($files -like 'notices\*')) { throw "Missing notices in $package" }
    }
    $rows.Sort([StringComparer]::Ordinal)
    $inventory = "Atrium preview v1|$($rows -join '|')"
    if ($Installed) {
        $record = Join-Path $package $receipt
        if (![IO.File]::Exists($record)) { throw "Missing preview receipt in $package. Review the folder manually." }
        $saved = [IO.File]::ReadAllText($record)
        if ($AllowMissing) {
            $entries = $saved.Split('|')
            foreach ($row in $rows) {
                if ($row -cnotin $entries) { throw "Changed or unexpected file in $package. Preserve it separately." }
            }
        } elseif ($saved -cne $inventory) {
            throw "Changed or missing files in $package. Check the trusted source."
        }
        $inventory = $saved
    }
    [pscustomobject]@{ Files = $files; Folders = $folders; Inventory = $inventory }
}

function Move-Preview($From, $To, [switch]$Link) {
    if ($Link) { [IO.File]::Move($From, $To) } else { [IO.Directory]::Move($From, $To) }
    $undo.Push(@{From=$From; To=$To; Link=$Link.IsPresent})
}

# Only remove inventoried files under our own temporary sibling. Leave unknown items alone.
function Remove-PreviewCopy($Folder, $Payload) {
    if (![IO.Directory]::Exists($Folder)) { return }
    if ([IO.Path]::GetDirectoryName($Folder) -ne $programs -or
        [IO.Path]::GetFileName($Folder) -notmatch '^Atrium-[a-f0-9]{32}$') { throw 'Unexpected staging path' }
    Assert-PlainItem (Get-Item -LiteralPath $Folder -Force)
    foreach ($name in $Payload.Folders) {
        $dir = Join-Path $Folder $name
        if ([IO.Directory]::Exists($dir)) { Assert-PlainItem (Get-Item -LiteralPath $dir -Force) }
    }
    foreach ($name in $Payload.Files) {
        $file = Join-Path $Folder $name
        if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) }
    }
    [IO.File]::Delete((Join-Path $Folder $receipt))
    foreach ($name in ($Payload.Folders | Sort-Object Length -Descending)) {
        $dir = Join-Path $Folder $name
        if ([IO.Directory]::Exists($dir)) { [IO.Directory]::Delete($dir) }
    }
    [IO.Directory]::Delete($Folder)
}

$mutex = [Threading.Mutex]::new($false, 'Local\AtriumPreviewMaintenance')
if (!$mutex.WaitOne(0)) { $mutex.Dispose(); throw 'Another preview operation is running.' }
try {
    $current = $backup = $incoming = $null
    if (Test-Path -LiteralPath $programs) { Assert-PlainItem (Get-Item -LiteralPath $programs -Force) }
    $hasLink = Test-Path -LiteralPath $shortcut
    $hasPrevious = Test-Path -LiteralPath $previous
    if ($Action -eq 'Install') {
        Assert-Available $destination
        Assert-Available $previous
        Assert-Available $shortcut
    } else {
        if ($hasLink) {
            Assert-PlainItem (Get-Item -LiteralPath $shortcut -Force)
            if ($shell.CreateShortcut($shortcut).TargetPath -ne $exe) { throw 'Unexpected shortcut target.' }
        } elseif ($Action -notin 'Repair','Uninstall') { throw 'Missing shortcut. Use Repair.' }
        if ($Action -eq 'Rollback' -and !$hasPrevious) { throw 'No previous preview is available.' }
        $current = Read-Payload $destination -Installed -AllowMissing:($Action -eq 'Repair')
        if ($hasPrevious) { $backup = Read-Payload $previous -Installed }
        if ($Action -eq 'Verify') {
            "Verified $exe SHA256 $((Get-FileHash -Algorithm SHA256 -LiteralPath $exe).Hash). Rollback available: $hasPrevious"
            return
        }
        foreach ($process in Get-Process -Name Atrium -ErrorAction SilentlyContinue) {
            if ($process.Path -in $exe,(Join-Path $previous 'Atrium.exe')) { throw 'Close Atrium before maintenance.' }
        }
    }
    if ($fromPackage) {
        $Source = (Get-Item -LiteralPath $Source -Force).FullName
        $incoming = Read-Payload $Source
        if ($Action -eq 'Upgrade' -and $incoming.Inventory -ceq $current.Inventory) {
            throw 'The same preview is already installed. Use Repair for missing files.'
        }
        if ($Action -eq 'Repair' -and $incoming.Inventory -cne $current.Inventory) {
            throw 'Repair requires the same preview. Select the original package.'
        }
    }

    $stage = Join-Path $programs "Atrium-$([guid]::NewGuid().ToString('N'))"
    $retired = Join-Path $programs "Atrium-$([guid]::NewGuid().ToString('N'))"
    $old = Join-Path $programs "Atrium-$([guid]::NewGuid().ToString('N'))"
    $tempLink = Join-Path $menu "$([guid]::NewGuid()).lnk"
    $undo = [Collections.Generic.Stack[hashtable]]::new()
    try {
        if ($fromPackage) {
            foreach ($name in $incoming.Folders) {
                [IO.Directory]::CreateDirectory((Join-Path $stage $name)) | Out-Null
            }
            foreach ($name in $incoming.Files) {
                $target = Join-Path $stage $name
                [IO.File]::Copy((Join-Path $Source $name), $target)
                [IO.File]::SetAttributes($target, [IO.FileAttributes]::Normal)
            }
            [IO.File]::WriteAllText((Join-Path $stage $receipt), $incoming.Inventory)
            $null = Read-Payload $stage -Installed
        }
        if (!$hasLink -and $Action -ne 'Uninstall') {
            $link = $shell.CreateShortcut($tempLink)
            $link.TargetPath = $exe
            $link.WorkingDirectory = $destination
            $link.Save()
            if (![IO.File]::Exists($tempLink)) { throw 'Shortcut creation failed.' }
        }
        if ($hasPrevious -and $Action -in 'Upgrade','Uninstall') { Move-Preview $previous $retired }
        switch ($Action) {
            'Upgrade' { Move-Preview $destination $previous }
            'Repair' { Move-Preview $destination $old }
            'Rollback' {
                Move-Preview $destination $old
                Move-Preview $previous $destination
                Move-Preview $old $previous
            }
            'Uninstall' {
                Move-Preview $destination $old
                if ($hasLink) { Move-Preview $shortcut $tempLink -Link }
            }
        }
        if ($fromPackage) { Move-Preview $stage $destination }
        if (!$hasLink -and $Action -ne 'Uninstall') { Move-Preview $tempLink $shortcut -Link }
        $undo.Clear()
    } finally {
        while ($undo.Count) {
            $move = $undo.Pop()
            if ($move.Link) { [IO.File]::Move($move.To, $move.From) }
            else { [IO.Directory]::Move($move.To, $move.From) }
        }
        [IO.File]::Delete($tempLink)
        Remove-PreviewCopy $stage $incoming
    }
    Remove-PreviewCopy $retired $backup
    Remove-PreviewCopy $old $current
    "Atrium preview $Action complete. Application data preserved."
} finally {
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}
