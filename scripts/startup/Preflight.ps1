function Add-ConfigValues([hashtable]$Values, $Object, [string]$Prefix = '') {
    if ($Object -is [pscustomobject]) {
        foreach ($property in $Object.PSObject.Properties) {
            Add-ConfigValues $Values $property.Value ($Prefix + $property.Name + ':')
        }
    } elseif ($Object -is [array]) {
        for ($i = 0; $i -lt $Object.Count; $i++) { Add-ConfigValues $Values $Object[$i] ($Prefix + $i + ':') }
    } elseif ($Prefix) {
        $Values[$Prefix.TrimEnd(':')] = $Object
    }
}

function Get-AppConfiguration($App) {
    $values = @{}
    if ($App.UserSecretsId -and $env:APPDATA) {
        $secretFile = Join-Path $env:APPDATA "Microsoft\UserSecrets\$($App.UserSecretsId)\secrets.json"
        if (Test-Path -LiteralPath $secretFile -PathType Leaf) {
            Add-ConfigValues $values (Read-StartupJson $secretFile)
        }
    }

    foreach ($entry in Get-ChildItem Env:) {
        if ($entry.Name -match '^(SQLCONNSTR_|SQLAZURECONNSTR_|MYSQLCONNSTR_|CUSTOMCONNSTR_)(.+)$') {
            $values['ConnectionStrings:' + $Matches[2]] = $entry.Value
        } elseif ($entry.Name -match '__|:') {
            $values[$entry.Name.Replace('__', ':')] = $entry.Value
        }
    }
    $aliases = @{
        JWT_SECRET_KEY = 'Jwt:SecretKey'; JWT_ISSUER = 'Jwt:Issuer'; JWT_AUDIENCE = 'Jwt:Audience'
        RABBITMQ_ENABLED = 'RabbitMq:Enabled'; RABBITMQ_HOST = 'RabbitMq:HostName'
        RABBITMQ_PORT = 'RabbitMq:Port'; RABBITMQ_USER = 'RabbitMq:UserName'; RABBITMQ_PASS = 'RabbitMq:Password'
    }
    if ($App.DbKey) {
        $aliases["$($App.Id.ToUpperInvariant())_DB_CONNECTION"] = "ConnectionStrings:$($App.DbKey)"
    }
    foreach ($alias in $aliases.Keys) {
        $value = [Environment]::GetEnvironmentVariable($alias, 'Process')
        if ($value) { $values[$aliases[$alias]] = $value }
    }
    return $values
}

function Resolve-StartupTool([string]$Name, [string]$Remedy) {
    $command = Get-Command $Name -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $command) { throw "$Name was not found on PATH. $Remedy" }
    return $command.Source
}

function Assert-SchemaBaseline($App, [string[]]$Applied) {
    $missing = @($App.SchemaBaseline | Where-Object { $_ -notin $Applied })
    if ($missing.Count -gt 0) {
        throw "$($App.Database) is missing required SQL schema revisions: $($missing -join ', '). Apply the reviewed scripts in database/scripts to this database before starting."
    }
}

