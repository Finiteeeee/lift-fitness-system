// Read-only bounded real-device soak. Start at pages/login/login with no form edits.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createServer, createConnection } from 'node:net'
import { adb, androidWebview, until } from './android-webview.mjs'
const minutes = Number(process.env.LIFT_SOAK_MINUTES || 10)
assert.ok(minutes >= 1 && minutes <= 60)
const out = '.backups/tablet-extended/soak'
await mkdir(out, { recursive: true })
let tunnel
const sockets = new Set()
if (process.env.LIFT_SOAK_PROXY === '1') {
  tunnel = createServer((client) => {
    const upstream = createConnection({ host: '127.0.0.1', port: 8081 })
    for (const socket of [client, upstream]) {
      sockets.add(socket)
      socket.on('close', () => sockets.delete(socket))
      socket.on('error', () => {
        client.destroy()
        upstream.destroy()
      })
    }
    client.pipe(upstream)
    upstream.pipe(client)
  })
  await new Promise((resolve) => tunnel.listen(18081, '0.0.0.0', resolve))
  adb('reverse', 'tcp:18081', 'tcp:18081')
}
const web = await androidWebview(),
  samples = [],
  started = Date.now(),
  deadline = started + minutes * 60000
const initialPid = adb('shell', 'pidof', 'io.dcloud.HBuilder').toString().trim()
async function page(path) {
  await web.connect(path)
  await new Promise((r) => setTimeout(r, 350))
  await web.connect(path)
}
async function frame(name) {
  const path = out + '/' + name + '.png'
  await web.screenshot(path)
  const fraction = Number(
    execFileSync('python', [
      '-c',
      `from PIL import Image
import sys
im=Image.open(sys.argv[1]).convert('RGB');w,h=im.size
p=[im.getpixel((x,y)) for x in range(w//10,w*9//10,35) for y in range(h//10,h*9//10,35)]
print(sum(min(v)>240 for v in p)/len(p))`,
      path
    ]).toString()
  )
  assert.ok(fraction < 0.6, 'Actual native screen is white: ' + path)
}
try {
  await page('pages/login/login')
  await web.tap('.app-tabbar__item', '动作库')
  await writeFile(out + '/battery-before.txt', adb('shell', 'dumpsys', 'battery'))
  await writeFile(out + '/gfx-before.txt', adb('shell', 'dumpsys', 'gfxinfo', 'io.dcloud.HBuilder'))
  let round = 0
  while (Date.now() < deadline) {
    const foreground =
      adb('shell', 'dumpsys', 'activity', 'activities')
        .toString()
        .match(/topResumedActivity=.*$/m)?.[0] || ''
    assert.ok(
      foreground.includes('io.dcloud.HBuilder'),
      'Soak interrupted by foreground app: ' + foreground
    )
    await page('pages/action/index')
    await until(
      () => web.dom(() => document.querySelectorAll('.action-card').length === 48),
      '48 actions'
    )
    const point = await web.dom(() => ({
      x: Math.round(innerWidth * devicePixelRatio * 0.6),
      from: Math.round(innerHeight * devicePixelRatio * 0.75),
      to: Math.round(innerHeight * devicePixelRatio * 0.25)
    }))
    adb(
      'shell',
      'input',
      'swipe',
      String(point.x),
      String(point.from),
      String(point.x),
      String(point.to),
      '450'
    )
    adb(
      'shell',
      'input',
      'swipe',
      String(point.x),
      String(point.to),
      String(point.x),
      String(point.from),
      '450'
    )
    await web.dom((i) => document.querySelectorAll('.action-card')[i % 8].click(), round)
    await page('pages/action/detail')
    await until(() => web.dom(() => !!document.querySelector('.page-title')), 'detail')
    await web.tap('.detail-back')
    await page('pages/action/index')
    await web.tap('.app-tabbar__item', '训练')
    await page('pages/index/index')
    await web.tap('.app-tabbar__item', '动作库')
    assert.equal(
      adb('shell', 'pidof', 'io.dcloud.HBuilder').toString().trim(),
      initialPid,
      'App process restarted during soak'
    )
    const memory = adb('shell', 'dumpsys', 'meminfo', 'io.dcloud.HBuilder').toString(),
      battery = adb('shell', 'dumpsys', 'battery').toString()
    const sample = {
      round: ++round,
      elapsedSeconds: Math.round((Date.now() - started) / 1000),
      temperatureC: Number(battery.match(/temperature:\s*(\d+)/)?.[1] || 0) / 10,
      totalPssKb: Number(memory.match(/TOTAL PSS:\s*(\d+)/)?.[1] || 0)
    }
    samples.push(sample)
    console.log('SOAK ' + JSON.stringify(sample))
    if (round % 4 === 0) {
      await page('pages/action/index')
      await frame('round-' + round)
    }
    await writeFile(out + '/samples.json', JSON.stringify(samples, null, 2))
    await new Promise((r) => setTimeout(r, Math.max(0, Math.min(15000, deadline - Date.now()))))
  }
  await page('pages/action/index')
  await frame('final')
  await writeFile(out + '/battery-after.txt', adb('shell', 'dumpsys', 'battery'))
  await writeFile(out + '/gfx-after.txt', adb('shell', 'dumpsys', 'gfxinfo', 'io.dcloud.HBuilder'))
  await writeFile(out + '/thermal-after.txt', adb('shell', 'dumpsys', 'thermalservice'))
  console.log(
    'PASS ' +
      JSON.stringify({
        minutes,
        elapsedSeconds: Math.round((Date.now() - started) / 1000),
        rounds: samples.length,
        stablePid: initialPid
      })
  )
} catch (error) {
  const foreground =
    adb('shell', 'dumpsys', 'activity', 'activities')
      .toString()
      .match(/topResumedActivity=.*$/m)?.[0] || ''
  await writeFile(
    out + '/interruption.json',
    JSON.stringify(
      {
        error: String(error),
        foreground,
        elapsedSeconds: Math.round((Date.now() - started) / 1000)
      },
      null,
      2
    )
  )
  throw error
} finally {
  web.close()
  for (const socket of sockets) socket.destroy()
  tunnel?.close()
}
