[CmdletBinding()]
param([switch]$Help)

& (Join-Path $PSScriptRoot 'scripts/startup/Manager.ps1') -Action Status @PSBoundParameters
exit $LASTEXITCODE
