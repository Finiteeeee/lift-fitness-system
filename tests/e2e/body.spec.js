import { test, expect } from '@playwright/test'
test('body measurements save, recover from failure, edit nullable fields and render actual history', async ({
  page
}, info) => {
  const user = { id: 7, username: '身体数据验收', role: 'MEMBER', status: 1 }
  let records = [],
    fail = false,
    calls = 0
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/login') data = { accessToken: 'test-body', user }
    else if (path === '/api/auth/me') data = user
    else if (path === '/api/push/unread-count') data = 0
    else if (path === '/api/stats/me')
      data = { trainingDays: 0, completedSessions: 0, totalVolume: 0, legacyRecords: 0, trend: [] }
    else if (path === '/api/body') data = { latest: records.at(-1) || null, records, days: 90 }
    else if (path === '/api/body/save') {
      calls++
      if (fail) {
        fail = false
        await route.fulfill({ status: 500, json: { code: 500, msg: '保存暂时失败' } })
        return
      }
      const value = route.request().postDataJSON()
      expect(value).not.toHaveProperty('userId')
      const index = records.findIndex((r) => r.measuredOn === value.measuredOn)
      if (index >= 0) {
        expect(value.version).toBe(records[index].version)
        records[index] = { ...value, id: 1, version: value.version + 1 }
      } else records.push({ ...value, id: 1, version: 1 })
      data = records.at(-1)
    } else throw Error('Unexpected ' + path)
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill('身体数据验收')
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toBeVisible()
  await page.locator('.body-entry').click()
  await expect(page.locator('.body-latest')).toHaveText('暂无测量')
  await page.locator('.body-save').click()
  await expect(page.locator('.body-error')).toContainText('请检查体重')
  expect(calls).toBe(0)
  await page.locator('.body-weight input').fill('72.5')
  await page.locator('.body-bodyFat input').fill('18.2')
  fail = true
  await page.locator('.body-save').click()
  await expect(page.locator('.body-error')).toContainText('保存暂时失败')
  await expect(page.locator('.body-weight input')).toHaveValue('72.5')
  await page.locator('.body-save').click()
  await expect(page.locator('.body-row')).toHaveCount(1)
  await expect(page.locator('.body-latest')).toHaveText('72.5 kg')
  await page.locator('.body-row .secondary-button').click()
  await page.locator('.body-weight input').fill('71.25')
  await page.locator('.body-bodyFat input').fill('')
  await page.locator('.body-save').click()
  await expect(page.locator('.body-latest')).toHaveText('71.25 kg')
  expect(records[0].bodyFat).toBeNull()
  expect(records[0].waist).toBeNull()
  await expect(page.locator('.body-row')).toHaveCount(1)
  await expect(page.locator('.body-trend-point')).toHaveCount(1)
  await page.locator('.body-periods .secondary-button').first().click()
  await expect(page.locator('.body-periods .secondary-button').first()).toHaveClass(/selected/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.screenshot({ path: info.outputPath('body-dashboard.png'), fullPage: true })
  expect(errors).toEqual([])
})
