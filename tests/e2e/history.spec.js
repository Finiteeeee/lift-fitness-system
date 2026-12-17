import { test, expect } from '@playwright/test'
const user = { id: 7, username: '历史验收会员', role: 'MEMBER', gymId: 1, goal: '增肌' }
const items = Array.from({ length: 12 }, (_, i) => ({
  id: 101 + i,
  planId: 42,
  planName: '力量训练 ' + (i + 1),
  startedAt: '2026-10-26T10:00:00',
  completedAt: '2026-10-26T11:00:00',
  actionCount: 1,
  totalVolume: 1440,
  snapshotAvailable: i !== 11
}))
async function setup(page, { empty = false } = {}) {
  const state = { firstFail: !empty, moreFail: true, detailCalls: 0, denied: false }
  await page.route('http://localhost:8080/api/**', async (route) => {
    const url = new URL(route.request().url())
    let data
    if (url.pathname === '/api/auth/login') data = { accessToken: 'history-test', user }
    else if (url.pathname === '/api/auth/me') data = user
    else if (url.pathname === '/api/stats/me')
      data = {
        trainingDays: 1,
        completedSessions: 12,
        totalVolume: 17280,
        legacyRecords: 2,
        trend: []
      }
    else if (url.pathname === '/api/push/unread-count') data = 0
    else if (url.pathname === '/api/workout/history') {
      const next = Number(url.searchParams.get('page'))
      if ((next === 1 && state.firstFail) || (next === 2 && state.moreFail)) {
        state.firstFail = false
        if (next === 2) state.moreFail = false
        await route.fulfill({ status: 500, json: { code: 500, msg: '历史读取暂时失败' } })
        return
      }
      data = {
        items: empty ? [] : items.slice((next - 1) * 10, next * 10),
        total: empty ? 0 : 12,
        page: next,
        pageSize: 10
      }
    } else if (url.pathname.startsWith('/api/workout/detail/')) {
      state.detailCalls++
      if (state.denied) {
        await route.fulfill({ status: 403, json: { code: 403, msg: '无法查看该训练场次' } })
        return
      }
      const session = items.find((item) => item.id === Number(url.pathname.split('/').pop()))
      data = {
        session,
        records: [
          {
            actionId: 1,
            actionName: '卧推',
            targetMuscle: '胸部',
            equipment: '杠铃',
            weight: 60,
            reps: 8,
            sets: 3,
            volume: 1440,
            plannedSets: session.snapshotAvailable ? 4 : null,
            plannedReps: session.snapshotAvailable ? 8 : null
          }
        ]
      }
    } else throw Error('Unexpected request ' + url.pathname)
    await route.fulfill({ json: { code: 200, data } })
  })
  return state
}
async function login(page) {
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(user.username)
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page).toHaveURL(/pages\/mine\/index/)
}

test('member history retries pagination without losing rows and shows actual versus planned training', async ({
  page
}, testInfo) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await setup(page)
  await login(page)
  await page.locator('.history-entry').click()
  await expect(page.locator('.history-message')).toContainText('历史读取暂时失败')
  await page.locator('.history-retry').click()
  await expect(page.locator('.history-back')).toHaveCSS('border-top-width', '1px')
  expect((await page.locator('.history-back').boundingBox()).height).toBeGreaterThanOrEqual(44)
  await expect(page.locator('.history-card')).toHaveCount(10)
  await expect(page.locator('.page-subtitle')).toHaveText('已完成 12 场训练')
  await page.locator('.history-more').click()
  await expect(page.locator('.history-card')).toHaveCount(10)
  await expect(page.locator('.history-message')).toContainText('历史读取暂时失败')
  await page.locator('.history-retry').click()
  await expect(page.locator('.history-card')).toHaveCount(12)
  await page.locator('.history-card').first().click()
  await expect(page.locator('.history-back')).toHaveCSS('border-top-width', '1px')
  expect((await page.locator('.history-back').boundingBox()).height).toBeGreaterThanOrEqual(44)
  await expect(page.locator('.record-name')).toHaveText('卧推')
  await expect(page.locator('.record-value')).toHaveText(['60', '3', '8'])
  await expect(page.locator('.record-footer')).toContainText('开始时计划 4组 × 8次')
  await expect(page.locator('.summary-value')).toHaveText(['1', '1,440'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true
  )
  await page.screenshot({ path: testInfo.outputPath('history-detail.png'), fullPage: true })
  await page.locator('.history-back').click()
  await expect(page.locator('.history-card')).toHaveCount(10)
  await page.locator('.history-more').click()
  await expect(page.locator('.history-card')).toHaveCount(12)
  await page.locator('.history-card').last().click()
  await expect(page.locator('.history-legacy-note')).toContainText('仅保留了实际记录')
  await expect(page.locator('.record-footer')).not.toContainText('开始时计划')
  expect(errors).toEqual([])
})

test('history empty, invalid identifier and forbidden detail states never invent a session', async ({
  page
}) => {
  const state = await setup(page, { empty: true })
  await page.goto('/#/pages/history/index')
  await expect(page).toHaveURL(/pages\/login\/login/)
  await login(page)
  await page.locator('.history-entry').click()
  await expect(page.locator('.empty-title')).toHaveText('还没有完成的训练')
  await page.goto('/#/pages/history/detail?sessionId=invalid')
  await expect(page.locator('.history-message')).toContainText('训练场次无效')
  await expect(page.locator('.history-retry')).toHaveCount(0)
  expect(state.detailCalls).toBe(0)
  state.denied = true
  await page.goto('/#/pages/history/index')
  await expect(page.locator('.empty-title')).toBeVisible()
  await page.goto('/#/pages/history/detail?sessionId=101')
  await page.reload() // A fresh deep link runs UniApp onLoad with the new query.
  await expect(page.locator('.history-message')).toContainText('无法查看该训练场次')
  await expect(page.locator('.history-record')).toHaveCount(0)
})
