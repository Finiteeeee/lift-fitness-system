// Run after preview/compile, with CLI auto on an isolated automation port.
// Read-only navigation checks; login prompts are cancelled without changing credentials.
import automator from 'miniprogram-automator'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
const port = Number(process.env.LIFT_WEIXIN_AUTOMATION_PORT || 9427)
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535)
const mini = await automator.connect({ wsEndpoint: `ws://127.0.0.1:${port}` })
const errors = []
mini.on('exception', (error) => errors.push(String(error.message || error)))
async function until(probe, label) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await probe()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw Error('Timed out: ' + label)
}
try {
  const page = await mini.currentPage()
  assert.equal(page?.path, 'pages/index/index', 'Open the ordinary production home entry first')
  const host = await page.$('#member-shell')
  assert.ok(host, 'Missing shared member host')
  const navigation = await host.$('#member-navigation')
  assert.ok(navigation, 'Missing stable navigation')
  const buttons = await navigation.$$('.app-tabbar__item')
  assert.equal(buttons.length, 4)
  await mini.mockWxMethod('showModal', { confirm: false, cancel: true, errMsg: 'showModal:ok' })
  await mini.evaluate(() => {
    const app = getApp()
    const host = getCurrentPages().at(-1).selectComponent('#member-shell')
    app.__liftTabsSamples = []
    app.__liftTabsProbe = setInterval(() => {
      host
        .createSelectorQuery()
        .select('.member-tab-window.is-revealing')
        .boundingClientRect((rect) => {
          if (rect) app.__liftTabsSamples.push({ width: rect.width, id: rect.id })
        })
        .exec()
    }, 32)
  })
  const labels = ['训练', '计划', '动作库', '我的']
  const dockPositions = []
  for (const index of [1, 2, 3, 0, 2, 0, 3, 1, 0]) {
    await buttons[index].tap()
    await until(
      async () =>
        (await buttons[index].attribute('class')).includes('is-active') &&
        !(await host.$('.is-revealing')),
      labels[index]
    )
    assert.equal(
      (await mini.currentPage()).path,
      page.path,
      'A tab click unexpectedly replaced the route'
    )
    if (index === 0) {
      const training = await host.$('#home-training-dock')
      assert.ok(training, 'Missing stable training action')
      const dock = await training.$('.start-button')
      const nav = await navigation.$('.app-tabbar')
      const offset = await dock.offset(),
        size = await dock.size(),
        navOffset = await nav.offset()
      const rect = {
        top: Number(offset.top),
        left: Number(offset.left),
        height: Number(size.height),
        navTop: Number(navOffset.top)
      }
      assert.ok(rect.top + rect.height <= rect.navTop - 8, 'Training action overlaps navigation')
      if (dockPositions.length)
        assert.ok(
          Math.abs(rect.top - dockPositions[0].top) < 1,
          'Training action drifted after switching'
        )
      dockPositions.push(rect)
    }
    await mini.screenshot({ path: `.backups/tencent-trial/member-tabs-weixin-${index}.png` })
  }
  const widths = await mini.evaluate(() => {
    const app = getApp()
    clearInterval(app.__liftTabsProbe)
    return app.__liftTabsSamples
  })
  assert.ok(widths.length > 0, 'No native circular reveal frames were observed')
  assert.ok(
    widths.some((sample) => sample.id === 'member-window-plan'),
    'The IDE is not running the final member-window bundle'
  )
  assert.deepEqual(errors, [])
  const result = {
    platform: 'WeChat DevTools simulator',
    route: page.path,
    labels,
    widths,
    dockPositions,
    errors
  }
  await writeFile(
    '.backups/tencent-trial/member-tabs-weixin-proof.json',
    JSON.stringify(result, null, 2)
  )
  console.log(JSON.stringify(result))
} finally {
  await mini.restoreWxMethod('showModal').catch(() => {})
  await mini
    .evaluate(() => {
      const app = getApp()
      clearInterval(app.__liftTabsProbe)
      delete app.__liftTabsProbe
      delete app.__liftTabsSamples
    })
    .catch(() => {})
  await mini.disconnect()
}
