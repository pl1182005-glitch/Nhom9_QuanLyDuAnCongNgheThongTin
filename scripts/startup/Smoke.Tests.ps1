# Run from any folder with Windows PowerShell 5.1. No SQL, Docker or npm installs.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$shell = Join-Path $PSHOME 'powershell.exe'

function Assert-True($Condition, [string]$Message) {
    if (-not $Condition) { throw $Message }
}

foreach ($command in @('run', 'stop', 'restart', 'status', 'logs')) {
    $script = Join-Path $root "$command.ps1"
    Assert-True (Test-Path -LiteralPath $script) "Missing entry point: $command.ps1"
    Assert-True (Test-Path -LiteralPath (Join-Path $root "$command.cmd")) "Missing entry point: $command.cmd"
    $errors = $null
    $tokens = $null
    $null = [System.Management.Automation.Language.Parser]::ParseFile($script, [ref]$tokens, [ref]$errors)
    Assert-True ($errors.Count -eq 0) "PowerShell parser rejected $script"
}

$helpOutput = & $shell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'run.ps1') -Help
Assert-True ($LASTEXITCODE -eq 0) 'Help returned a failure'
Assert-True (($helpOutput -join ' ') -match 'BackendOnly.*FrontendOnly.*-Build.*-Dev.*-Doctor') 'Help is missing startup options'
Assert-True (($helpOutput -join ' ') -notmatch 'BackendStack|dotnet') 'Help still advertises the old backend'

. (Join-Path $PSScriptRoot 'Runtime.ps1')
. (Join-Path $PSScriptRoot 'Preflight.ps1')
. (Join-Path $PSScriptRoot 'Infrastructure.ps1')
$fixtureRoot = Join-Path $root ('.runtime\node-layout-' + [guid]::NewGuid().ToString('N'))
try {
    foreach ($relative in @('backend-node/src/common/services.json', 'frontend/customer/package.json',
        'frontend/customer/server.mjs', 'frontend/admin/package.json', 'frontend/admin/next.config.ts')) {
        $source = Join-Path $root $relative
        if (-not [IO.File]::Exists($source)) { continue }
        $destination = Join-Path $fixtureRoot $relative
        $null = [IO.Directory]::CreateDirectory((Split-Path $destination))
        [IO.File]::Copy($source, $destination)
    }
    $nodeOnlyLayout = Get-Auto360Layout -Root $fixtureRoot
    $gwOnly = $nodeOnlyLayout.Apps | Where-Object Id -eq 'gateway'
    Assert-True ($nodeOnlyLayout.Apps[0].Port -eq 5011 -and $gwOnly.Port -eq 5000) 'Node layout without backend/ lost service ports'
    $null = Get-AppConfiguration $nodeOnlyLayout.Apps[0]
} finally {
    if ([IO.Directory]::Exists($fixtureRoot)) { [IO.Directory]::Delete($fixtureRoot, $true) }
}

$layout = Get-Auto360Layout -Root $root
Assert-True (($layout.Apps.Id -join ',') -eq 'identity,catalog,configurator,inventory,payment,sales,appointment,cms,notification,gateway,customer') 'Expected all Phase A-E services and one managed frontend listener'
Assert-True ($layout.Planned -contains 'AI Advisor') 'Missing planned AI Advisor service'
$gwApp = $layout.Apps | Where-Object Id -eq 'gateway'
$custApp = $layout.Apps | Where-Object Id -eq 'customer'
Assert-True ($gwApp.Port -eq 5000 -and $custApp.Probe -eq 'http://localhost:5173/') 'Invalid frontend or Gateway URL'
Assert-True ($layout.Admin.Url -eq 'http://localhost:5173/admin/' -and $custApp.AdminUrl -eq $layout.Admin.Url) 'Admin is missing from the shared frontend host'

$managerSource = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'Manager.ps1'))
Assert-True ($managerSource -match 'Where-Object Id -eq ''customer''' -and $managerSource -notmatch 'foreach \(\$app in \$portals\)\s*\{[^}]*Start-Process') 'Default browser launch must open ONLY Customer portal (never Admin)'

$fixtureRuntime = Join-Path $root '.runtime'
$null = [IO.Directory]::CreateDirectory($fixtureRuntime)
$stateFixture = Join-Path $fixtureRuntime ("state-check-" + [guid]::NewGuid().ToString('N') + '.json')
try {
    Write-StartupJson $stateFixture @{ token = 'first' }
    Write-StartupJson $stateFixture @{ token = 'second' }
    Assert-True ((Read-StartupJson $stateFixture).token -eq 'second') 'Restart could not replace the runtime pointer'
} finally {
    [IO.File]::Delete($stateFixture)
    [IO.File]::Delete("$stateFixture.$PID.tmp")
}

$current = [Diagnostics.Process]::GetCurrentProcess()
$staleRecord = [pscustomobject]@{ pid = $PID; started = $current.StartTime.ToUniversalTime().AddSeconds(-5).Ticks; executable = $current.Path }
Assert-True ($null -eq (Get-OwnedProcess $staleRecord)) 'Stale PID was accepted'
$validRecord = [pscustomobject]@{ pid = $PID; started = $current.StartTime.ToUniversalTime().Ticks; executable = $current.Path }
Assert-True ($null -ne (Get-OwnedProcess $validRecord)) 'An exact process identity was rejected'
$validRecord.executable = 'C:\unrelated.exe'
Assert-True ($null -eq (Get-OwnedProcess $validRecord)) 'Unexpected executable was accepted'
$current.Dispose()

