import { test, expect } from '@playwright/test'
import { profileOptions } from '../fixtures/profile-options.js'
async function setup(page, profile = {}) {
  const state = {
    profile: {
      goal: '',
      fitnessLevel: '',
      weeklyTrainingDays: null,
      availableEquipment: '',
      trainingLimitations: '',
      ...profile
    },
    failLoad: false,
    failSave: false,
    pauseSave: false,
    releaseSave: null,
    saves: 0
  }
  const user = { id: 7, username: '档案验收', role: 'MEMBER', goal: '增肌', activePlanId: null }
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/login') data = { accessToken: 'profile-token', user }
    else if (path === '/api/auth/me') data = user
    else if (path === '/api/push/unread-count') data = 0
    else if (path === '/api/stats/me')
      data = { trainingDays: 0, completedSessions: 0, totalVolume: 0, legacyRecords: 0, trend: [] }
    else if (path === '/api/profile/options') {
      if (state.failLoad) {
        await route.fulfill({ status: 500, json: { msg: '选项读取失败' } })
        return
      }
      data = profileOptions
    } else if (path === '/api/profile') {
      if (route.request().method() === 'POST') {
        state.saves++
        if (state.failSave) {
          await route.fulfill({ status: 500, json: { msg: '保存暂时失败' } })
          return
        }
        if (state.pauseSave) await new Promise((resolve) => (state.releaseSave = resolve))
        state.profile = route.request().postDataJSON()
      }
      data = state.profile
    } else throw new Error(`Unexpected endpoint ${path}`)
    await route.fulfill({ json: { code: 200, msg: '成功', data } })
  })
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(user.username)
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toBeVisible()
  return state
}
async function open(page) {
  await page.locator('.status-card').click()
  await expect(page.locator('.equipment-chip')).toHaveCount(16)
}
async function choose(page, field, label) {
  await page.locator(`.${field}-select`).click()
  await page.locator('.sheet-option').filter({ hasText: label }).click()
  await expect(page.locator('.select-sheet')).toHaveCount(0)
}
test('new members select a complete profile without typing and a save failure preserves their choices', async ({
  page
}, testInfo) => {
  const state = await setup(page)
  await open(page)
  await expect(page.locator('.profile-page input')).toHaveCount(0)
  await expect(page.locator('.profile-page')).not.toContainText('不自动猜测适合的动作')
  const back = page.getByRole('button', { name: '返回我的', exact: true })
  expect((await back.boundingBox()).height).toBeGreaterThanOrEqual(44)
  expect((await back.boundingBox()).width).toBeLessThan(180)
  await expect(back).toHaveCSS('border-top-width', '1px')
  await page.locator('.goal-select').click()
  await expect(page.locator('.select-sheet')).toHaveCSS('backdrop-filter', 'blur(24px)')
  await expect(page.locator('uni-toast')).not.toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('goal-sheet.png') })
  await page.keyboard.press('Escape')
  await expect(page.locator('.goal-select')).toBeFocused()
  await expect(page.locator('.goal-select')).toHaveText('请选择目标')
  await choose(page, 'goal', /^减脂$/)
  await choose(page, 'level', /^入门$/)
  await choose(page, 'days', /^7 天$/)
  await page.locator('.preset-button').filter({ hasText: '居家哑铃' }).click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.equipment-chip.is-selected')).toHaveCount(2)
  await page.locator('.limitation-none').click()
  state.failSave = true
  await page.locator('.save-profile').click()
  await expect(page.locator('.profile-error')).toHaveText('保存暂时失败')
  await expect(page.locator('.days-select')).toHaveText('7 天')
  await expect(page.locator('.equipment-chip.is-selected')).toHaveCount(2)
  state.failSave = false
  state.pauseSave = true
  await page.locator('.save-profile').click()
  await expect(page.locator('.goal-select')).toHaveAttribute('disabled', 'true')
  await expect(page.locator('.equipment-chip').first()).toHaveAttribute('disabled', 'true')
  await expect.poll(() => !!state.releaseSave).toBe(true)
  await expect(page.getByRole('button', { name: '返回我的', exact: true })).toBeDisabled()
  state.releaseSave()
  await expect(page.locator('.nickname')).toBeVisible()
  expect(state.profile).toEqual({
    goal: '减脂',
    fitnessLevel: 'BEGINNER',
    weeklyTrainingDays: 7,
    availableEquipment: '哑铃、无器械',
    trainingLimitations: '无'
  })
  await open(page)
  await expect(page.locator('.goal-select')).toHaveText('减脂')
  await expect(page.locator('uni-toast')).not.toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('profile-selected.png') })
  await page.locator('.limitation-none').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('profile-bottom.png') })
})
test('legacy text survives normal edits and clearing it always requires confirmation', async ({
  page
}) => {
  const state = await setup(page, {
    goal: '力量',
    fitnessLevel: 'INTERMEDIATE',
    weeklyTrainingDays: 3,
    availableEquipment: '哑铃、弹力带',
    trainingLimitations: '手腕以前不舒服，请先联系我'
  })
  await open(page)
  await expect(page.locator('.legacy-chip')).toContainText('弹力带')
  await expect(page.locator('.profile-textarea textarea')).toHaveValue('手腕以前不舒服，请先联系我')
  await page.locator('.limitation-none').click()
  await page.locator('.uni-modal__btn_default').click()
  await expect(page.locator('.profile-textarea textarea')).toHaveValue('手腕以前不舒服，请先联系我')
  await page.locator('.legacy-chip').click()
  await page.locator('.uni-modal__btn_default').click()
  await choose(page, 'days', /^4 天$/)
  await page.locator('.save-profile').click()
  await expect(page.locator('.nickname')).toBeVisible()
  expect(state.profile.availableEquipment).toBe('哑铃、弹力带')
  expect(state.profile.trainingLimitations).toBe('手腕以前不舒服，请先联系我')
  await open(page)
  await page.locator('.limitation-none').click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.profile-textarea')).toHaveCount(0)
  await page.locator('.save-profile').click()
  await expect(page.locator('.nickname')).toBeVisible()
  expect(state.profile.trainingLimitations).toBe('无')
})
test('load retry and unsaved return preserve choices; attention can be selected without free text', async ({
  page
}) => {
  const state = await setup(page)
  state.failLoad = true
  await page.locator('.status-card').click()
  await expect(page.locator('.retry-profile')).toBeVisible()
  await expect(page.locator('.save-profile')).toHaveAttribute('disabled', 'true')
  state.failLoad = false
  await page.locator('.retry-profile').click()
  await expect(page.locator('.equipment-chip')).toHaveCount(16)
  await choose(page, 'goal', /^增肌$/)
  await choose(page, 'level', /^中级$/)
  await choose(page, 'days', /^3 天$/)
  await page
    .locator('.equipment-chip')
    .filter({ hasText: /^无器械$/ })
    .click()
  await page.locator('.limitation-attention').click()
  await page
    .locator('.limitation-part')
    .filter({ hasText: /^膝部$/ })
    .click()
  await page.locator('.profile-back').click()
  await page.locator('.uni-modal__btn_default').click()
  await expect(page.locator('.limitation-part.is-selected')).toHaveText('膝部')
  await page.locator('.save-profile').click()
  await expect(page.locator('.nickname')).toBeVisible()
  expect(state.profile.trainingLimitations).toBe('关注部位：膝部')
  await open(page)
  await expect(page.locator('.limitation-part.is-selected')).toHaveText('膝部')
  await expect(page.locator('.profile-textarea textarea')).toHaveValue('')
})
