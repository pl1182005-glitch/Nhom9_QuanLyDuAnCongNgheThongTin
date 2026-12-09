[CmdletBinding()]
param(
    [switch]$BackendOnly, [switch]$FrontendOnly, [switch]$NoBrowser,
    [switch]$Build, [switch]$Dev, [switch]$Doctor, [switch]$Help,
    [ValidateRange(2, 600)][int]$TimeoutSeconds = 90
)

& (Join-Path $PSScriptRoot 'scripts/startup/Manager.ps1') -Action Restart @PSBoundParameters
exit $LASTEXITCODE
