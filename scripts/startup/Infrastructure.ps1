function Test-TcpReady([string]$HostName, [int]$Port) {
    $client = New-Object Net.Sockets.TcpClient
    try {
        $connect = $client.ConnectAsync($HostName, $Port)
        return $connect.Wait(1200) -and $client.Connected
    } catch { return $false } finally { $client.Dispose() }
}

function Invoke-DockerQuiet([string]$Docker, [string[]]$Arguments) {
    $ErrorActionPreference = 'Continue'
    $lines = @(& $Docker @Arguments 2>$null)
    return [pscustomobject]@{ Code = $LASTEXITCODE; Lines = $lines }
}

function Get-DockerPath {
    $command = Get-Command docker.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($command) { return $command.Source }
    $candidate = Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
}

function Get-InfraPlan($Layout, $Plan) {
    $targets = @()
    $brokers = @()
    foreach ($id in $Plan.Config.Keys) {
        $config = $Plan.Config[$id]
        $enabled = $false
        $setting = $config['RabbitMq:Enabled']
        if ($null -ne $setting -and -not [bool]::TryParse([string]$setting, [ref]$enabled)) {
            throw "$id RabbitMq:Enabled must be true or false."
        }
        if ($enabled) {
            $hostname = if ($config['RabbitMq:HostName']) { [string]$config['RabbitMq:HostName'] } else { 'localhost' }
            $port = 5672
            if ($config['RabbitMq:Port'] -and (-not [int]::TryParse([string]$config['RabbitMq:Port'], [ref]$port) -or $port -lt 1 -or $port -gt 65535)) {
                throw "$id RabbitMq:Port is invalid."
            }
            if ([string]::IsNullOrWhiteSpace($config['RabbitMq:UserName']) -or
                [string]::IsNullOrWhiteSpace($config['RabbitMq:Password']) -or $config['RabbitMq:Password'] -match 'CHANGE_ME') {
                throw "$id enables RabbitMQ but needs RabbitMq:UserName and RabbitMq:Password in its local configuration."
            }
            $local = $hostname -in @('localhost', '127.0.0.1', '::1')
            $brokers += [pscustomobject]@{ Id = $id; HostName = $hostname; Port = $port; Local = $local }
            if ($local -and $port -eq 5672) {
                if (-not (Test-TcpReady $hostname $port)) { $targets += 'rabbitmq' }
            } elseif (-not (Test-TcpReady $hostname $port)) {
                throw "$id RabbitMQ endpoint is unreachable ($hostname on TCP $port). Start that broker or correct RabbitMq configuration."
            }
        }

        $otlp = if ($config['OpenTelemetry:OtlpEndpoint']) { $config['OpenTelemetry:OtlpEndpoint'] } else { $env:OTEL_EXPORTER_OTLP_ENDPOINT }
        if ($otlp) {
            $uri = $null
            if (-not [uri]::TryCreate([string]$otlp, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -notin @('http', 'https')) {
                throw "$id has an invalid OpenTelemetry OTLP endpoint."
            }
            if (-not (Test-TcpReady $uri.Host $uri.Port)) {
                if ($uri.IsLoopback -and $uri.Port -eq 4317 -and $uri.Scheme -eq 'http') { $targets += 'jaeger' }
                else { throw "$id OpenTelemetry collector is unreachable. Start it or remove the optional OTLP override." }
            }
        }
    }
    $targets = @($targets | Sort-Object -Unique)
    $docker = Get-DockerPath
    $compose = Join-Path $Layout.Root 'docker-compose.yml'
    $composeName = 'auto360-microservices'
    $contents = [IO.File]::ReadAllText($compose)
    if ($contents -notmatch '(?m)^name:\s*([a-z0-9_-]+)\s*$') { throw 'docker-compose.yml must declare its project name.' }
    $composeName = $Matches[1]
    foreach ($service in $targets) {
        if ($contents -notmatch ("(?m)^  {0}:\s*$" -f $service)) { throw "Compose service $service is missing." }
    }
    return [pscustomobject]@{ Docker = $docker; Compose = $compose; Project = $composeName; Root = $Layout.Root; Targets = $targets; Brokers = $brokers }
}

function Get-Container($Infra, [string]$Service, [string]$ContainerId) {
    if (-not $Infra.Docker) { return }
    if (-not $ContainerId) {
        $filter = @('ps', '-aq', '--filter', "label=com.docker.compose.project=$($Infra.Project)",
            '--filter', "label=com.docker.compose.service=$Service")
        $result = Invoke-DockerQuiet $Infra.Docker $filter
        if ($result.Code -ne 0) { return }
        $ids = @($result.Lines | Where-Object { $_ -match '^[0-9a-f]{12,64}$' })
        if ($ids.Count -gt 1) { throw "Multiple containers claim $($Infra.Project)/$Service." }
        if (-not $ids.Count) { return }
        $ContainerId = $ids[0]
    }
    if ($ContainerId -notmatch '^[0-9a-f]{12,64}$') { return }
    $result = Invoke-DockerQuiet $Infra.Docker @('inspect', '--type', 'container', $ContainerId)
    if ($result.Code -ne 0) { return }
    $container = (@(($result.Lines -join [Environment]::NewLine) | ConvertFrom-Json))[0]
    $labels = $container.Config.Labels
    $directory = $labels.'com.docker.compose.project.working_dir'
    $files = $labels.'com.docker.compose.project.config_files'
    if ($labels.'com.docker.compose.project' -ne $Infra.Project -or
        $labels.'com.docker.compose.service' -ne $Service -or
        -not $directory -or [IO.Path]::GetFullPath($directory) -ne [IO.Path]::GetFullPath($Infra.Root) -or
        -not $files -or $Infra.Compose -notin @($files.Split(',') | ForEach-Object { [IO.Path]::GetFullPath($_) })) {
        throw "Container $ContainerId is not owned by the AUTO360 Compose workspace."
    }
    return [pscustomobject]@{
        Id = $container.Id; Running = $container.State.Running; Health = $container.State.Health.Status
        StartedAt = $container.State.StartedAt; Status = $container.State.Status
    }
}

function Invoke-InfraCompose($Infra, [string[]]$Arguments) {
    # Compose interpolates the full file before selecting targets. Only infra services
    # are passed to this helper. Supply inert values for required, inactive services.
    $unused = @('IDENTITY_DB_CONNECTION', 'CATALOG_DB_CONNECTION', 'CONFIGURATOR_DB_CONNECTION',
        'JWT_SECRET_KEY', 'REDIS_PASSWORD')
    if ('rabbitmq' -notin $Infra.Targets) { $unused += 'RABBITMQ_PASS' }
    $added = @()
    try {
        foreach ($key in $unused) {
            if (-not [Environment]::GetEnvironmentVariable($key, 'Process')) {
                [Environment]::SetEnvironmentVariable($key, 'UNUSED_BY_AUTO360_INFRA', 'Process')
                $added += $key
            }
        }
        return Invoke-DockerQuiet $Infra.Docker (@('compose', '--project-directory', $Infra.Root, '-p', $Infra.Project,
            '-f', $Infra.Compose, '--profile', 'infra') + $Arguments)
    } finally {
        foreach ($key in $added) { [Environment]::SetEnvironmentVariable($key, $null, 'Process') }
    }
}

function Get-InfraRecords([string]$Runtime) {
    $file = Join-Path $Runtime 'containers.json'
    if (Test-Path -LiteralPath $file -PathType Leaf) {
        $json = Read-StartupJson $file
        foreach ($entry in @($json)) { if ($entry) { $entry } }
    }
}

function Test-InfraPreflight($Infra, $Plan, [switch]$Doctor) {
    if (-not $Infra.Brokers.Count) {
        Write-StartupEvent SKIPPED 'RabbitMQ is disabled by the effective Development configuration.'
    }
    Write-StartupEvent SKIPPED 'Redis and object storage are not consumed by the registered services.'
    if (-not $Infra.Targets.Count) {
        if ($Infra.Brokers.Count) { Write-StartupEvent OK 'Configured external/reused RabbitMQ endpoints are reachable over TCP.' }
        Write-StartupEvent SKIPPED 'Docker Compose is not needed for the current configuration.'
        return
    }
    if (-not $Infra.Docker) {
        throw "Docker and Compose are required for $($Infra.Targets -join ', '). Install Docker Desktop or supply the configured external dependency."
    }
    $compose = Invoke-DockerQuiet $Infra.Docker @('compose', 'version', '--short')
    if ($compose.Code -ne 0) { throw 'Docker Compose v2 is required for managed infrastructure.' }
    Write-StartupEvent OK "Docker Compose $($compose.Lines -join ' ')"

    $engine = Invoke-DockerQuiet $Infra.Docker @('info', '--format', '{{.ServerVersion}}')
    if ($engine.Code -ne 0 -and $Doctor) { throw 'Docker Engine is not running. Start Docker Desktop, then retry.' }
    if ($engine.Code -ne 0 -and -not (Test-Path -LiteralPath (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'))) {
        throw 'Docker Engine is not ready and Docker Desktop was not found at its standard path. Start the engine and retry.'
    }

    $envConfig = Invoke-InfraCompose $Infra @('config', '--environment')
    if ($envConfig.Code -ne 0) {
        throw 'Compose could not resolve the infra configuration. Check docker-compose.yml and RABBITMQ_PASS in the local environment or .env.'
    }
    if ('rabbitmq' -in $Infra.Targets) {
        $rabbitUser = 'auto360_mq'
        $rabbitPassword = $null
        foreach ($line in $envConfig.Lines) {
            if ($line -match '^RABBITMQ_USER=(.+)$') { $rabbitUser = $Matches[1] }
            if ($line -match '^RABBITMQ_PASS=(.+)$') { $rabbitPassword = $Matches[1] }
        }
        if (-not $rabbitPassword -or $rabbitPassword -match 'CHANGE_ME') {
            throw 'Set a real RABBITMQ_PASS in the environment or git-ignored .env before starting managed RabbitMQ.'
        }
        foreach ($broker in $Infra.Brokers | Where-Object { $_.Local -and $_.Port -eq 5672 }) {
            $config = $Plan.Config[$broker.Id]
            if ($config['RabbitMq:UserName'] -cne $rabbitUser -or $config['RabbitMq:Password'] -cne $rabbitPassword) {
                throw "$($broker.Id) RabbitMq credentials must match the Compose RabbitMQ credentials."
            }
        }
    }
}

function Start-Infra($Infra, [string]$Runtime, [Collections.Generic.List[object]]$Acquired) {
    if (-not $Infra.Targets.Count) { return }
    if ((Invoke-DockerQuiet $Infra.Docker @('info', '--format', '{{.ServerVersion}}')).Code -ne 0) {
        $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
        Write-StartupEvent STARTING 'Docker Desktop'
        Start-Process -FilePath $desktop -WindowStyle Hidden
        $timer = [Diagnostics.Stopwatch]::StartNew()
        while ((Invoke-DockerQuiet $Infra.Docker @('info', '--format', '{{.ServerVersion}}')).Code -ne 0) {
            if ($timer.Elapsed.TotalSeconds -ge 90) { throw 'Docker Engine readiness timed out after 90 seconds.' }
            Start-Sleep -Seconds 2
        }
    }
    $records = @(Get-InfraRecords $Runtime)
    foreach ($service in $Infra.Targets) {
        $before = Get-Container $Infra $service
        # A listening port cannot be assigned to a new Compose container.
        if (-not $before -or -not $before.Running) {
            $ports = if ($service -eq 'rabbitmq') { @(5672, 15672) } else { @(4317, 16686) }
            foreach ($port in $ports) {
                if (Test-ListeningPort $port) { throw "Port $port is already in use. Free it before starting Compose $service." }
            }
        }
        Write-StartupEvent STARTING "Compose $service"
        $result = Invoke-InfraCompose $Infra @('up', '-d', '--no-recreate', '--wait', '--wait-timeout', '120', $service)
        $after = Get-Container $Infra $service
        if ($after -and $after.Running -and (-not $before -or -not $before.Running)) {
            $entry = @{ service = $service; id = $after.Id; started = $after.StartedAt }
            $Acquired.Add($entry)
            $records = @($records | Where-Object service -ne $service) + @($entry)
            Write-StartupJson (Join-Path $Runtime 'containers.json') $records
        }
        if ($result.Code -ne 0 -or -not $after -or -not $after.Running) {
            throw "Compose $service failed readiness. Inspect the broker/collector logs and Docker Desktop."
        }
        if ($service -eq 'rabbitmq') {
            if ($after.Health -ne 'healthy' -or -not (Test-TcpReady 'localhost' 5672)) {
                throw 'Managed RabbitMQ did not become healthy and reachable on TCP 5672.'
            }
        } elseif (-not (Test-TcpReady 'localhost' 4317) -or -not (Test-HttpReady 'http://localhost:16686/')) {
            throw 'Managed Jaeger did not become ready on TCP 4317 and HTTP 16686.'
        }
        Write-StartupEvent READY "Compose $service"
    }
}

function Stop-Infra($Infra, [object[]]$Records) {
    foreach ($record in $Records) {
        if ($record.service -notin @('rabbitmq', 'jaeger')) { continue }
        if (-not $Infra.Docker -or (Invoke-DockerQuiet $Infra.Docker @('info', '--format', '{{.ServerVersion}}')).Code -ne 0) {
            throw 'Cannot verify or stop recorded Compose containers until Docker Engine is available.'
        }
        $container = Get-Container $Infra $record.service $record.id
        if ($container -and $container.Running -and $container.StartedAt -eq $record.started) {
            $result = Invoke-DockerQuiet $Infra.Docker @('stop', '--time', '15', $container.Id)
            if ($result.Code -ne 0) { throw "Could not stop owned container $($record.service)." }
            Write-StartupEvent OK "Stopped Compose $($record.service)."
        }
    }
}
