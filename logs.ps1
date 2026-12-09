[CmdletBinding()]
param(
    [Parameter(Position = 0)][string]$Service,
    [switch]$Errors, [switch]$Follow, [switch]$Help,
    [ValidateRange(1, 10000)][int]$Tail = 50
)

& (Join-Path $PSScriptRoot 'scripts/startup/Manager.ps1') -Action Logs @PSBoundParameters
exit $LASTEXITCODE
