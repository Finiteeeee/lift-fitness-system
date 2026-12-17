import { test, expect } from '@playwright/test'
test('coach opens a member session, retries errors and ignores a late response after switching members', async ({
  page
}, testInfo) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (msg) => {
    if (/Failed to resolve component|Unhandled error/.test(msg.text())) errors.push(msg.text())
  })
  const user = { id: 9, username: '历史教练', role: 'COACH', gymId: 1, status: 1 }
  const session = {
    id: 101,
    planId: 42,
    planName: '教练历史训练',
    startedAt: '2026-10-26T10:00:00',
    completedAt: '2026-10-26T11:00:00',
    actionCount: 1,
    totalVolume: 1440,
    snapshotAvailable: true
  }
  let fail = true,
    release
  await page.addInitScript(
    (value) => sessionStorage.setItem('lift.coach.session', JSON.stringify(value)),
    { accessToken: 'test-token', user }
  )
  await page.route('http://127.0.0.1:5182/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/me') data = user
    else if (/\/api\/coach\/member\/\d+$/.test(path))
      data = {
        profile: { id: Number(path.split('/').pop()), username: '历史会员', status: 1 },
        records: []
      }
    else if (path.endsWith('/workouts')) {
      if (fail) {
        fail = false
        await route.fulfill({ status: 500, json: { code: 500, msg: '历史暂时不可用' } })
        return
      }
      data = {
        items: path.includes('/7/') ? [session] : [],
        total: path.includes('/7/') ? 1 : 0,
        page: 1,
        pageSize: 10
      }
    } else if (path.endsWith('/workout/101'))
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
            plannedSets: 4,
            plannedReps: 8
          }
        ]
      }
    else if (path.endsWith('/workout/102')) {
      await new Promise((resolve) => {
        release = resolve
      })
      data = { session: { ...session, id: 102, planName: '旧会员迟到响应' }, records: [] }
    } else throw Error('Unexpected request ' + path)
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/member/7')
  await expect(page.locator('.history-error')).toContainText('历史暂时不可用')
  await page.getByRole('button', { name: '刷新训练' }).click()
  await expect(page.locator('.workout-history')).toContainText('教练历史训练')
  await page.getByRole('button', { name: '查看训练' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.locator('.workout-drawer')).toContainText('60 kg · 3 组 × 8 次')
  await expect(page.locator('.workout-drawer')).toContainText('开始时计划：4 组 × 8 次')
  await page.screenshot({ path: testInfo.outputPath('coach-history-detail.png'), fullPage: true })
  await page.keyboard.press('Escape')
  await expect(page.locator('.el-drawer')).not.toBeVisible()
  // Switching route destroys the old member component even if its detail request is in flight.
  await page.route('**/api/coach/member/7/workouts*', (route) =>
    route.fulfill({
      json: {
        code: 200,
        data: { items: [{ ...session, id: 102 }], total: 1, page: 1, pageSize: 10 }
      }
    })
  )
  await page.getByRole('button', { name: '刷新训练' }).click()
  await page.getByRole('button', { name: '查看训练' }).click()
  await expect.poll(() => !!release).toBe(true)
  await page.goto('/#/member/8')
  release()
  await expect(page.locator('.el-drawer')).not.toBeVisible()
  await expect(page.locator('.workout-history')).not.toContainText('旧会员迟到响应')
  expect(errors).toEqual([])
})
