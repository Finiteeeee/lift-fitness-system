$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
node scripts/interview-demo.mjs
if ($LASTEXITCODE -ne 0) { throw '演示启动失败，请保留窗口中的提示。' }
