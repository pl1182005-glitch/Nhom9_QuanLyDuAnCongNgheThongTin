[CmdletBinding()]
param([switch]$Help)

& (Join-Path $PSScriptRoot 'scripts/startup/Manager.ps1') -Action Stop @PSBoundParameters
exit $LASTEXITCODE
