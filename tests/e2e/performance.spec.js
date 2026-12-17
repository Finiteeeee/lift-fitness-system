import { test, expect } from '@playwright/test'
const user = { id: 7, username: '成绩会员', role: 'MEMBER', status: 1 }
const point = {
  sessionId: 2,
  completedAt: '2026-11-01T12:00:00',
  weight: 60,
  reps: 10,
  durationSeconds: null,
  completedSets: 3
}
const data = {
  latest: point,
  previous: { ...point, sessionId: 1, reps: 8, completedAt: '2026-10-28T12:00:00' },
  best: { ...point, weight: 65, reps: 6 },
  history: [point]
}
test('member action performance shows real paired load and reps, retries and avoids volume metrics', async ({
  page
}, info) => {
  let fail = true
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let value
    if (path === '/api/auth/login') value = { accessToken: 'performance-test', user }
    else if (path === '/api/auth/me') value = user
    else if (path === '/api/stats/me')
      value = {
        trainingDays: 2,
        completedSessions: 3,
        totalVolume: 2000,
        trend: [],
        legacyRecords: 0
      }
    else if (path === '/api/push/unread-count') value = 0
    else if (path === '/api/stats/actions')
      value = [{ actionId: 1, name: '杠铃卧推', mode: 'WEIGHT_REPS' }]
    else if (path === '/api/stats/action/1') {
      if (fail) {
        fail = false
        await route.fulfill({ status: 500, json: { msg: '成绩暂不可用' } })
        return
      }
      value = data
    } else throw Error(path)
    await route.fulfill({ json: { code: 200, data: value } })
  })
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(user.username)
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toBeVisible()
  await expect(page.locator('.stat-label')).not.toContainText(['容量'])
  await page.locator('.performance-entry').click()
  await expect(page.locator('.performance-error')).toContainText('成绩暂不可用')
  await page.getByText('重新加载', { exact: true }).click()
  await expect(page.locator('.performance-result')).toHaveText('60 kg × 10 次')
  await expect(page.locator('.performance-comparison')).toContainText(
    '相同重量下，次数较上次 +2 次'
  )
  await expect(page.locator('.performance-best')).toContainText('65 kg × 6 次')
  await expect(page.locator('.performance-bar')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.locator('.performance-best').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('action-performance.png') })
  expect(errors).toEqual([])
})
