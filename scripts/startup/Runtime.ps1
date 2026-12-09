function Read-StartupJson([string]$Path) {
    try {
        return [IO.File]::ReadAllText($Path) | ConvertFrom-Json -ErrorAction Stop
    } catch {
        throw "Cannot read valid JSON from $Path."
    }
}

function Write-StartupJson([string]$Path, $Value) {
    $temp = "$Path.$PID.tmp"
    [IO.File]::WriteAllText($temp, ($Value | ConvertTo-Json -Depth 8))
    if ([IO.File]::Exists($Path)) {
        [IO.File]::Replace($temp, $Path, [System.Management.Automation.Language.NullString]::Value)
    }
    else { [IO.File]::Move($temp, $Path) }
}

function Get-Auto360Layout([string]$Root) {
    $backendNodeFolder = Join-Path $Root 'backend-node'
    $backend = Read-StartupJson (Join-Path $backendNodeFolder 'src\common\services.json')

    $customerFolder = Join-Path $Root 'frontend\customer'
    $adminFolder = Join-Path $Root 'frontend\admin'
    $customerPackage = Read-StartupJson (Join-Path $customerFolder 'package.json')
    $adminPackage = Read-StartupJson (Join-Path $adminFolder 'package.json')
    $customerServer = [IO.File]::ReadAllText((Join-Path $customerFolder 'server.mjs'))
    $adminNextConfig = [IO.File]::ReadAllText((Join-Path $adminFolder 'next.config.ts'))
    $portValue = [regex]::Match($customerServer, "process\.env\.PORT\s*\|\|\s*'(\d+)'")
    $baseValue = [regex]::Match($adminNextConfig, "(?m)^\s*basePath:\s*['""](/admin)['""]\s*,")
    if (-not $customerPackage.scripts.dev -or -not $customerPackage.scripts.build -or
        -not $adminPackage.scripts.build -or -not $portValue.Success -or -not $baseValue.Success) {
        throw 'Expected Customer Next.js dev/build scripts with port in server.mjs, and Admin Next.js build script with basePath /admin.'
    }
    $webPort = [int]$portValue.Groups[1].Value
    $webUrl = "http://localhost:$webPort"
    $adminBasePath = $baseValue.Groups[1].Value.TrimEnd('/') + '/'
    $admin = [pscustomobject]@{
        Id = 'admin'; Name = 'admin portal'; Folder = $adminFolder; Url = $webUrl + $adminBasePath
    }
    $apps = @(
        foreach ($service in $backend.PSObject.Properties) {
            $id = $service.Name
            $item = $service.Value
            $url = "http://localhost:$($item.defaultPort)"
            [pscustomobject]@{
                Id = $id; Name = $item.serviceName; Kind = 'Backend'; Folder = $backendNodeFolder
                Entry = "dist/services/$id/main.js"
                Port = $item.defaultPort; Url = $url; Probe = "$url/health/ready"
                DbKey = $item.dbKey; Database = $item.dbName; Dependencies = $item.dependencies
                UserSecretsId = $item.userSecretsId; SchemaBaseline = $item.schemaBaseline
            }
        }

        [pscustomobject]@{
            Id = 'customer'; Name = 'customer portal'; Kind = 'Frontend'; Folder = $customerFolder; Port = $webPort
            Url = "$webUrl/"; Probe = "$webUrl/"; AdminUrl = $admin.Url; Dependencies = @('gateway')
        }
    )
    if (@($apps.Port | Sort-Object -Unique).Count -ne $apps.Count) { throw 'The configured application ports overlap.' }
    $plannedNames = @('Appointment', 'CMS', 'Notification', 'AI Advisor')
    $planned = @(foreach ($name in $plannedNames) {
        $id = $name.ToLowerInvariant().Replace(' ', '-')
        if ($id -in $apps.Id) { continue }
        if (Test-Path -LiteralPath (Join-Path $backendNodeFolder "src\services\$id\main.ts") -PathType Leaf) {
            throw "NestJS service $id exists. Register its port, database and dependencies in backend-node/src/common/services.json."
        }
        $name
    })
    return [pscustomobject]@{
        Root = $Root; BackendNodeFolder = $backendNodeFolder
        Apps = $apps; Admin = $admin; Planned = $planned
    }
}

