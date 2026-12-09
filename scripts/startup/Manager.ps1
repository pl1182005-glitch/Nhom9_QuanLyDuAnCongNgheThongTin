[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidateSet('Run', 'Stop', 'Restart', 'Status', 'Logs')][string]$Action,
    [switch]$BackendOnly,
    [switch]$FrontendOnly,
    [switch]$NoBrowser,
    [switch]$Build,
    [switch]$Dev,
    [switch]$Doctor,
    [switch]$Help,
    [ValidateRange(2, 600)][int]$TimeoutSeconds = 90,
    [string]$Service,
    [switch]$Errors,
    [switch]$Follow,
    [ValidateRange(1, 10000)][int]$Tail = 50
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Off
. (Join-Path $PSScriptRoot 'Runtime.ps1')
. (Join-Path $PSScriptRoot 'Preflight.ps1')
. (Join-Path $PSScriptRoot 'Infrastructure.ps1')

function Show-StartupHelp {
    Write-Host @'
AUTO360 startup manager (Windows PowerShell 5.1)

./run [-BackendOnly | -FrontendOnly] [-NoBrowser]
      [-Build] [-Dev] [-Doctor] [-TimeoutSeconds 90] [-Help]
./stop
./restart [-BackendOnly | -FrontendOnly] [-NoBrowser]
          [-Build] [-Dev] [-TimeoutSeconds 90]
./status
./logs [identity|catalog|configurator|inventory|payment|sales|appointment|cms|notification|gateway|customer|admin|rabbitmq|jaeger]
       [-Tail 50] [-Errors] [-Follow]

Stack: Next.js (Customer + Admin on single port 5173) + NestJS backend (5000, 5011-5019).
Default mode serves optimized production builds for Customer and Admin on port 5173 and
reuses Customer/Admin/Backend builds whenever sources, configs, and dependencies match.
-Build rebuilds selected targets even when inputs have not changed.
-Dev runs Customer in Next.js development mode with hot reload (Admin stays static at /admin/).
Default browser launch opens ONLY Customer (http://localhost:5173/); Admin is verified at /admin/.
-Doctor checks the environment without starting, installing, building or migrating.
Use .\run.cmd or .\run.ps1 when ./run cannot be resolved.
'@
}

function Assert-AppPorts([object[]]$Apps, [string]$Runtime) {
    foreach ($app in $Apps) {
        $run = Get-CurrentRun $Runtime $app.Id
        $state = Get-AppState $app $run
        if ($state.Status -eq 'Port in use (unmanaged)') {
            $owners = @(Get-PortOwners $app.Port | Sort-Object -Unique)
            $detail = if ($owners.Count) { " (PID $($owners -join ', '))" } else { '' }
            throw "Port $($app.Port) required by $($app.Id) is in use$detail. Stop that listener in its own terminal, then retry."
        }
        Write-StartupEvent OK "$($app.Id) port $($app.Port) is available or owned by this workspace."
    }
}

function Invoke-LoggedCommand([string]$Tool, [string[]]$Arguments, [string]$Folder, [string]$Log, [string]$Label) {
    Write-StartupEvent STARTING "$Label (log: $Log)"
    $ErrorActionPreference = 'Continue'
    Push-Location -LiteralPath $Folder
    try {
        & $Tool @Arguments 2>&1 | ForEach-Object {
            $line = if ($_ -is [System.Management.Automation.ErrorRecord]) {
                $_.Exception.Message
            } else {
                [string]$_
            }
            Write-Host $line
            $line
        } | Out-File -Encoding utf8 -LiteralPath $Log
        $code = $LASTEXITCODE
        if ($code -ne 0) { throw "$Label failed (exit $code). See $Log." }
    } finally { Pop-Location }
    Write-StartupEvent OK "$Label finished."
}

function Wait-App($App, [string]$Runtime, [int]$Timeout) {
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $current = Get-CurrentRun $Runtime $App.Id
    do {
        $state = Get-AppState $App $current
        if ($state.Ready) {
            Save-AppReadiness $App $current $state
            Write-StartupEvent READY "$($App.Id) PID $($state.Pid) $($App.Url)"
            return
        }
        if ($state.Status -in @('Exited', 'Stopped', 'Port in use (unmanaged)')) {
            Save-AppReadiness $App $current $state
            $exitFile = if ($current) { Join-Path $current.Folder 'exit.json' }
            $code = if ($exitFile -and (Test-Path -LiteralPath $exitFile)) { (Read-StartupJson $exitFile).code }
            $detail = if ($null -ne $code) { " (exit $code)" } else { '' }
            throw "$($App.Id) failed before readiness: $($state.Status)$detail. Logs: $($current.Folder)"
        }
        Start-Sleep -Milliseconds 500
    } while ($timer.Elapsed.TotalSeconds -lt $Timeout)
    Save-AppReadiness $App $current $state
    throw "$($App.Id) readiness timed out after $Timeout seconds at $($App.Probe). Logs: $($current.Folder)"
}

function Invoke-BuildFingerprint([string]$NodeExe, [string]$Action, [string]$Target, [string]$Root, [string]$CacheFile) {
    $scriptPath = Join-Path $PSScriptRoot 'BuildFingerprint.cjs'
    $ErrorActionPreference = 'Continue'
    $rawLines = @(& $NodeExe $scriptPath $Action $Target $Root $CacheFile 2>&1)
    $code = $LASTEXITCODE
    $text = ($rawLines | ForEach-Object { [string]$_ }) -join "`n"
    if ($code -ne 0) {
        throw "Build fingerprint $Action for $Target failed (exit $code): $text"
    }
    try {
        return ($text | ConvertFrom-Json -ErrorAction Stop)
    } catch {
        throw "Invalid JSON from BuildFingerprint for $Target ($Action): $text"
    }
}

function Start-SelectedApps($Layout, [object[]]$Apps, $Plan, $Infra, [string]$Runtime) {
    $newApps = New-Object 'Collections.Generic.List[object]'
    $newContainers = New-Object 'Collections.Generic.List[object]'
    $missingSet = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $runningCustomerMode = $null

    foreach ($app in $Apps) {
        $run = Get-CurrentRun $Runtime $app.Id
        $active = Get-RunWorker $run
        if (-not $active) {
            $null = $missingSet.Add($app.Id)
            continue
        }
        $active.Dispose()
        $launch = Read-StartupJson (Join-Path $run.Folder 'launch.json')
        if ($app.Kind -eq 'Backend') {
            if ($launch.workingDirectory -ne $app.Folder -or [IO.Path]::GetFileName($launch.executable) -ne 'node.exe') {
                throw "The owned $($app.Id) process is from an older stack. Use ./restart to replace it with NestJS."
            }
        } else {
            $runningCustomerMode = if ($launch.arguments -match '(^|\s)--prod(\s|$)') { 'production' } else { 'development' }
        }
    }

    $cacheDir = Join-Path $Runtime 'build-cache'
    $buildFolder = Join-Path $Runtime ('preparation\' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + "-$PID")
    try {
        if ('Backend' -in $Apps.Kind) {
            $backendForceReason = $null
            if (-not $Plan.DependencyState['backend-node']) {
                for ($i = $Apps.Count - 1; $i -ge 0; $i--) {
                    $bApp = $Apps[$i]
                    if ($bApp.Kind -eq 'Backend' -and -not $missingSet.Contains($bApp.Id)) {
                        Stop-AppWorker $bApp (Get-CurrentRun $Runtime $bApp.Id)
                        $null = $missingSet.Add($bApp.Id)
                    }
                }
                $null = [IO.Directory]::CreateDirectory($buildFolder)
                Invoke-LoggedCommand $Plan.Npm @('ci', '--no-audit', '--no-fund') $Layout.BackendNodeFolder (Join-Path $buildFolder 'backend-node-npm-ci.log') 'backend-node npm ci'
                $backendForceReason = 'dependencies updated'
            }

            $backendCache = Join-Path $cacheDir 'backend-node.json'
            $backendFp = Invoke-BuildFingerprint $Plan.Node 'check' 'backend-node' $Layout.BackendNodeFolder $backendCache
            $backendRebuildReason = if ($Build) { '-Build requested' }
                elseif ($backendForceReason) { $backendForceReason }
                elseif ($backendFp.action -eq 'rebuild') { $backendFp.reason }
                else { $null }

            if ($backendRebuildReason) {
                for ($i = $Apps.Count - 1; $i -ge 0; $i--) {
                    $bApp = $Apps[$i]
                    if ($bApp.Kind -eq 'Backend' -and -not $missingSet.Contains($bApp.Id)) {
                        Stop-AppWorker $bApp (Get-CurrentRun $Runtime $bApp.Id)
                        $null = $missingSet.Add($bApp.Id)
                    }
                }
                $null = [IO.Directory]::CreateDirectory($buildFolder)
                Write-StartupEvent STARTING "Rebuilding backend-node ($backendRebuildReason)."
                Invoke-LoggedCommand $Plan.Npm @('run', 'build') $Layout.BackendNodeFolder (Join-Path $buildFolder 'backend-build.log') 'Backend (NestJS) build'
                $null = Invoke-BuildFingerprint $Plan.Node 'save' 'backend-node' $Layout.BackendNodeFolder $backendCache
            } else {
                Write-StartupEvent OK ("Reusing backend-node build ({0}; {1} files checked in {2} ms)." -f $backendFp.reason, $backendFp.fileCount, $backendFp.durationMs)
            }
        }

        $portals = @($Apps | Where-Object Kind -eq 'Frontend')
        if ($portals.Count) {
            if ($Dev) {
                Write-StartupEvent OK 'Web mode: development (Customer Next.js hot reload via -Dev; Admin static export on /admin/).'
            } else {
                Write-StartupEvent OK 'Web mode: production (Customer & Admin optimized builds on port 5173). Use ./run -Dev for hot reload.'
            }

            # Retire the dedicated Admin worker owned by launchers from before the shared host.
            Stop-AppWorker $Layout.Admin (Get-CurrentRun $Runtime 'admin')
            $portals += $Layout.Admin

            # Admin is always served as static export at /admin/.
            $adminApp = $Layout.Admin
            $adminForceReason = $null
            if (-not $Plan.DependencyState[$adminApp.Id]) {
                $null = [IO.Directory]::CreateDirectory($buildFolder)
                Invoke-LoggedCommand $Plan.Npm @('ci', '--no-audit', '--no-fund') $adminApp.Folder (Join-Path $buildFolder "$($adminApp.Id)-npm-ci.log") "$($adminApp.Id) npm ci"
                $adminForceReason = 'dependencies updated'
            }
            $adminCache = Join-Path $cacheDir 'admin.json'
            $adminFp = Invoke-BuildFingerprint $Plan.Node 'check' 'admin' $adminApp.Folder $adminCache
            $adminRebuildReason = if ($Build) { '-Build requested' }
                elseif ($adminForceReason) { $adminForceReason }
                elseif ($adminFp.action -eq 'rebuild') { $adminFp.reason }
                else { $null }

            if ($adminRebuildReason) {
                $null = [IO.Directory]::CreateDirectory($buildFolder)
                Write-StartupEvent STARTING "Rebuilding admin static build ($adminRebuildReason)."
                Invoke-LoggedCommand $Plan.Npm @('run', 'build') $adminApp.Folder (Join-Path $buildFolder "$($adminApp.Id)-build.log") "$($adminApp.Id) build"
                $null = Invoke-BuildFingerprint $Plan.Node 'save' 'admin' $adminApp.Folder $adminCache
            } else {
                Write-StartupEvent OK ("Reusing admin static build ({0}; {1} files checked in {2} ms)." -f $adminFp.reason, $adminFp.fileCount, $adminFp.durationMs)
            }

            # Customer serves optimized production build by default, or Next.js hot reload under -Dev.
            $custApp = $Apps | Where-Object Id -eq 'customer' | Select-Object -First 1
            $customerForceReason = $null
            if (-not $Plan.DependencyState[$custApp.Id]) {
                if (-not $missingSet.Contains($custApp.Id)) {
                    Stop-AppWorker $custApp (Get-CurrentRun $Runtime $custApp.Id)
                    $null = $missingSet.Add($custApp.Id)
                    $runningCustomerMode = $null
                }
                $null = [IO.Directory]::CreateDirectory($buildFolder)
                Invoke-LoggedCommand $Plan.Npm @('ci', '--no-audit', '--no-fund') $custApp.Folder (Join-Path $buildFolder "$($custApp.Id)-npm-ci.log") "$($custApp.Id) npm ci"
                $customerForceReason = 'dependencies updated'
            }

            if ($Dev) {
                Write-StartupEvent SKIPPED 'Customer production build skipped in -Dev hot-reload mode.'
                if (-not $missingSet.Contains($custApp.Id) -and $runningCustomerMode -ne 'development') {
                    Write-StartupEvent OK "Switching customer process from $runningCustomerMode to development mode."
                    Stop-AppWorker $custApp (Get-CurrentRun $Runtime $custApp.Id)
                    $null = $missingSet.Add($custApp.Id)
                }
            } else {
                $custCache = Join-Path $cacheDir 'customer.json'
                $custFp = Invoke-BuildFingerprint $Plan.Node 'check' 'customer' $custApp.Folder $custCache
                $custRebuildReason = if ($Build) { '-Build requested' }
                    elseif ($customerForceReason) { $customerForceReason }
                    elseif ($custFp.action -eq 'rebuild') { $custFp.reason }
                    else { $null }

                if ($custRebuildReason) {
                    if (-not $missingSet.Contains($custApp.Id)) {
                        Stop-AppWorker $custApp (Get-CurrentRun $Runtime $custApp.Id)
                        $null = $missingSet.Add($custApp.Id)
                        $runningCustomerMode = $null
                    }
                    $null = [IO.Directory]::CreateDirectory($buildFolder)
                    Write-StartupEvent STARTING "Rebuilding customer production build ($custRebuildReason)."
                    Invoke-LoggedCommand $Plan.Npm @('run', 'build') $custApp.Folder (Join-Path $buildFolder "$($custApp.Id)-build.log") "$($custApp.Id) build"
                    $null = Invoke-BuildFingerprint $Plan.Node 'save' 'customer' $custApp.Folder $custCache
                } else {
                    Write-StartupEvent OK ("Reusing customer production build ({0}; {1} files checked in {2} ms)." -f $custFp.reason, $custFp.fileCount, $custFp.durationMs)
                    if (-not $missingSet.Contains($custApp.Id) -and $runningCustomerMode -ne 'production') {
                        Write-StartupEvent OK "Switching customer process from $runningCustomerMode to production mode."
                        Stop-AppWorker $custApp (Get-CurrentRun $Runtime $custApp.Id)
                        $null = $missingSet.Add($custApp.Id)
                    }
                }
            }
        }

        Start-Infra $Infra $Runtime $newContainers
        if ($FrontendOnly) {
            if (Test-HttpReady $Plan.Gateway.Probe) { Write-StartupEvent READY "Gateway $($Plan.Gateway.Url) is reachable." }
            else { Write-StartupEvent WARNING "Gateway $($Plan.Gateway.Url) is unavailable. Frontend routes can load, API calls may fail." }
        }

        $ready = @{}
        $remaining = @($Apps)
        while ($remaining.Count -gt 0) {
            $wave = New-Object 'Collections.Generic.List[object]'
            $nextRemaining = New-Object 'Collections.Generic.List[object]'
            foreach ($app in $remaining) {
                $unmet = @($app.Dependencies | Where-Object { $_ -in $Apps.Id -and -not $ready[$_] })
                if ($unmet.Count -eq 0) { $wave.Add($app) }
                else { $nextRemaining.Add($app) }
            }
            if ($wave.Count -eq 0) {
                throw ("Dependency cycle detected among pending apps: {0}" -f (($remaining.Id) -join ', '))
            }

            foreach ($app in $wave) {
                if ($missingSet.Contains($app.Id)) {
                    Write-StartupEvent STARTING "$($app.Id) at $($app.Url)"
                    if ($app.Kind -eq 'Backend') {
                        $entry = Join-Path $app.Folder $app.Entry
                        if (-not (Test-Path -LiteralPath $entry -PathType Leaf)) { throw "NestJS build output $entry is missing." }
                        $envChanges = @{ NODE_ENV = 'development'; PORT = [string]$app.Port }
                        if ($app.DbKey) {
                            $envChanges["$($app.Id.ToUpperInvariant())_DB_CONNECTION"] = $Plan.Config[$app.Id]["ConnectionStrings:$($app.DbKey)"]
                        }
                        Start-AppWorker $app $Runtime $Plan.Node ('"{0}"' -f $entry) $envChanges
                    } else {
                        if ($Dev) {
                            $modeArg = ''
                            $nodeEnv = 'development'
                        } else {
                            if (-not (Test-Path -LiteralPath (Join-Path $app.Folder '.next\BUILD_ID') -PathType Leaf)) {
                                throw "Customer production build output .next\BUILD_ID is missing. Run ./run -Build or rebuild frontend/customer."
                            }
                            $modeArg = '--prod'
                            $nodeEnv = 'production'
                        }
                        $arguments = ('"server.mjs" {0} --host localhost --port {1}' -f $modeArg, $app.Port).Trim()
                        Start-AppWorker $app $Runtime $Plan.Node $arguments @{
                            NODE_ENV = $nodeEnv
                            GATEWAY_TARGET = $Plan.Gateway.Url
                        }
                    }
                    $newApps.Add($app)
                } else {
                    Write-StartupEvent OK "Reusing the owned $($app.Id) process."
                }
            }

            foreach ($app in $wave) {
                Wait-App $app $Runtime $TimeoutSeconds
                $ready[$app.Id] = $true
            }
            $remaining = $nextRemaining.ToArray()
        }
    } catch {
        $errorRecord = $_
        for ($i = $newApps.Count - 1; $i -ge 0; $i--) {
            $app = $newApps[$i]
            try { Stop-AppWorker $app (Get-CurrentRun $Runtime $app.Id) }
            catch { Write-StartupEvent WARNING "Cleanup for $($app.Id) failed: $($_.Exception.Message)" }
        }
        if ($newContainers.Count) {
            try { Stop-Infra $Infra $newContainers.ToArray() }
            catch { Write-StartupEvent WARNING "Infrastructure cleanup failed: $($_.Exception.Message)" }
        }
        throw $errorRecord
    }

    foreach ($app in $portals) {
        Write-StartupEvent OK "$($app.Name) $($app.Url)"
    }
    if (-not $NoBrowser) {
        # Open ONLY the Customer portal tab by default; Admin remains built and ready at /admin/ without auto-opening.
        $customerPortal = $portals | Where-Object Id -eq 'customer' | Select-Object -First 1
        if ($customerPortal) {
            try { Start-Process $customerPortal.Url }
            catch { Write-StartupEvent WARNING "Could not open the browser. Visit $($customerPortal.Url)." }
        }
    }
}

function Stop-SelectedApps($Layout, [object[]]$Apps, $Infra, [string]$Runtime) {
    $failures = @()
    if ('Frontend' -in $Apps.Kind) {
        try { Stop-AppWorker $Layout.Admin (Get-CurrentRun $Runtime 'admin') }
        catch { $failures += $_.Exception.Message }
    }
    for ($i = $Apps.Count - 1; $i -ge 0; $i--) {
        $app = $Apps[$i]
        try { Stop-AppWorker $app (Get-CurrentRun $Runtime $app.Id) }
        catch { $failures += $_.Exception.Message }
    }
    if ('Backend' -in $Apps.Kind) {
        try { Stop-Infra $Infra @(Get-InfraRecords $Runtime) }
        catch { $failures += $_.Exception.Message }
    }
    if ($failures.Count) { throw ($failures -join [Environment]::NewLine) }
    Write-StartupEvent OK 'Owned AUTO360 workloads are stopped.'
}

function Show-StartupStatus($Layout, $Infra, [string]$Runtime) {
    $rows = @(
        foreach ($app in $Layout.Apps) {
            $status = Get-AppState $app (Get-CurrentRun $Runtime $app.Id)
            [pscustomobject]@{
                Service = $app.Id; PID = $status.Pid; Port = $app.Port; Health = $status.Status
                Ready = $status.Ready; URL = $app.Url; Uptime = if ($status.Uptime) { $status.Uptime.ToString('d\.hh\:mm\:ss') }
            }
            if ($app.AdminUrl) {
                [pscustomobject]@{
                    Service = 'admin'; PID = $status.Pid; Port = $app.Port; Health = $status.Status
                    Ready = $status.Ready; URL = $app.AdminUrl; Uptime = if ($status.Uptime) { $status.Uptime.ToString('d\.hh\:mm\:ss') }
                }
            }
        }
        foreach ($service in @('rabbitmq', 'jaeger')) {
            $container = Get-Container $Infra $service
            $running = $container -and $container.Running
            $port = if ($service -eq 'rabbitmq') { 5672 } else { 16686 }
            $url = if ($service -eq 'rabbitmq') { 'http://localhost:15672' } else { 'http://localhost:16686' }
            $ready = $running -and (Test-ListeningPort $port) -and
                (($service -eq 'rabbitmq' -and $container.Health -eq 'healthy') -or
                 ($service -eq 'jaeger' -and (Test-HttpReady "$url/") -and (Test-ListeningPort 4317)))
            $health = if ($container) { "Compose $($container.Status) $($container.Health)".Trim() }
                      elseif (Test-ListeningPort $port) { 'Listening (unmanaged)' }
                      else { 'Not running / optional' }
            [pscustomobject]@{
                Service = $service; PID = $null; Port = $port; Health = $health; Ready = $ready
                URL = $url; Uptime = if ($running) { ((Get-Date).ToUniversalTime() - ([datetimeoffset]$container.StartedAt).UtcDateTime).ToString('d\.hh\:mm\:ss') }
            }
        }
        foreach ($name in $Layout.Planned) {
            [pscustomobject]@{ Service = $name; PID = $null; Port = $null; Health = 'Not Implemented'; Ready = $false; URL = ''; Uptime = $null }
        }
    )
    $rows | Format-Table Service, PID, Port, Health, Ready, URL, Uptime -AutoSize
}

function Show-LogLines([object[]]$Lines, [string]$Tag, [bool]$Filter, [ref]$InError) {
    foreach ($line in $Lines) {
        if ($line -match '^\s*\[(?:\d{2}:\d{2}:\d{2}\s+)?(ERR|FTL|INF|DBG|WRN|VRB)\]') {
            $InError.Value = $Matches[1] -in @('ERR', 'FTL')
        } elseif ($line -match '\b(error|exception|failure|failed|fatal|unhandled)\b') {
            $InError.Value = $true
        }
        if (-not $Filter -or $InError.Value) {
            Write-Output "[$Tag] $line"
        }
    }
}

function Show-ContainerLogs($Infra, [string]$Id, $Container, [switch]$Live) {
    $arguments = @('logs', '--timestamps', '--tail', [string]$Tail)
    if ($Live) { $arguments += '--follow' }
    $ErrorActionPreference = 'Continue'
    $inError = $false
    & $Infra.Docker @arguments $Container.Id 2>&1 |
        ForEach-Object { Show-LogLines @("$_") $Id $Errors ([ref]$inError) }
    if ($LASTEXITCODE -ne 0) { throw "Could not read $Id container logs." }
}

function Show-StartupLogs($Layout, $Infra, [string]$Runtime) {
    $id = $Service.ToLowerInvariant()
    if ($id -and $id -notin ($Layout.Apps.Id + @('admin', 'rabbitmq', 'jaeger'))) {
        throw "Unknown service '$Service'. Run ./status to list service IDs."
    }
    if ($id -in @('rabbitmq', 'jaeger')) {
        $container = Get-Container $Infra $id
        if (-not $container) { Write-StartupEvent SKIPPED "No local Compose log for $id."; return }
        Show-ContainerLogs $Infra $id $container -Live:$Follow
        return
    }

    $containerLogs = $false
    if (-not $id) {
        foreach ($infraId in @('rabbitmq', 'jaeger')) {
            $container = Get-Container $Infra $infraId
            if ($container) {
                Show-ContainerLogs $Infra $infraId $container
                $containerLogs = $true
            }
        }
    }
    $streams = @(
        if (-not $id) {
            $managerLog = Join-Path $Runtime 'manager.log'
            if (Test-Path -LiteralPath $managerLog -PathType Leaf) {
                @{ Tag = 'manager'; Path = $managerLog; Offset = 0L; InError = $false; Filter = [bool]$Errors }
            }
        }
        $processId = if ($id -eq 'admin') { 'customer' } else { $id }
        foreach ($app in $Layout.Apps) {
            if ($processId -and $app.Id -ne $processId) { continue }
            $current = Get-CurrentRun $Runtime $app.Id
            if (-not $current) { continue }
            foreach ($pair in @(@('stdout', $current.Out), @('stderr', $current.Err), @('worker', $current.WorkerLog))) {
                if ($pair[1]) {
                    @{ Tag = "$($app.Id)/$($pair[0])"; Path = $pair[1]; Offset = 0L; InError = $false
                       Filter = $Errors -and $pair[0] -eq 'stdout' }
                }
            }
        }
    )
    $preparations = Join-Path $Runtime 'preparation'
    $prepLogs = @()
    if (Test-Path -LiteralPath $preparations -PathType Container) {
        $latest = Get-ChildItem -LiteralPath $preparations -Directory | Sort-Object Name -Descending | Select-Object -First 1
        if ($latest) {
            $backendIds = @($Layout.Apps | Where-Object Kind -eq 'Backend').Id
            $prepLogs = @(Get-ChildItem -LiteralPath $latest.FullName -Filter '*.log' -File | Where-Object {
                -not $id -or $_.Name.StartsWith("$id-") -or ($id -in $backendIds -and $_.Name -eq 'backend-build.log')
            })
        }
    }
    foreach ($file in $prepLogs) {
        $inError = $false
        Show-LogLines @(Get-Content -LiteralPath $file.FullName -Tail $Tail -Encoding UTF8) $file.BaseName $Errors ([ref]$inError)
    }
    if (-not $streams.Count) {
        if (-not $containerLogs -and -not $prepLogs.Count) {
            Write-StartupEvent SKIPPED 'No startup logs are available for the selected services.'
        }
        return
    }
    foreach ($stream in $streams) {
        if (Test-Path -LiteralPath $stream.Path -PathType Leaf) {
            $stream.Offset = (Get-Item -LiteralPath $stream.Path).Length
            $inError = $false
            Show-LogLines @(Get-Content -LiteralPath $stream.Path -Tail $Tail -Encoding UTF8) $stream.Tag $stream.Filter ([ref]$inError)
            $stream.InError = $inError
        }
    }
    while ($Follow) {
        foreach ($stream in $streams) {
            if (-not (Test-Path -LiteralPath $stream.Path -PathType Leaf)) { continue }
            $file = [IO.File]::Open($stream.Path, 'Open', 'Read', 'ReadWrite')
            try {
                if ($file.Length -le $stream.Offset) { continue }
                $file.Position = $stream.Offset
                $reader = New-Object IO.StreamReader($file, [Text.Encoding]::UTF8)
                $inError = $stream.InError
                try {
                    while (-not $reader.EndOfStream) { Show-LogLines @($reader.ReadLine()) $stream.Tag $stream.Filter ([ref]$inError) }
                    $stream.Offset = $file.Position
                    $stream.InError = $inError
                } finally { $reader.Dispose() }
            } finally { $file.Dispose() }
        }
        Start-Sleep -Milliseconds 500
    }
}

$timer = [Diagnostics.Stopwatch]::StartNew()
$lock = $null
$script:StartupEventLog = $null
try {
    if ($Help) { Show-StartupHelp; exit 0 }
    if ($BackendOnly -and $FrontendOnly) { throw 'Choose either -BackendOnly or -FrontendOnly.' }
    $root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
    $runtime = Join-Path $root '.runtime'
    $layout = Get-Auto360Layout -Root $root
    $apps = @($layout.Apps | Where-Object { (-not $BackendOnly -or $_.Kind -eq 'Backend') -and (-not $FrontendOnly -or $_.Kind -eq 'Frontend') })
    if ($Action -in @('Run', 'Restart')) {
        $bannerMode = if ($Dev) { 'DEV ' } else { 'PROD' }
        Write-Host '+------------------------------+' -ForegroundColor Cyan
        Write-Host ("|      A U T O 3 6 0  / {0}   |" -f $bannerMode) -ForegroundColor Cyan
        Write-Host '+------------------------------+' -ForegroundColor Cyan
        foreach ($name in $layout.Planned) { Write-StartupEvent 'NOT IMPLEMENTED' $name }
    }

    if ($Action -in @('Run', 'Restart') -and $Doctor) {
        Assert-AppPorts $apps $runtime
        $plan = Get-StartupPlan $layout $apps -Dev:$Dev
        if ('Backend' -in $apps.Kind) {
            $infra = Get-InfraPlan $layout $plan
            Test-InfraPreflight $infra $plan -Doctor
        } elseif (-not (Test-HttpReady $plan.Gateway.Probe)) {
            Write-StartupEvent WARNING "Gateway $($plan.Gateway.Url) is unavailable."
        }
        Write-StartupEvent OK 'Doctor completed without changing project or system state.'
        exit 0
    }

    $infra = Get-InfraPlan $layout @{ Config = @{} }
    switch ($Action) {
        'Status' { Show-StartupStatus $layout $infra $runtime }
        'Logs' { Show-StartupLogs $layout $infra $runtime }
        'Stop' {
            $lock = Get-StartupLock $runtime
            $script:StartupEventLog = Join-Path $runtime 'manager.log'
            Stop-SelectedApps $layout $apps $infra $runtime
        }
        default {
            $lock = Get-StartupLock $runtime
            $script:StartupEventLog = Join-Path $runtime 'manager.log'
            Assert-AppPorts $apps $runtime
            $plan = Get-StartupPlan $layout $apps -Dev:$Dev
            if ('Backend' -in $apps.Kind) {
                $infra = Get-InfraPlan $layout $plan
                Test-InfraPreflight $infra $plan
            }
            if ($Action -eq 'Restart') {
                Stop-SelectedApps $layout $apps $infra $runtime
                Assert-AppPorts $apps $runtime
                if ('Backend' -in $apps.Kind) {
                    $infra = Get-InfraPlan $layout $plan
                    Test-InfraPreflight $infra $plan
                }
            }
            Start-SelectedApps $layout $apps $plan $infra $runtime
            Write-StartupEvent OK ('Startup completed in {0:N1} s.' -f $timer.Elapsed.TotalSeconds)
        }
    }
    exit 0
} catch {
    Write-StartupEvent ERROR $_.Exception.Message
    if ($Action -in @('Run', 'Restart')) { Write-StartupEvent ERROR ('Startup ended after {0:N1} s.' -f $timer.Elapsed.TotalSeconds) }
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}