function Assert-NodeDatabaseReady($App, [string]$ConnectionString) {
    if (-not $ConnectionString -or $ConnectionString -match 'CHANGE_ME') {
        throw "Configure ConnectionStrings:$($App.DbKey) in the $($App.Id) User Secrets or environment."
    }
    try {
        $settings = New-Object System.Data.SqlClient.SqlConnectionStringBuilder($ConnectionString)
    } catch {
        throw "ConnectionStrings:$($App.DbKey) has an invalid SQL Server connection string."
    }
    $localMachine = [Environment]::MachineName
    $sqlServer = $settings.DataSource -replace '^(tcp|lpc|np):', '' -replace ',1433$', ''
    if ($settings.InitialCatalog -ne $App.Database -or $settings.AttachDBFilename -or
        $settings.FailoverPartner -or $settings.ApplicationIntent -ne 'ReadWrite' -or
        $sqlServer -notin @('LAPTOP-89PPR49Q', $localMachine, 'localhost', '.', '(local)', '127.0.0.1', '::1')) {
        throw "ConnectionStrings:$($App.DbKey) must target the local SQL Server and its own database ($($App.Database))."
    }

    $settings['Connect Timeout'] = 5
    $connection = New-Object System.Data.SqlClient.SqlConnection($settings.ConnectionString)
    try {
        $connection.Open()
        $probe = $connection.CreateCommand()
        $probe.CommandTimeout = 5
        try {
            $probe.CommandText = "SELECT OBJECT_ID(N'dbo.__EFMigrationsHistory', N'U')"
            if ($probe.ExecuteScalar() -is [DBNull]) { Assert-SchemaBaseline $App @() }
            $probe.CommandText = 'SELECT MigrationId FROM dbo.__EFMigrationsHistory ORDER BY MigrationId'
            $reader = $probe.ExecuteReader()
            try { $applied = @(while ($reader.Read()) { $reader.GetString(0) }) } finally { $reader.Dispose() }
            Assert-SchemaBaseline $App $applied
        } finally { $probe.Dispose() }
    } catch {
        $cause = $_.Exception.GetBaseException()
        if ($cause -is [System.Data.SqlClient.SqlException] -and $cause.Number -eq 4060) {
            throw "$($App.Database) is missing or inaccessible. Check the database and permissions, then apply the reviewed SQL scripts if provisioning locally."
        }
        if ($cause -is [System.Data.SqlClient.SqlException]) {
            throw "SQL Server check for $($App.Database) failed (SQL $($cause.Number)). Check the Windows SQL service, instance name, permissions and ConnectionStrings:$($App.DbKey)."
        }
        throw "SQL Server check for $($App.Database) failed. $($cause.Message)"
    } finally {
        $connection.Dispose()
    }
}

function Assert-ServiceTarget($App, $Target, [hashtable]$Config) {
    $id = $Target.Id
    $environmentName = "$($id.ToUpperInvariant())_API_URL"
    $url = [Environment]::GetEnvironmentVariable($environmentName, 'Process')
    if (-not $url) { $url = $Config["ReverseProxy:Clusters:$id-cluster:Destinations:$id-1:Address"] }
    if (-not $url) { $url = $Config["Services:${id}Api"] }
    if ($url -and $url.TrimEnd('/') -ne $Target.Url) {
        throw "$($App.Id) must target $($Target.Url) for $id in local Development."
    }
}

function Get-FrontendApiBase($App, [string]$Mode) {
    if ($env:NEXT_PUBLIC_API_BASE_URL) { return $env:NEXT_PUBLIC_API_BASE_URL }
    if ($env:VITE_API_BASE_URL) { return $env:VITE_API_BASE_URL }
    $value = ''
    foreach ($filename in @('.env', '.env.local', ".env.$Mode", ".env.$Mode.local")) {
        $file = Join-Path $App.Folder $filename
        if (Test-Path -LiteralPath $file -PathType Leaf) {
            foreach ($line in Get-Content -LiteralPath $file) {
                if ($line -match '^\s*(?:export\s+)?(?:NEXT_PUBLIC_API_BASE_URL|VITE_API_BASE_URL)\s*=\s*(.*)$') {
                    $value = ($Matches[1] -replace '\s+#.*$', '').Trim().Trim('"').Trim("'")
                }
            }
        }
    }
    return $value
}

