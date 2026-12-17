import { chromium, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { dir, secrets } from './interview-demo.mjs'
const state = JSON.parse(readFileSync(resolve(dir, 'state.json'), 'utf8').replace(/^\uFEFF/, ''))
const base = state.publicUrl
const browser = await chromium.launch()
const errors = []
try {
  for (const role of ['coach', 'admin']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await context.newPage()
    page.on('pageerror', (error) => errors.push(error.message))
    page.setDefaultTimeout(45000)
    await page.goto(base + '/#/login')
    const account = secrets().accounts[role]
    await page.getByPlaceholder('请输入账号').fill(account.username)
    await page.getByPlaceholder('请输入密码').fill(account.password)
    await page.getByRole('button', { name: '登录工作台' }).click()
    if (role === 'coach') {
      await expect(page.getByRole('heading', { name: '今天需要跟进' })).toBeVisible()
      await expect(page.locator('.summary-strip strong').first()).toHaveText('2')
      await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
      await expect(page.locator('.el-alert--error:visible')).toHaveCount(0)
      await page.screenshot({ path: resolve(dir, 'coach-dashboard.png'), fullPage: true })
      await page.goto(base + '/#/push?memberId=' + state.demoMemberId)
      await expect(page.getByRole('button', { name: '获取算法建议' })).toBeEnabled()
      await page.getByRole('button', { name: '获取算法建议' }).click()
      await expect(page.getByText('查看每个动作的匹配分与理由')).toBeVisible()
      await expect(page.locator('.el-table__body tbody tr').first()).toBeVisible()
      await expect(page.locator('.el-button.is-loading')).toHaveCount(0)
      await page.screenshot({ path: resolve(dir, 'coach-recommendation.png'), fullPage: true })
    } else {
      await expect(page.getByRole('heading', { name: '账号与教练绑定' })).toBeVisible()
      await expect(
        page.getByText(secrets().accounts.member.username, { exact: true }).first()
      ).toBeVisible()
      await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
      await page.screenshot({ path: resolve(dir, 'admin-bindings.png'), fullPage: true })
    }
    console.log('PASS public production UI: ' + role)
    await context.close()
  }
  expect(errors).toEqual([])
} finally {
  await browser.close()
}
