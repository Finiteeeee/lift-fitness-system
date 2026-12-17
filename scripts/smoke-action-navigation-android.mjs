// Read-only real-device route regression. Start HBuilderX at pages/action/index first.
// LIFT_ANDROID_SERIAL selects a tablet/phone; defaults to the existing emulator.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { androidWebview, until } from './android-webview.mjs'
const view = await androidWebview()
const output = '.backups/tablet-navigation'
await mkdir(output, { recursive: true })
async function checkFrame(name) {
  const path = output + '/' + name + '.png'
  await view.screenshot(path)
  const fraction = Number(
    execFileSync('python', [
      '-c',
      `from PIL import Image
import sys
im=Image.open(sys.argv[1]).convert('RGB')
w,h=im.size
pixels=[im.getpixel((x,y)) for x in range(w//10,w*9//10,30) for y in range(h//10,h*9//10,30)]
print(sum(min(p)>240 for p in pixels)/len(pixels))`,
      path
    ]).toString()
  )
  assert.ok(fraction < 0.6, 'Actual tablet screenshot is mostly white: ' + path)
}

try {
  for (let i = 0; i < 24; i++) {
    await view.connect('pages/action/index')
    await until(
      () => view.dom(() => document.querySelectorAll('.action-card').length > 7),
      'library'
    )
    await view.dom((index) => {
      var card = document.querySelectorAll('.action-card')[index % 8]
      card.click()
      card.click()
      card.click()
    }, i)
    await view.connect('pages/action/detail')
    // Reattach after the native window transition: recycled WebViews can still expose
    // their initial blank CDP execution context on the first attachment.
    await new Promise((resolve) => setTimeout(resolve, 400))
    await view.connect('pages/action/detail')
    const name = await until(
      () =>
        view.dom(() => {
          var heading = document.querySelector('.page-title')
          return heading && heading.textContent
        }),
      'rendered detail'
    )
    if (i % 6 === 0) await checkFrame('detail-' + i)
    const details = await view.dom(
      () =>
        plus.webview.all().filter((v) => {
          var style = v.getStyle()
          return style.uniPageUrl && style.uniPageUrl.path === 'pages/action/detail'
        }).length
    )
    assert.equal(details, 1, 'Rapid taps must not stack duplicate detail windows')
    await view.dom(() => {
      var back = document.querySelector('.detail-back')
      back.click()
      back.click()
      back.click()
    })
    console.log(`PASS ${i + 1}/24 detail/back: ${name}`)
  }
  let current = 'pages/action/index'
  for (const [label, path, selector] of [
    ['训练', 'pages/index/index', '.headline'],
    ['计划', 'pages/plan/index', '.plan-page'],
    ['我的', 'pages/mine/index', '.mine-page'],
    ['动作库', 'pages/action/index', '.action-list']
  ]) {
    await view.connect(current)
    await view.dom((label) => {
      var buttons = Array.from(document.querySelectorAll('.app-tabbar__item'))
      var selected = buttons.find((b) => b.textContent.trim() === label)
      selected.click()
      selected.click()
      buttons.find((b) => b !== selected).click()
    }, label)
    await view.connect(path)
    await until(() => view.dom((s) => !!document.querySelector(s), selector), 'destination ' + path)
    await checkFrame('tab-' + label)
    console.log('PASS tab ' + path)
    current = path
  }
  await view.screenshot(output + '/library.png')
  console.log('PASS: read-only navigation stress test; no account, plan or workout writes')
} finally {
  view.close()
}
