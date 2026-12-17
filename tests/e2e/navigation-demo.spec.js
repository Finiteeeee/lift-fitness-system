import { test, expect } from '@playwright/test'

test('same-page reveal keeps old content underneath stationary new content and commits after expansion', async ({
  page
}, info) => {
  await page.goto('/#/pages/lab/navigation')
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('今日训练')
  // Slow only this screenshot's CSS clock so a busy worker cannot miss the production transition.
  await page.addStyleTag({ content: '.reveal-window { transition-duration: 10s !important; }' })
  await page.clock.install({ time: new Date('2026-11-18T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-11-18T01:00:00Z'))
  await page.getByRole('button', { name: '计划', exact: true }).click()
  await expect(page.locator('.incoming-scene .demo-scene__title')).toHaveText('训练计划')
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('今日训练')
  // Pause the real CSS transition at its midpoint to inspect both live layers.
  await expect
    .poll(() => page.locator('.reveal-window').evaluate((node) => node.getAnimations().length))
    .toBeGreaterThan(0)
  await page.locator('.reveal-window').evaluate((node) => {
    for (const animation of node.getAnimations()) {
      animation.pause()
      animation.currentTime = Number(animation.effect.getTiming().duration) / 2
    }
  })
  const oldTitle = await page.locator('.base-scene .demo-scene__title').boundingBox()
  const newTitle = await page.locator('.incoming-scene .demo-scene__title').boundingBox()
  expect(Math.abs(oldTitle.x - newTitle.x)).toBeLessThan(2)
  expect(Math.abs(oldTitle.y - newTitle.y)).toBeLessThan(2)
  await page.screenshot({ path: info.outputPath('circle-midpoint.png') })
  await page.clock.runFor(700)
  await expect(page.locator('.reveal-window')).toHaveCount(0)
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('训练计划')
  await expect(page.locator('.demo-tab.is-selected')).toHaveText('计划')
  await expect(page).toHaveURL(/pages\/lab\/navigation$/)
  await page.getByRole('button', { name: '训练', exact: true }).click()
  await page.clock.runFor(700)
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('今日训练')
})

test('last tap wins during expansion and reduced motion switches immediately without a mask', async ({
  page
}) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/#/pages/lab/navigation')
  await page.clock.install({ time: new Date('2026-11-18T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-11-18T01:00:00Z'))
  await page.getByRole('button', { name: '计划', exact: true }).click()
  await page.getByRole('button', { name: '训练', exact: true }).click()
  await page.clock.runFor(700)
  await page.clock.runFor(700)
  await expect(page.locator('.reveal-window')).toHaveCount(0)
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('今日训练')
  await page.getByRole('switch', { name: '减少动态效果' }).click()
  await page.getByRole('button', { name: '计划', exact: true }).click()
  await expect(page.locator('.reveal-window')).toHaveCount(0)
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('训练计划')
  await page.getByRole('switch', { name: '减少动态效果' }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: '训练', exact: true }).click()
  await expect(page.locator('.reveal-window')).toHaveCount(0)
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('今日训练')
  await page.getByRole('button', { name: '计划', exact: true }).press('Enter')
  await expect(page.locator('.reveal-window')).toHaveCount(0)
  await expect(page.locator('.base-scene .demo-scene__title')).toHaveText('训练计划')
  expect(errors).toEqual([])
})
