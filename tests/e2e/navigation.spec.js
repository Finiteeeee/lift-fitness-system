import { test, expect } from '@playwright/test'

test('member tabs share a viewport, retain filters, handle the latest tap and restore on refresh', async ({
  page
}) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('http://localhost:8080/api/action/list', (route) =>
    route.fulfill({ json: { code: 200, data: [] } })
  )
  await page.goto('/#/pages/mine/index')
  await expect(page.locator('.app-tabbar')).toBeVisible()
  // Keep the CSS phase open while injecting child transition events; the JS
  // fallback still uses its real production deadline under Playwright's clock.
  await page.addStyleTag({
    content: '.member-tab-window.is-revealing { transition-duration: 10s !important; }'
  })
  await page.clock.install({ time: new Date('2026-11-18T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-11-18T01:00:00Z'))
  await page.locator('.app-tabbar__item').filter({ hasText: '动作库' }).click()
  await expect(page.locator('.member-tab-window.is-revealing')).toHaveCount(1)
  await expect(page.locator('.mine-page')).toHaveCount(1)
  await expect(page.locator('.action-page')).toHaveCount(1)
  await page.clock.runFor(50)
  await expect
    .poll(() =>
      page
        .locator('.member-tab-window.is-revealing')
        .evaluate((node) => parseFloat(node.style.width))
    )
    .toBeGreaterThan(500)
  await page
    .locator('.mine-page .nickname')
    .dispatchEvent('transitionend', { propertyName: 'opacity' })
  await page
    .locator('.action-page .search-box')
    .dispatchEvent('transitionend', { propertyName: 'width' })
  await expect(page.locator('.member-tab-window.is-revealing')).toHaveCount(1)
  await page.clock.runFor(700)
  await expect(page.locator('.member-tabs--switching')).toHaveCount(0)
  await expect(page.locator('.mine-page')).toHaveCount(0)
  await expect(page).toHaveURL(/pages\/mine\/index\?tab=action$/)
  await page.locator('.search-input input').fill('卧推')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.app-tabbar__item').filter({ hasText: '我的' }).click()
  await expect(page.locator('.member-tab-window.is-revealing')).toHaveCount(0)
  await page.locator('.app-tabbar__item').filter({ hasText: '动作库' }).click()
  await expect(page.locator('.search-input input')).toHaveValue('卧推')
  await page.reload()
  await expect(page.locator('.action-page')).toBeVisible()
  await expect(page.locator('.member-tabs--switching')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.locator('.app-tabbar').evaluate((nav) => {
    const buttons = nav.querySelectorAll('.app-tabbar__item')
    for (const index of [0, 2, 3])
      buttons[index].dispatchEvent(
        new MouseEvent('click', { bubbles: true, clientX: 240, clientY: 780 })
      )
  })
  await page.clock.runFor(700)
  await page.clock.runFor(700)
  await expect(page.locator('.app-tabbar__item.is-active')).toHaveText('我的')
  await expect(page.locator('.mine-page')).toBeVisible()
  await expect(page.locator('.member-tabs--switching')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('login return is keyboard accessible, compact and routes to mine', async ({ page }, info) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/pages/login/login')
  const back = page.getByRole('button', { name: '返回我的', exact: true })
  await expect(back).toBeVisible()
  const box = await back.boundingBox()
  expect(box.height).toBeGreaterThanOrEqual(44)
  expect(box.width).toBeLessThan(180)
  await expect(back).toHaveCSS('border-top-width', '1px')
  await expect(back).toHaveCSS('backdrop-filter', 'blur(16px)')
  await expect(back.locator('.app-back-button__arrow')).toHaveCount(1)
  await back.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/pages\/mine\/index/)
  expect(errors).toEqual([])
  await page.goto('/#/pages/login/login')
  await page.screenshot({ path: info.outputPath('login-return.png'), fullPage: true })
  await back.focus()
  await page.keyboard.press('Space')
  await expect(page).toHaveURL(/pages\/mine\/index/)
  expect(errors).toEqual([])
})