function Get-StartupPlan($Layout, [object[]]$Selected, [switch]$Dev) {
    $gateway = $Layout.Apps | Where-Object Id -eq 'gateway'
    $plan = @{ Config = @{}; DependencyState = @{}; Gateway = $gateway }
    $plan.Node = Resolve-StartupTool 'node.exe' 'Install Node.js 22.12+ LTS and npm.'
    $plan.Npm = Resolve-StartupTool 'npm.cmd' 'Install npm with Node.js.'
    $nodeVersion = & $plan.Node --version
    if ($LASTEXITCODE -ne 0 -or "$nodeVersion" -notmatch '^v(\d+\.\d+\.\d+)') { throw 'Could not identify the Node.js version.' }
    $node = [version]$Matches[1]
    if ($node -lt [version]'20.19' -and $node.Major -lt 22) {
        throw "Node.js $nodeVersion does not meet the Next.js/NestJS requirement (20.19+ or 22+)."
    }
    $npmVersion = & $plan.Npm --version
    if ($LASTEXITCODE -ne 0) { throw 'npm could not start. Check the Node.js installation and PATH.' }
    Write-StartupEvent OK "Node.js $nodeVersion / npm $npmVersion"

    if ('Backend' -in $Selected.Kind) {
        if (-not (Test-Path -LiteralPath (Join-Path $Layout.BackendNodeFolder 'package-lock.json') -PathType Leaf)) {
            throw 'backend-node lacks package-lock.json. Restore the checked-in lock before launching.'
        }
        $validator = Join-Path $PSScriptRoot 'CheckNodeDependencies.cjs'
        & $plan.Node $validator $Layout.BackendNodeFolder
        if ($LASTEXITCODE -notin @(0, 2)) { throw 'Dependency check failed for backend-node. Review package.json and package-lock.json.' }
        $plan.DependencyState['backend-node'] = $LASTEXITCODE -eq 0
        if ($plan.DependencyState['backend-node']) { Write-StartupEvent OK 'backend-node (NestJS) npm dependencies match the lockfile.' }
        else { Write-StartupEvent WARNING 'backend-node requires npm ci before launch.' }

        $backend = @($Selected | Where-Object Kind -eq 'Backend')
        foreach ($app in $backend) {
            $config = Get-AppConfiguration $app
            $plan.Config[$app.Id] = $config
            $jwt = [string]$config['Jwt:SecretKey']
            if ([Text.Encoding]::UTF8.GetByteCount($jwt) -lt 32 -or $jwt -match 'CHANGE_ME') {
                throw "$($app.Name) requires a valid Jwt:SecretKey in User Secrets or the environment."
            }
        }

        $identity = $plan.Config['identity']
        foreach ($app in $backend) {
            $config = $plan.Config[$app.Id]
            if ($config['Jwt:SecretKey'] -cne $identity['Jwt:SecretKey']) { throw "$($app.Name) has a different JWT signing key from Identity." }
            foreach ($field in @('Jwt:Issuer', 'Jwt:Audience')) {
                $default = if ($field -eq 'Jwt:Issuer') { 'AUTO360.Identity' } else { 'AUTO360.Platform' }
                $expected = if ($identity[$field]) { $identity[$field] } else { $default }
                $actual = if ($config[$field]) { $config[$field] } else { $default }
                if ($actual -cne $expected) { throw "$($app.Name) has a different $field from Identity." }
            }
            foreach ($id in $app.Dependencies) {
                $target = $backend | Where-Object Id -eq $id
                Assert-ServiceTarget $app $target $config
            }
            if ($app.DbKey) {
                Assert-NodeDatabaseReady $app $config["ConnectionStrings:$($app.DbKey)"]
                Write-StartupEvent OK "$($app.Database) connected; SQL baseline present."
            }
        }
    }

    if ('Frontend' -in $Selected.Kind) {
        $gwTarget = if ($env:GATEWAY_TARGET) { $env:GATEWAY_TARGET } else { $env:VITE_GATEWAY_TARGET }
        if ($gwTarget -and $gwTarget.TrimEnd('/') -ne $gateway.Url) {
            throw "GATEWAY_TARGET must match $($gateway.Url)."
        }
        $portals = @($Selected | Where-Object Kind -eq 'Frontend') + @($Layout.Admin)
        foreach ($app in $portals) {
            $mode = if ($app.Id -eq 'admin' -or -not $Dev) { 'production' } else { 'development' }
            $api = Get-FrontendApiBase $app $mode
            if ($api -and $api -ne '/' -and $api.TrimEnd('/') -ne $gateway.Url) {
                throw "$($app.Id) NEXT_PUBLIC_API_BASE_URL must use the single-port proxy or $($gateway.Url)."
            }
            if (-not (Test-Path -LiteralPath (Join-Path $app.Folder 'package-lock.json') -PathType Leaf)) {
                throw "$($app.Id) lacks package-lock.json. Restore the checked-in lock before launching."
            }
            $validator = Join-Path $PSScriptRoot 'CheckNodeDependencies.cjs'
            & $plan.Node $validator $app.Folder
            if ($LASTEXITCODE -notin @(0, 2)) { throw "Dependency check failed for $($app.Id). Review package.json and package-lock.json." }
            $plan.DependencyState[$app.Id] = $LASTEXITCODE -eq 0
            if ($plan.DependencyState[$app.Id]) { Write-StartupEvent OK "$($app.Id) npm dependencies match the lockfile." }
            else { Write-StartupEvent WARNING "$($app.Id) requires npm ci before launch." }
        }
    }
    return $plan
}
