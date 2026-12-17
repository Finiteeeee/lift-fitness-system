// Read-only native image checks; no users/plans/records are written.
// Open the library, run this script; then open a detail and run with argument: detail.
// Separate passes avoid DevTools routing API issues with UniApp virtual hosts.
import automator from 'miniprogram-automator'
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'

const mini = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' })
const output = '.backups/action-images/weixin'
await mkdir(output, { recursive: true })
// UniApp minifies WXML bindings; derive the native src key from this build.
const wxml = await readFile('dist/build/mp-weixin/components/ActionImage.wxml', 'utf8')
const srcKey = wxml.match(/src="{{(\w+)}}"/)[1]
async function until(probe, label) {
  for (let i = 0; i < 60; i++) {
    const value = await probe()
    if (value) return value
    await new Promise((r) => setTimeout(r, 200))
  }
  throw Error('Timed out: ' + label)
}
async function sources() {
  return mini.evaluate(
    (key) =>
      getCurrentPages()
        .slice(-1)[0]
        .selectAllComponents('.action-visual')
        .filter((c) => c.is.endsWith('/ActionImage'))
        .map((c) => c.data[key]),
    srcKey
  )
}
try {
  const page = await mini.currentPage()
  const detail = process.argv[2] === 'detail'
  if (detail) {
    assert.equal(page.path, 'pages/action/detail', 'Open an action detail in the simulator first')
    await until(async () => (await sources()).length === 2, 'demo and anatomy')
    const paths = await sources()
    assert.match(paths[0], /\/movements\/.+\.png$/)
    assert.match(paths[1], /\/muscles\/.+\.png$/)
    for (const src of paths) {
      const info = await mini.callWxMethod('getImageInfo', { src })
      assert.ok(info.width > 0 && info.height > 0)
    }
    const figures = await page.$$('.guide-figure')
    assert.ok((await figures[1].wxml()).includes('目标肌群'))
    await mini.screenshot({ path: output + '/detail.png' })
    console.log('WeChat detail: demo/anatomy decoded and separated, target muscle module passed.')
  } else {
    assert.equal(page.path, 'pages/action/index', 'Open the action library in the simulator first')
    await until(async () => (await sources()).length === 48, '48 image components')
    console.log('WeChat: decoding 48 packaged images')
    for (const src of await sources()) {
      assert.match(src, /\/movements\/.+\.png$/)
      const info = await mini.callWxMethod('getImageInfo', { src })
      assert.equal(info.width, 256)
      assert.equal(info.height, 256)
    }
    await mini.screenshot({ path: output + '/list.png' })
    console.log('WeChat: injecting one missing native image')
    // Change only the simulator's native view data; exercise a real image load error.
    await mini.evaluate((key) => {
      const c = getCurrentPages().slice(-1)[0].selectAllComponents('.action-visual')[0]
      c.setData({ [key]: '/static/action-images/movements/intentional-missing.png' })
    }, srcKey)
    await until(
      () =>
        mini.evaluate(() => {
          const c = getCurrentPages().slice(-1)[0].selectAllComponents('.action-visual')[0]
          return Object.values(c.data).includes('示范图暂不可用')
        }),
      'native error placeholder'
    )
    await mini.screenshot({ path: output + '/fallback.png' })
    console.log('WeChat list: all 48 PNGs decoded; native missing-image fallback passed.')
  }
} finally {
  await mini.disconnect()
}