foreach ($application in $layout.Apps | Where-Object DbKey) {
    Assert-True ($application.SchemaBaseline.Count -gt 0) "No SQL baseline for $($application.Id)"
    $applied = $application.SchemaBaseline + @('LaterNodeSchemaRevision')
    Assert-SchemaBaseline $application $applied
    $refused = $false
    try { Assert-SchemaBaseline $application @('LaterNodeSchemaRevision') }
    catch { $refused = $_.Exception.Message -match 'missing required SQL schema revisions' }
    Assert-True $refused "Preflight accepted missing SQL revisions for $($application.Id)"
}
$refused = $false
try { Assert-NodeDatabaseReady $layout.Apps[0] 'Server=localhost;Database=unrelated_test_db;Integrated Security=True' }
catch { $refused = $_.Exception.Message -match 'must target.*own database' }
Assert-True $refused 'The preflight allowed a database outside the registered scope'

& {
    # Fixture checks the disconnected Engine branch without launching or changing Docker.
    function Invoke-DockerQuiet([string]$Docker, [string[]]$Arguments) {
        if ($Arguments[0] -eq 'compose') { return [pscustomobject]@{ Code = 0; Lines = @('2.40') } }
        return [pscustomobject]@{ Code = 1; Lines = @() }
    }
    $fixture = [pscustomobject]@{ Docker = 'docker.exe'; Targets = @('rabbitmq'); Brokers = @('rabbitmq') }
    $refused = $false
    try { Test-InfraPreflight $fixture @{} -Doctor }
    catch { $refused = $_.Exception.Message -match 'Docker Engine is not running' }
    Assert-True $refused 'Doctor failed to diagnose an unavailable Docker Engine'
}

$fpScript = Join-Path $PSScriptRoot 'BuildFingerprint.cjs'
Assert-True (Test-Path -LiteralPath $fpScript -PathType Leaf) 'Missing BuildFingerprint.cjs'
$nodeExe = (Get-Command 'node.exe' -CommandType Application | Select-Object -First 1).Source
$fpFixture = Join-Path $fixtureRuntime ('fp-check-' + [guid]::NewGuid().ToString('N'))
try {
    $null = [IO.Directory]::CreateDirectory((Join-Path $fpFixture 'src'))
    [IO.File]::WriteAllText((Join-Path $fpFixture 'package.json'), '{"name":"fp-test","version":"1.0.0"}')
    [IO.File]::WriteAllText((Join-Path $fpFixture 'src\page.ts'), 'export const v = 1;')
    $cachePath = Join-Path $fpFixture 'cache\customer.json'

    $r1 = (& $nodeExe $fpScript check customer $fpFixture $cachePath) | ConvertFrom-Json
    Assert-True ($r1.action -eq 'rebuild' -and $r1.reason -match 'build output missing') 'Fingerprint accepted missing outputs'

    $null = [IO.Directory]::CreateDirectory((Join-Path $fpFixture '.next\static'))
    [IO.File]::WriteAllText((Join-Path $fpFixture '.next\BUILD_ID'), 'build-001')
    [IO.File]::WriteAllText((Join-Path $fpFixture '.next\routes-manifest.json'), '{}')
    [IO.File]::WriteAllText((Join-Path $fpFixture '.next\app-path-routes-manifest.json'), '{}')
    [IO.File]::WriteAllText((Join-Path $fpFixture '.next\build-manifest.json'), '{}')
    [IO.File]::WriteAllText((Join-Path $fpFixture '.next\static\app.js'), 'console.log(1);')

    $null = (& $nodeExe $fpScript save customer $fpFixture $cachePath) | ConvertFrom-Json
    $r2 = (& $nodeExe $fpScript check customer $fpFixture $cachePath) | ConvertFrom-Json
    Assert-True ($r2.action -eq 'reuse' -and $r2.reason -eq 'inputs unchanged') 'Fingerprint failed to reuse unchanged inputs'

    [IO.File]::WriteAllText((Join-Path $fpFixture 'src\page.ts'), 'export const v = 2;')
    $r3 = (& $nodeExe $fpScript check customer $fpFixture $cachePath) | ConvertFrom-Json
    Assert-True ($r3.action -eq 'rebuild' -and $r3.reason -eq 'inputs changed') 'Fingerprint missed source edit'

    $null = (& $nodeExe $fpScript save customer $fpFixture $cachePath) | ConvertFrom-Json
    $r4 = (& $nodeExe $fpScript check customer $fpFixture $cachePath) | ConvertFrom-Json
    Assert-True ($r4.action -eq 'reuse') 'Fingerprint failed to reuse after re-save'

    [IO.File]::WriteAllText((Join-Path $fpFixture '.next\BUILD_ID'), 'dev-overwritten')
    $r5 = (& $nodeExe $fpScript check customer $fpFixture $cachePath) | ConvertFrom-Json
    Assert-True ($r5.action -eq 'rebuild' -and $r5.reason -match 'build output modified') 'Fingerprint missed tampered BUILD_ID'

    [IO.File]::Delete((Join-Path $fpFixture '.next\BUILD_ID'))
    $r6 = (& $nodeExe $fpScript check customer $fpFixture $cachePath) | ConvertFrom-Json
    Assert-True ($r6.action -eq 'rebuild' -and $r6.reason -match 'build output missing') 'Fingerprint missed deleted BUILD_ID'
} finally {
    if ([IO.Directory]::Exists($fpFixture)) { [IO.Directory]::Delete($fpFixture, $true) }
}
Write-Host 'Startup manager smoke checks passed.'
