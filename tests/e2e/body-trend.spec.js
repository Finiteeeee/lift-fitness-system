import { test, expect } from '@playwright/test'
const rows = [
  { id: 1, measuredOn: '2026-10-01', weight: 73, bodyFat: 20, waist: 82, version: 1 },
  { id: 2, measuredOn: '2026-10-08', weight: 72.5, bodyFat: null, waist: null, version: 1 },
  { id: 3, measuredOn: '2026-10-11', weight: 72, bodyFat: 18.5, waist: 80, version: 1 }
]
test('member switches three true-date line metrics without filling gaps or inventing a change', async ({
  page
}, info) => {
  const user = { id: 7, username: '趋势验收', role: 'MEMBER', status: 1 }
  let empty = false
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/login') data = { accessToken: 'trend-test', user }
    else if (path === '/api/auth/me') data = user
    else if (path === '/api/stats/me')
      data = { trainingDays: 0, completedSessions: 0, totalVolume: 0, legacyRecords: 0, trend: [] }
    else if (path === '/api/push/unread-count') data = 0
    else if (path === '/api/body') data = { latest: rows[2], records: empty ? [] : rows, days: 90 }
    else throw Error(path)
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(user.username)
  await page.locator('.field-input input').nth(1).fill('trend-password')
  await page.locator('.submit-button').click()
  await page.locator('.body-entry').click()
  await expect(page.locator('.body-trend-point')).toHaveCount(3)
  await expect(page.locator('.body-trend-line')).toHaveCount(2)
  await expect(page.locator('.body-change')).toContainText('-1.00 kg')
  await page.locator('.body-metric').filter({ hasText: '体脂率' }).click()
  await expect(page.locator('.body-latest')).toHaveText('18.5 %')
  await expect(page.locator('.body-change')).toContainText('-1.50 个百分点')
  await expect(page.locator('.body-trend-point')).toHaveCount(2)
  await expect(page.locator('.body-trend-line')).toHaveCount(0)
  await page.locator('.body-metric').filter({ hasText: '腰围' }).click()
  await expect(page.locator('.body-latest')).toHaveText('80 cm')
  await expect(page.locator('.body-change')).toContainText('-2.00 cm')
  await expect(page.locator('.line-scale')).toContainText('已缩放')
  await page.locator('.body-trend-point').last().scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('body-multi-trend.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  empty = true
  await page.locator('.body-heading .secondary-button').click()
  await expect(page.locator('.body-latest')).toHaveText('暂无测量')
  await expect(page.locator('.body-trend-point')).toHaveCount(0)
  await expect(page.locator('.body-change')).toContainText('至少两次')
})