function Write-StartupEvent([string]$State, [string]$Message) {
    $colors = @{
        OK = 'Green'; READY = 'Green'; STARTING = 'Cyan'; WARNING = 'Yellow'; ERROR = 'Red'
        SKIPPED = 'DarkGray'; 'NOT IMPLEMENTED' = 'DarkGray'
    }
    $now = Get-Date
    Write-Host ("{0:HH:mm:ss} [{1}] {2}" -f $now, $State, $Message) -ForegroundColor $colors[$State]
    if ($script:StartupEventLog) {
        try {
            $record = "{0:o} [{1}] {2}{3}" -f $now, $State, $Message, [Environment]::NewLine
            [IO.File]::AppendAllText($script:StartupEventLog, $record)
        } catch {
            Write-Warning "Could not write startup events to $script:StartupEventLog."
            $script:StartupEventLog = $null
        }
    }
}

function Get-StartupLock([string]$Runtime) {
    $null = [IO.Directory]::CreateDirectory($Runtime)
    try {
        return [IO.File]::Open((Join-Path $Runtime 'manager.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [IO.IOException] {
        throw 'Another AUTO360 start, stop, or restart owns the workspace lock. Wait for it to finish.'
    }
}

function Import-ProcessHost {
    if (-not ('Auto360ProcessHost' -as [type])) {
        Add-Type -Path (Join-Path $PSScriptRoot 'ProcessHost.cs')
    }
}

function Get-OwnedProcess($Record) {
    if (-not $Record -or -not $Record.pid -or -not $Record.started -or -not $Record.executable) { return }
    try {
        $process = [Diagnostics.Process]::GetProcessById([int]$Record.pid)
        if (-not $process.HasExited -and $process.StartTime.ToUniversalTime().Ticks -eq [long]$Record.started -and
            $process.Path -eq $Record.executable) {
            return $process
        }
        $process.Dispose()
    } catch {
        # An expired/reused PID or a process we cannot inspect is never treated as ours.
    }
}

function Get-CurrentRun([string]$Runtime, [string]$Id) {
    $pointer = Join-Path $Runtime "$Id\current.json"
    if (-not (Test-Path -LiteralPath $pointer -PathType Leaf)) { return }
    $token = (Read-StartupJson $pointer).token
    if ($token -notmatch '^[0-9a-f]{32}$') { throw "Invalid runtime record for $Id." }
    $folder = Join-Path $Runtime "$Id\$token"
    $recordPath = Join-Path $folder 'worker.json'
    $record = if (Test-Path -LiteralPath $recordPath -PathType Leaf) { Read-StartupJson $recordPath }
    return [pscustomobject]@{
        Folder = $folder; Record = $record; Job = "Local\AUTO360-$token"
        Out = Join-Path $folder 'stdout.log'; Err = Join-Path $folder 'stderr.log'
        WorkerLog = Join-Path $folder 'worker.log'
    }
}

function Get-RunWorker($Run) {
    if (-not $Run) { return }
    $process = Get-OwnedProcess $Run.Record
    if ($process) {
        Import-ProcessHost
        if ([Auto360ProcessHost]::Contains($Run.Job, $process.Id)) { return $process }
        $process.Dispose()
    }
}

function Get-PortOwners([int]$Port) {
    # A listening TCP socket has an all-zero remote endpoint. This also works on localized Windows.
    $pattern = '^\s*TCP\s+\S+:{0}\s+(?:0\.0\.0\.0|\[::\]):0\s+\S+\s+(\d+)\s*$' -f $Port
    foreach ($line in (& "$env:SystemRoot\System32\netstat.exe" -ano)) {
        if ($line -match $pattern) { [int]$Matches[1] }
    }
}

function Test-ListeningPort([int]$Port) {
    return $Port -in [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port
}

function Test-HttpReady([string]$Url, [string]$BodyMarker) {
    try {
        $request = [Net.HttpWebRequest]::Create($Url)
        $request.Proxy = $null
        $request.AllowAutoRedirect = $false
        $request.Timeout = 1800
        $request.ReadWriteTimeout = 1800
        $response = $request.GetResponse()
        try {
            if ([int]$response.StatusCode -ne 200) { return $false }
            if (-not $BodyMarker) { return $true }
            $reader = New-Object IO.StreamReader($response.GetResponseStream())
            try { return $reader.ReadToEnd().Contains($BodyMarker) } finally { $reader.Dispose() }
        } finally { $response.Dispose() }
    } catch [Net.WebException] {
        if ($_.Exception.Response) { $_.Exception.Response.Dispose() }
        return $false
    }
}

function Get-AppState($App, $Run) {
    $worker = Get-RunWorker $Run
    try {
        $state = [ordered]@{ Status = 'Stopped'; Pid = $null; Ready = $false; Uptime = $null }
        if (-not $worker) {
            if (Test-ListeningPort $App.Port) { $state.Status = 'Port in use (unmanaged)' }
            elseif ($Run -and -not (Test-Path -LiteralPath (Join-Path $Run.Folder 'stop.request'))) { $state.Status = 'Exited' }
            return [pscustomobject]$state
        }
        $state.Pid = $worker.Id
        $state.Uptime = (Get-Date).ToUniversalTime() - $worker.StartTime.ToUniversalTime()
        $state.Status = 'Starting / unhealthy'
        foreach ($owner in @(Get-PortOwners $App.Port | Sort-Object -Unique)) {
            if ([Auto360ProcessHost]::Contains($Run.Job, $owner)) {
                $state.Pid = $owner
            } else {
                $state.Status = 'Port in use (unmanaged)'
                return [pscustomobject]$state
            }
        }
        if ($state.Pid -ne $worker.Id -and (Test-HttpReady $App.Probe)) {
            if ($App.AdminUrl) {
                foreach ($url in @($App.AdminUrl, ($App.AdminUrl + 'login'))) {
                    if (-not (Test-HttpReady $url '/admin/_next/')) {
                        $state.Status = "Admin build unavailable at $url"
                        return [pscustomobject]$state
                    }
                }
            }
            if ($App.Id -eq 'gateway') {
                foreach ($path in @('/api/v1/brands', '/api/v1/options/groups', '/api/v1/showrooms')) {
                    if (-not (Test-HttpReady ($App.Url + $path))) {
                        $state.Status = "Gateway proxy unavailable at $path"
                        return [pscustomobject]$state
                    }
                }
            }
            $state.Status = 'Ready'
            $state.Ready = $true
        }
        return [pscustomobject]$state
    } finally {
        if ($worker) { $worker.Dispose() }
    }
}

function Save-AppReadiness($App, $Run, $State) {
    if ($Run) {
        Write-StartupJson (Join-Path $Run.Folder 'readiness.json') @{
            service = $App.Id; pid = $State.Pid; port = $App.Port; url = $App.Url
            ready = $State.Ready; status = $State.Status; checkedAt = (Get-Date).ToUniversalTime().ToString('o')
        }
    }
}

function Start-AppWorker($App, [string]$Runtime, [string]$Executable, [string]$Arguments, [hashtable]$Environment) {
    $token = [guid]::NewGuid().ToString('N')
    $folder = Join-Path $Runtime "$($App.Id)\$token"
    $null = [IO.Directory]::CreateDirectory($folder)
    $spec = Join-Path $folder 'launch.json'
    Write-StartupJson $spec @{ executable = $Executable; arguments = $Arguments; workingDirectory = $App.Folder; token = $token }
    Write-StartupJson (Join-Path $Runtime "$($App.Id)\current.json") @{ token = $token }

    $previous = @{}
    foreach ($name in $Environment.Keys) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
    try {
        foreach ($name in $Environment.Keys) { [Environment]::SetEnvironmentVariable($name, $Environment[$name], 'Process') }
        $worker = Join-Path $PSScriptRoot 'Worker.ps1'
        $process = Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList @(
            '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ('"{0}"' -f $worker), ('"{0}"' -f $spec)
        ) -WorkingDirectory $App.Folder -WindowStyle Hidden -PassThru
        $timer = [Diagnostics.Stopwatch]::StartNew()
        $recordPath = Join-Path $folder 'worker.json'
        while (-not (Test-Path -LiteralPath $recordPath -PathType Leaf)) {
            if ($process.HasExited -or $timer.Elapsed.TotalSeconds -ge 20) {
                if (-not $process.HasExited) { $process.Kill() }
                throw "Worker for $($App.Id) failed to register. See $folder\worker.log."
            }
            Start-Sleep -Milliseconds 100
        }
    } finally {
        foreach ($name in $previous.Keys) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
        if ($process) { $process.Dispose() }
    }
}

function Stop-AppWorker($App, $Run) {
    $worker = Get-RunWorker $Run
    if (-not $worker) { return }
    try {
        [IO.File]::WriteAllText((Join-Path $Run.Folder 'stop.request'), (Get-Date).ToString('o'))
        if (-not $worker.WaitForExit(14000)) {
            # This handle refers to the validated worker. Closing the job kills its remaining children.
            $worker.Kill()
            if (-not $worker.WaitForExit(5000)) { throw "Could not stop the owned worker for $($App.Id)." }
            Write-StartupEvent WARNING "$($App.Id) required forced shutdown."
        } elseif ((Test-Path -LiteralPath $Run.WorkerLog -PathType Leaf) -and
                  (Select-String -LiteralPath $Run.WorkerLog -Pattern 'closing the owned job' -Quiet)) {
            Write-StartupEvent WARNING "$($App.Id) was stopped by closing its owned job after the graceful attempt."
        }
        Write-StartupEvent OK "Stopped $($App.Id)."
    } finally { $worker.Dispose() }
}
