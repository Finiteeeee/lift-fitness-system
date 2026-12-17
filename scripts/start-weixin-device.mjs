// WeChat SDK remote handshake. User scans the generated QR; never simulate device identity.
import automator from 'miniprogram-automator'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const api = process.env.LIFT_WEIXIN_API_URL
assert.ok(api, 'Set the isolated LAN URL in LIFT_WEIXIN_API_URL')
assert.equal(new URL(api).port, '8081')
const bundle = await readFile('dist/build/mp-weixin/utils/request.js', 'utf8')
assert.ok(bundle.includes(api), 'Build the LAN-isolated WeChat bundle first')
const output = '.backups/wechat-device'
await mkdir(output, { recursive: true })
const mini = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' })
const send = mini.send.bind(mini)
mini.send = async (method, params) => {
  const result = await send(method, params)
  if (method === 'Tool.enableRemoteDebug' && result.qrCode) {
    await writeFile(output + '/remote-qr.png', Buffer.from(result.qrCode, 'base64'))
    console.log('WAITING_USER_SCAN: ' + output + '/remote-qr.png')
  }
  return result
}
try {
  // QR mode avoids the IDE's remembered automatic-debug platform (for example iOS).
  // The user must scan on the physical device; USB authorization is separate.
  await mini.remote(false)
  const info = await mini.systemInfo()
  assert.notEqual(info.platform, 'devtools', 'Simulator cannot count as a physical-device result')
  const metadata = {
    platform: info.platform,
    model: info.model,
    system: info.system,
    SDKVersion: info.SDKVersion,
    pixelRatio: info.pixelRatio,
    windowWidth: info.windowWidth,
    windowHeight: info.windowHeight
  }
  await writeFile(output + '/connected.json', JSON.stringify(metadata, null, 2))
  console.log('CONNECTED_REAL_DEVICE ' + JSON.stringify(metadata))
} finally {
  await mini.disconnect()
}
