import { test, expect } from '@playwright/test'
test('coach reads real measurements, retries errors and switches periods', async ({
  page
}, info) => {
  const user = { id: 9, username: '身体教练', role: 'COACH', gymId: 1, status: 1 }
  const row = {
    id: 1,
    measuredOn: '2026-11-01',
    weight: 72.5,
    bodyFat: 17,
    waist: 81,
    version: 1
  }
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  let emptyFat = false
  let fail = true,
    requests = []
  await page.addInitScript((v) => sessionStorage.setItem('lift.coach.session', JSON.stringify(v)), {
    accessToken: 'body-test',
    user
  })
  await page.route('http://127.0.0.1:5182/api/**', async (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname
    let data
    if (path === '/api/auth/me') data = user
    else if (path === '/api/coach/member/7')
      data = { profile: { id: 7, username: '身体会员', status: 1 }, records: [] }
    else if (path.endsWith('/workouts')) data = { items: [], total: 0, page: 1, pageSize: 10 }
    else if (path.endsWith('/body')) {
      requests.push(url.searchParams.get('days'))
      if (fail) {
        fail = false
        await route.fulfill({ status: 500, json: { code: 500, msg: '测量读取失败，请重试' } })
        return
      }
      data = {
        latest: row,
        records: [
          { ...row, measuredOn: '2026-10-21', weight: 73, bodyFat: 18, waist: 82 },
          { ...row, measuredOn: '2026-10-25', weight: 72.8, bodyFat: null, waist: null },
          row
        ],
        days: Number(url.searchParams.get('days'))
      }
    } else throw Error('Unexpected ' + path)
    if (emptyFat && path.endsWith('/body'))
      data.records = data.records.map((r) => ({ ...r, bodyFat: null }))
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/member/7')
  await page.getByRole('button', { name: '查看身体数据' }).click()
  await expect(page.locator('.body-history')).toContainText('测量读取失败')
  await page.getByRole('button', { name: '查看身体数据' }).click()
  await expect(page.locator('.body-history')).toContainText('最新体重 72.5 kg')
  await expect(page.locator('.body-history canvas')).toBeVisible()
  await page.locator('.body-metrics .el-radio-button').filter({ hasText: '体脂率' }).click()
  await expect(page.locator('.body-history .body-latest')).toContainText('17 %')
  await expect(page.locator('.body-change')).toContainText('-1.00 个百分点')
  await page.locator('.body-metrics .el-radio-button').filter({ hasText: '腰围' }).click()
  await expect(page.locator('.body-history .body-latest')).toContainText('81 cm')
  await expect(page.locator('.body-change')).toContainText('-1.00 cm')

  await page.locator('.body-history .el-radio-button').filter({ hasText: '365天' }).click()
  await expect.poll(() => requests.at(-1)).toBe('365')
  await expect(page.locator('.body-history .el-table')).toContainText('—')
  await page.locator('.body-history').scrollIntoViewIfNeeded()
  await page.screenshot({ path: info.outputPath('coach-body.png'), fullPage: true })
  emptyFat = true
  await page.locator('.body-metrics .el-radio-button').filter({ hasText: '体脂率' }).click()
  await page.getByRole('button', { name: '刷新身体数据' }).click()
  await expect(page.locator('.body-history .body-latest')).toContainText('暂无体脂率测量')
  await expect(page.locator('.body-change')).toContainText('至少两次有效测量')
  await expect(page.locator('.body-chart--empty')).toHaveCSS('height', '40px')
  expect(errors).toEqual([])
})
