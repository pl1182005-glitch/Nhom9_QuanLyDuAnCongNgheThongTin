param([Parameter(Mandatory = $true)][string]$SpecPath)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Off
. (Join-Path $PSScriptRoot 'Runtime.ps1')
$folder = Split-Path -Parent $SpecPath
$workerLog = Join-Path $folder 'worker.log'
$job = $null
$child = $null
$outFile = $null
$errFile = $null
$exitCode = 1
try {
    $spec = Read-StartupJson $SpecPath
    if ($spec.token -notmatch '^[0-9a-f]{32}$' -or (Split-Path -Leaf $folder) -ne $spec.token) {
        throw 'Invalid worker launch token.'
    }
    Import-ProcessHost
    $job = [Auto360ProcessHost]::OwnCurrentProcessAndChildren("Local\AUTO360-$($spec.token)")
    $self = [Diagnostics.Process]::GetCurrentProcess()
    Write-StartupJson (Join-Path $folder 'worker.json') @{
        pid = $PID; started = $self.StartTime.ToUniversalTime().Ticks; executable = $self.Path
    }
    $self.Dispose()

    $outFile = [IO.File]::Open((Join-Path $folder 'stdout.log'), 'CreateNew', 'Write', 'Read')
    $errFile = [IO.File]::Open((Join-Path $folder 'stderr.log'), 'CreateNew', 'Write', 'Read')
    $start = New-Object Diagnostics.ProcessStartInfo
    $start.FileName = $spec.executable
    $start.Arguments = $spec.arguments
    $start.WorkingDirectory = $spec.workingDirectory
    $start.UseShellExecute = $false
    $start.RedirectStandardInput = $true
    $start.RedirectStandardOutput = $true
    $start.RedirectStandardError = $true
    $child = [Diagnostics.Process]::Start($start)
    $child.StandardInput.Close()
    $stdout = $child.StandardOutput.BaseStream.CopyToAsync($outFile, 1024)
    $stderr = $child.StandardError.BaseStream.CopyToAsync($errFile, 1024)
    $stopFile = Join-Path $folder 'stop.request'
    while (-not $child.WaitForExit(250)) {
        if ([IO.File]::Exists($stopFile)) {
            $graceful = [Auto360ProcessHost]::TryGracefulStop($job)
            if (-not $graceful -or -not $child.WaitForExit(10000)) {
                [IO.File]::AppendAllText($workerLog, "Graceful shutdown unavailable or timed out; closing the owned job.$([Environment]::NewLine)")
                $exitCode = 0
                break
            }
        }
        $outFile.Flush()
        $errFile.Flush()
    }
    if ($child.HasExited) {
        $exitCode = $child.ExitCode
        $null = [Threading.Tasks.Task]::WaitAll([Threading.Tasks.Task[]]@($stdout, $stderr), 1500)
    }
} catch {
    [IO.File]::AppendAllText($workerLog, "$($_.Exception.Message)$([Environment]::NewLine)")
} finally {
    if ($outFile) { $outFile.Dispose() }
    if ($errFile) { $errFile.Dispose() }
    if ($child) { $child.Dispose() }
    Write-StartupJson (Join-Path $folder 'exit.json') @{ code = $exitCode; ended = (Get-Date).ToUniversalTime().ToString('o') }
    # The worker also belongs to the job. This closes only its own processes.
    if ($job) { $job.Dispose() }
}
exit $exitCode
