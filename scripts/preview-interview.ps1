$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$liftRoot = Split-Path -Parent $PSScriptRoot
Set-Location $liftRoot
$liftCLI = if ($env:LIFT_WEIXIN_CLI) { $env:LIFT_WEIXIN_CLI } else { 'E:/微信web开发者工具/cli.bat' }
if (-not (Test-Path -LiteralPath $liftCLI)) { throw '未找到微信开发者工具；请配置LIFT_WEIXIN_CLI后重新启动演示。' }
$liftLogin = (& $liftCLI islogin --port 63875 | Out-String)
if ($LASTEXITCODE -ne 0 -or $liftLogin -notmatch '"login"\s*:\s*true') {
    throw '请手动登录电脑微信开发者工具，并在设置→安全设置开启服务端口，然后重新双击START_INTERVIEW.cmd。'
}
$liftPreviewProject = (& node scripts/interview-preview-package.mjs | Out-String).Trim()
if ($LASTEXITCODE -ne 0) { throw '微信预览快照校验失败，请重新构建。' }
& $liftCLI preview --project $liftPreviewProject --port 63875 --qr-format image --qr-output (Join-Path $liftRoot '.backups/interview/weixin-preview.png') --info-output (Join-Path $liftRoot '.backups/interview/weixin-preview.json')
if ($LASTEXITCODE -ne 0) { throw '微信预览生成失败。请查看预览日志中的登录、开发权限或网络提示。' }
if (-not (Test-Path -LiteralPath (Join-Path $liftRoot '.backups/interview/weixin-preview.png'))) { throw '微信工具未返回预览码。' }
