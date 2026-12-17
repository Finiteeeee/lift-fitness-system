import { test, expect } from '@playwright/test'
import { profileOptions } from '../fixtures/profile-options.js'

test('member statistics use real payloads and profile edits feed the recommendation inputs', async ({
  page
}, testInfo) => {
  const user = {
    id: 7,
    username: '统计验收会员',
    role: 'MEMBER',
    gymId: 1,
    goal: '增肌',
    activePlanId: null
  }
  const trend = Array.from({ length: 7 }, (_, i) => ({
    date: `2026-10-${20 + i}`,
    volume: i === 6 ? 1920 : i === 0 ? 0.5 : 0,
    sessions: i === 6 ? 2 : i === 0 ? 1 : 0
  }))
  let profile = {
    goal: '增肌',
    fitnessLevel: 'INTERMEDIATE',
    weeklyTrainingDays: 3,
    availableEquipment: '哑铃',
    trainingLimitations: '无'
  }
  let statsCalls = 0
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/login') data = { accessToken: 'stats-token', user }
    else if (path === '/api/auth/me') data = user
    else if (path === '/api/push/unread-count') data = 0
    else if (path === '/api/stats/me') {
      statsCalls++
      if (statsCalls === 2) {
        await route.fulfill({ status: 500, json: { code: 500, msg: '统计暂不可用' } })
        return
      }
      data = { trainingDays: 2, completedSessions: 3, totalVolume: 2560, legacyRecords: 4, trend }
    } else if (path === '/api/profile/options') data = profileOptions
    else if (path === '/api/profile') {
      if (route.request().method() === 'POST') profile = route.request().postDataJSON()
      data = profile
    } else throw new Error(`Unexpected endpoint ${path}`)
    await route.fulfill({ json: { code: 200, msg: '成功', data } })
  })
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(user.username)
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.stat-value').nth(0)).toHaveText('2')
  await expect(page.locator('.stat-value').nth(1)).toHaveText('3')
  await expect(page.locator('.trend-column')).toHaveCount(7)
  await expect(page.locator('.trend-value').first()).toHaveText('1')
  expect(
    await page
      .locator('.trend-bar')
      .last()
      .evaluate((el) => el.style.height)
  ).toBe('100%')
  expect((await page.locator('.trend-bar').last().boundingBox()).height).toBeGreaterThan(90)
  await expect(page.locator('.stats-card')).toContainText('另有 4 条旧动作记录')
  await page.locator('.refresh-stats').click()
  await expect(page.locator('.stats-card')).toContainText('统计暂不可用，点击重试')
  await page.getByText('统计暂不可用，点击重试').click()
  await expect(page.locator('.trend-column')).toHaveCount(7)
  await page.screenshot({ path: testInfo.outputPath('member-stats.png'), fullPage: true })
  await page.locator('.status-card').click()
  await expect(page.locator('.equipment-chip').filter({ hasText: /^哑铃$/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await page
    .locator('.equipment-chip')
    .filter({ hasText: /^训练凳$/ })
    .click()
  await page.locator('.days-select').click()
  await page
    .locator('.sheet-option')
    .filter({ hasText: /^4 天$/ })
    .click()
  await page.locator('.app-dock .primary-button').click()
  await expect(page).toHaveURL(/pages\/mine\/index/)
  expect(profile.availableEquipment).toBe('哑铃、训练凳')
  expect(profile.weeklyTrainingDays).toBe(4)
})
