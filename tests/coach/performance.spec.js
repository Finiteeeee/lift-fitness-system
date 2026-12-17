import { test, expect } from '@playwright/test'
test('coach retries member performance and renders actual paired load and rep comparison', async ({
  page
}, info) => {
  const user = { id: 9, role: 'COACH', gymId: 1, username: '成绩教练' }
  await page.addInitScript((v) => sessionStorage.setItem('lift.coach.session', JSON.stringify(v)), {
    accessToken: 'performance-test',
    user
  })
  let fail = true
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('http://127.0.0.1:5182/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let value
    if (path === '/api/auth/me') value = user
    else if (path === '/api/coach/member/7')
      value = { profile: { id: 7, username: '成绩会员' }, records: [] }
    else if (path.endsWith('/workouts')) value = { items: [], total: 0, page: 1, pageSize: 10 }
    else if (path.endsWith('/performance'))
      value = [{ actionId: 1, name: '杠铃卧推', mode: 'WEIGHT_REPS' }]
    else if (path.endsWith('/performance/1')) {
      if (fail) {
        fail = false
        await route.fulfill({ status: 500, json: { msg: '成绩读取失败' } })
        return
      }
      const p = {
        sessionId: 1,
        completedAt: '2026-11-01T12:00:00',
        weight: 60,
        reps: 10,
        completedSets: 3
      }
      value = { latest: p, previous: { ...p, reps: 8 }, best: p, history: [p] }
    } else throw Error(path)
    await route.fulfill({ json: { code: 200, data: value } })
  })
  await page.goto('/#/member/7')
  await page.getByRole('button', { name: '查看 / 刷新成绩' }).click()
  await expect(page.locator('.action-performance')).toContainText('成绩读取失败')
  await page.getByRole('button', { name: '查看 / 刷新成绩' }).click()
  await expect(page.locator('.performance-current')).toContainText('60 kg × 10 次')
  await expect(page.locator('.performance-comparison')).toContainText('+2 次')
  await expect(page.locator('.action-performance .el-table')).toContainText('3')
  await page.locator('.action-performance').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('coach-action-performance.png') })
  expect(errors).toEqual([])
})
