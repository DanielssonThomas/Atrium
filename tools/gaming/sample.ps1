#Requires -Version 7.0
# Snapshot screening only. Keep the NDJSON stream private to the reducer.
[CmdletBinding()]
param(
    [hashtable]$Roots = @{},
    [ValidateRange(1,600)][int]$Seconds = 10,
    [ValidateRange(1,120)][int]$Intervals = 1,
    [switch]$Gpu
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows) { throw 'Windows process counters required.' }

$roles = @{ sampler = @($PID) }
foreach ($key in $Roots.Keys) {
    if ($key -cnotin 'desktop','gateway','worker','connector','audio','detector','inference','shared') {
        throw 'Unknown root role.'
    }
    $roles[$key] = [int[]]@($Roots[$key])
}
# Busy time includes kernel and user time, with kernel idle time removed.
if (!('Atrium.SystemClock' -as [type])) {
    Add-Type -Namespace Atrium -Name SystemClock -MemberDefinition @"
    [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle, out long kernel, out long user);
    [DllImport("kernel32.dll")] static extern ushort GetActiveProcessorGroupCount();
    public static double Busy() {
        long i, k, u;
        if(GetActiveProcessorGroupCount() != 1 || !GetSystemTimes(out i, out k, out u))
            throw new InvalidOperationException("Need whole-system counters in one CPU group.");
        return (k - i + u) / 10000000d;
    }
"@
}

function Read-AtriumGraphics {
    $values = @{}
    try {
        $memory = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUProcessMemory
        $engines = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine
        foreach ($row in $memory) {
            if ($row.Name -notmatch '^pid_(\d+)_' -or $null -eq $row.DedicatedUsage -or
                $null -eq $row.SharedUsage) { continue }
            $id = [uint32]$Matches[1]
            if (!$values.ContainsKey($id)) {
                $values[$id] = @{ dedicated = 0L; shared = 0L; engines = @{} }
            }
            $values[$id].dedicated += $row.DedicatedUsage
            $values[$id].shared += $row.SharedUsage
        }
        foreach ($row in $engines) {
            if ($row.Name -notmatch '^pid_(\d+)_(.+_eng_\d+)_engtype_' -or
                $null -eq $row.UtilizationPercentage) { continue }
            $id = [uint32]$Matches[1]
            if ($values.ContainsKey($id)) {
                $values[$id].engines[$Matches[2]] = $row.UtilizationPercentage
            }
        }
        return $values
    } catch {
        Write-Warning 'GPU counters unavailable.'
        return @{}
    }
}

function Read-AtriumSnapshot {
    $memory = @{}
    $graphics = if ($Gpu) { Read-AtriumGraphics } else { @{} }
    try {
        foreach ($row in Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess,WorkingSetPrivate) {
            $memory[$row.IDProcess] = $row.WorkingSetPrivate
        }
    } catch { Write-Warning 'Private working sets unavailable.' }
    $fields = 'ProcessId','ParentProcessId','Name','CreationDate','KernelModeTime','UserModeTime'
    $processes = Get-CimInstance Win32_Process -Property $fields
    $busy = [Atrium.SystemClock]::Busy()
    $time = $clock.Elapsed.TotalSeconds
    $skipped = 0
    $rows = foreach ($p in $processes) {
        if (!$p.ProcessId) { continue }
        if (!$p.CreationDate) { $skipped++; continue }
        $cpu = if ($null -ne $p.KernelModeTime -and $null -ne $p.UserModeTime) {
            ($p.KernelModeTime + $p.UserModeTime) / 10000000
        }
        @{
            pid = $p.ProcessId
            parent = $p.ParentProcessId
            started = ($p.CreationDate.ToUniversalTime().Ticks - [datetime]::UnixEpoch.Ticks) / 10
            webview = $p.Name -eq 'msedgewebview2.exe'
            cpu = $cpu
            privateBytes = $memory[$p.ProcessId]
            gpu = $graphics[$p.ProcessId]
        }
    }
    @{ elapsed = $time; busy = $busy; skipped = $skipped; processes = @($rows) }
}

$clock = [Diagnostics.Stopwatch]::StartNew()
& {
    @{ roots = $roles; intervals = $Intervals } | ConvertTo-Json -Compress -Depth 4
    for ($i = 0; $i -le $Intervals; $i++) {
        if ($i) { Start-Sleep -Seconds $Seconds }
        Read-AtriumSnapshot | ConvertTo-Json -Compress -Depth 8
    }
} | node "$PSScriptRoot/attribution.mjs"
if ($LASTEXITCODE) { throw 'No valid attribution report.' }
