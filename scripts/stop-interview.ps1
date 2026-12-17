[CmdletBinding(SupportsShouldProcess = $true)]
param()
$ErrorActionPreference = 'Stop'
$liftRoot = Split-Path -Parent $PSScriptRoot
Set-Location $liftRoot
$liftStateFile = Join-Path $liftRoot '.backups/interview/state.json'
if (-not (Test-Path -LiteralPath $liftStateFile)) { Write-Host '没有本工具启动的演示服务。'; exit 0 }
$liftState = Get-Content -LiteralPath $liftStateFile -Raw | ConvertFrom-Json
$liftProcesses = @(
    @{ Key = 'tunnelPid'; Marker = (Join-Path $liftRoot '.backups/interview/tools/cloudflared.exe') },
    @{ Key = 'gatewayPid'; Marker = (Join-Path $liftRoot 'scripts/interview-gateway.mjs') },
    @{ Key = 'backendPid'; Marker = (Join-Path $liftRoot '.backups/interview/backend.properties') }
)
foreach ($liftEntry in $liftProcesses) {
    $liftPid = $liftState.($liftEntry.Key)
    if (-not $liftPid) { continue }
    $liftProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $liftPid"
    if ($liftProcess) {
        $liftCommand = $liftProcess.CommandLine.Replace('/', '\')
        if (-not $liftCommand.Contains($liftEntry.Marker.Replace('/', '\'))) {
            throw "进程 $liftPid 不再属于本演示工具，未结束该进程。"
        }
        if ($PSCmdlet.ShouldProcess("演示进程 $liftPid", '停止')) { Stop-Process -Id $liftPid }
    }
    $liftState.($liftEntry.Key) = $null
}
if (-not $WhatIfPreference) {
    $liftState | Add-Member -NotePropertyName publicUrl -NotePropertyValue $null -Force
    $liftState | ConvertTo-Json | Set-Content -LiteralPath $liftStateFile -Encoding utf8
    Write-Host '演示服务已停止，数据库与样例记录保留。下次启动后需使用新的预览二维码。'
} else { Write-Host '仅检查本工具进程，未停止服务、未改写状态。' }
