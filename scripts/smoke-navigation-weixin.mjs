// Requires a prototype MP bundle opened with CLI auto --auto-port 9421.
// Exercises sample-only UI; never creates accounts or calls business APIs.
import automator from 'miniprogram-automator'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
const automationPort = Number(process.env.LIFT_WEIXIN_AUTOMATION_PORT || 9421)
assert.ok(Number.isInteger(automationPort) && automationPort >= 1024 && automationPort <= 65535)
const mini = await automator.connect({ wsEndpoint: `ws://127.0.0.1:${automationPort}` })
const errors = []
console.log('Connected to WeChat simulator')
mini.on('exception', (error) => errors.push(String(error.message || error)))
async function until(probe, label) {
  for (let attempt = 0; attempt < 35; attempt++) {
    const result = await probe()
    if (result) return result
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw Error('Timed out: ' + label)
}
try {
  const currentPage = await mini.currentPage()
  const page =
    currentPage?.path === 'pages/lab/navigation'
      ? currentPage
      : await mini.reLaunch('/pages/lab/navigation')
  console.log('Opened navigation prototype')
  assert.equal(page.path, 'pages/lab/navigation')
  const tabs = await page.$$('.demo-tab')
  assert.equal(tabs.length, 2)
  const status = await page.$('.demo-announcement')
  const toggle = await page.$('.demo-heading button')
  const capsule = await mini.evaluate(() => wx.getMenuButtonBoundingClientRect())
  const togglePosition = await mini.evaluate(
    () =>
      new Promise((resolve) =>
        wx.createSelectorQuery().select('.demo-heading').boundingClientRect(resolve).exec()
      )
  )
  console.log(
    'Measured prototype header',
    JSON.stringify({ top: togglePosition?.top, capsuleBottom: capsule?.bottom })
  )
  assert.ok(togglePosition.top >= capsule.bottom + 8, 'Motion switch overlaps the WeChat capsule')
  if ((await toggle.text()).includes('已关闭')) await toggle.tap()
  await tabs[0].tap()
  await until(async () => (await status.text()) === '当前为训练示例', 'initial home')
  await mini.screenshot({ path: '.backups/tencent-trial/circle-weixin-home.png' })
  await mini.evaluate(() => {
    const app = getApp()
    app.__liftRevealSamples = []
    app.__liftRevealProbe = setInterval(() => {
      wx.createSelectorQuery()
        .select('.reveal-window')
        .boundingClientRect((rect) => {
          if (rect) app.__liftRevealSamples.push({ width: rect.width, height: rect.height })
        })
        .exec()
    }, 32)
  })
  await tabs[1].tap()
  await until(async () => (await status.text()) === '当前为计划示例', 'plan committed')
  const samples = await mini.evaluate(() => {
    const app = getApp()
    clearInterval(app.__liftRevealProbe)
    return app.__liftRevealSamples
  })
  const maskSeen = samples.length > 0
  assert.ok(maskSeen, 'Circular window was not observed during the transition')
  assert.equal(await page.$('.reveal-window'), null)
  await mini.screenshot({ path: '.backups/tencent-trial/circle-weixin-plan.png' })
  await tabs[0].tap()
  await until(async () => (await status.text()) === '当前为训练示例', 'home committed')
  await toggle.tap()
  await tabs[1].tap()
  await until(async () => (await status.text()) === '当前为计划示例', 'reduced motion committed')
  assert.equal(await page.$('.reveal-window'), null)
  assert.deepEqual(errors, [])
  const result = {
    platform: 'WeChat DevTools simulator',
    maskSeen,
    sampledWidths: samples.map((sample) => sample.width),
    capsuleBottom: capsule.bottom,
    motionSwitchTop: togglePosition.top,
    transitions: ['home -> plan', 'plan -> home', 'motion off -> plan'],
    errors
  }
  await writeFile(
    '.backups/tencent-trial/circle-weixin-proof.json',
    JSON.stringify(result, null, 2)
  )
  console.log(JSON.stringify(result))
} finally {
  await mini
    .evaluate(() => {
      const app = getApp()
      clearInterval(app.__liftRevealProbe)
      delete app.__liftRevealProbe
      delete app.__liftRevealSamples
    })
    .catch(() => {})
  await mini.disconnect()
}
