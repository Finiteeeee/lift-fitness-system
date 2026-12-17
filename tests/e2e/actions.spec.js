import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const catalog = JSON.parse(readFileSync('src/main/resources/catalog/actions.json', 'utf8'))
const actions = catalog.map((a, i) => ({
  ...a,
  id: i + 1,
  catalogKey: a.key,
  secondaryMuscles: a.secondaryMuscles.join('、'),
  requiredEquipment: a.requiredEquipment.join('、')
}))
async function mock(page, { noPlan = false } = {}) {
  const state = {
    plan: noPlan
      ? null
      : {
          id: 42,
          planName: '当前训练计划',
          userId: 7,
          actions: [{ actionId: 1, actionName: '卧推', sets: 4, reps: 8, sortOrder: 0 }]
        },
    extraPlans: [],
    failAdd: false,
    adds: 0,
    completedSessions: 0,
    today: { date: '2026-11-18', full: false, partial: false, draftId: null }
  }
  const user = {
    id: 7,
    username: '动作库验收',
    role: 'MEMBER',
    goal: '增肌',
    activePlanId: noPlan ? null : 42
  }
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/action/list') data = actions
    else if (path.startsWith('/api/action/detail/')) {
      const id = Number(path.split('/').pop()),
        entry = catalog[id - 1]
      if (!entry) {
        await route.fulfill({ status: 404, json: { msg: '动作不存在' } })
        return
      }
      data = {
        action: actions[id - 1],
        steps: entry.steps,
        tips: entry.tips,
        illustrationPath: entry.demoImageId ? `/static/action-images/demos/${entry.key}.jpg` : null
      }
    } else if (path === '/api/auth/login') data = { accessToken: 'action-token', user }
    else if (path === '/api/auth/me') data = user
    else if (path === '/api/stats/me')
      data = {
        trainingDays: 0,
        completedSessions: state.completedSessions,
        totalVolume: 0,
        legacyRecords: 0,
        trend: []
      }
    else if (path === '/api/workout/today') data = state.today
    else if (path === '/api/record/last') data = null
    else if (path === '/api/push/unread-count') data = 0
    else if (path === '/api/plan/current') data = state.plan
    else if (path === '/api/plan/list') data = state.plan ? [state.plan, ...state.extraPlans] : []
    else if (path.startsWith('/api/plan/detail/'))
      data = [state.plan, ...state.extraPlans].find(
        (plan) => plan?.id === Number(path.split('/').pop())
      )
    else if (path === '/api/plan/update/42') {
      const body = route.request().postDataJSON()
      state.plan.planName = body.planName
      state.plan.actions = body.actions.map((action) => ({
        ...action,
        actionName: actions.find((item) => item.id === action.actionId).name
      }))
      data = state.plan
    } else if (path === '/api/plan/create') {
      const body = route.request().postDataJSON()
      state.plan = { id: 42, userId: 7, planName: body.planName, actions: body.actions }
      user.activePlanId = 42
      data = state.plan
    } else if (path === '/api/plan/current/actions') {
      state.adds++
      if (state.failAdd) {
        await route.fulfill({ status: 500, json: { msg: '加入暂时失败' } })
        return
      }
      const body = route.request().postDataJSON()
      expect(body.expectedPlanId).toBe(42)
      if (!state.plan.actions.some((a) => a.actionId === body.actionId))
        state.plan.actions.push({ ...body, sortOrder: state.plan.actions.length })
      data = { planId: 42, added: true }
    } else throw Error('Unexpected endpoint ' + path)
    await route.fulfill({ json: { code: 200, msg: '成功', data } })
  })
  return state
}
async function login(page) {
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill('动作库验收')
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toBeVisible()
}
async function select(page, button, label) {
  await page.locator('.' + button).click()
  await page.locator('.sheet-option').filter({ hasText: label }).click()
}

test('real member tabs preserve library filters, scroll and expanded plans while refreshing business data', async ({
  page
}, info) => {
  const state = await mock(page)
  await login(page)
  const tab = async (label) => {
    await page.locator('.app-tabbar__item').filter({ hasText: label }).click()
    await expect(page.locator('.member-tabs--switching')).toHaveCount(0)
  }
  await tab('动作库')
  await page.locator('.search-input input').fill('哑铃')
  const count = await page.locator('.action-card').count()
  expect(count).toBeGreaterThan(3)
  await page.locator('.action-card').last().scrollIntoViewIfNeeded()
  const scroll = () =>
    page
      .locator('.member-tab-scroll')
      .evaluate((root) =>
        Math.max(...[root, ...root.querySelectorAll('*')].map((node) => node.scrollTop))
      )
  const position = await scroll()
  expect(position).toBeGreaterThan(100)
  await tab('计划')
  await page.locator('.plan-summary').click()
  await expect(page.locator('.plan-action')).toContainText('卧推')
  state.completedSessions = 3
  await tab('我的')
  await expect(page.locator('.stat-value').nth(1)).toHaveText('3')
  await tab('动作库')
  await expect(page.locator('.search-input input')).toHaveValue('哑铃')
  await expect(page.locator('.action-card')).toHaveCount(count)
  await expect.poll(scroll).toBeGreaterThan(position - 5)
  await page.locator('.action-card').first().click()
  await expect(page.locator('.action-detail-page')).toBeVisible()
  await page.getByRole('button', { name: '返回动作库', exact: true }).click()
  await expect(page.locator('.action-page')).toBeVisible()
  await expect(page.locator('.search-input input')).toHaveValue('哑铃')
  await tab('计划')
  await expect(page.locator('.plan-summary')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.plan-action')).toContainText('卧推')
  state.plan.planName = '调整后的当前计划'
  await tab('训练')
  await expect(page.locator('.headline .page-title')).toHaveText('调整后的当前计划')
  const dock = await page.locator('.app-dock').boundingBox()
  const nav = await page.locator('.app-tabbar').boundingBox()
  expect(dock.y + dock.height).toBeLessThan(nav.y)
  await page.screenshot({ path: info.outputPath('real-member-home.png') })
})
test('member can remove a mistaken action from a saved plan and reopen it', async ({ page }) => {
  const state = await mock(page)
  state.plan.actions.push({
    actionId: 2,
    actionName: actions[1].name,
    sets: 3,
    reps: 8,
    sortOrder: 1
  })
  await login(page)
  await page.goto('/#/pages/plan/index')
  await page.locator('.edit-plan-button').click()
  await page.locator('.remove-action').nth(1).click()
  await expect(page.locator('.remove-action')).toHaveAttribute('aria-disabled', 'true')
  await page.locator('.save-button').click()
  await page.locator('.edit-plan-button').click()
  await expect(page.locator('.action-name')).toHaveText(['卧推'])
  expect(state.plan.actions).toHaveLength(1)
})

test('three real plan cards overlap, separate and reopen after reversing the transition', async ({
  page
}, testInfo) => {
  const state = await mock(page)
  state.plan.planName = '练胸'
  state.extraPlans = [
    {
      id: 43,
      planName: '练背',
      actions: [{ actionId: 4, actionName: '杠铃划船', sets: 3, reps: 10 }]
    },
    { id: 44, planName: '练肩', actions: [] }
  ]
  await login(page)
  await page.goto('/#/pages/plan/index')
  const deck = page.locator('.plan-list')
  const cards = deck.locator('.plan-stack')
  const toggle = page.locator('.deck-toggle')
  const separation = () =>
    cards.evaluateAll(
      ([first, second]) => second.getBoundingClientRect().top - first.getBoundingClientRect().bottom
    )
  await expect(deck.locator('.plan-name')).toHaveText(['练胸', '练背', '练肩'])
  await expect.poll(separation).toBeLessThan(-10)
  await expect(deck.locator('.edit-plan-button').first()).toBeHidden()
  await page.screenshot({ path: testInfo.outputPath('plan-deck-stacked.png') })
  const backCard = cards.nth(1)
  await backCard.locator('.plan-summary').click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect.poll(separation).toBeGreaterThan(10)
  await expect(deck.locator('.current-plan')).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('plan-deck-open.png') })
  await backCard.locator('.plan-summary').click()
  await expect(backCard.locator('.plan-action')).toContainText('杠铃划船')
  await toggle.evaluate((button) => {
    button.click()
    requestAnimationFrame(() => button.click())
  })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(backCard.locator('.plan-action')).toBeHidden()
  await expect.poll(separation).toBeGreaterThan(10)
  await toggle.click()
  await expect.poll(separation).toBeLessThan(-10)
})

test('action image credits are available on demand', async ({ page }) => {
  await mock(page)
  await page.goto('/#/pages/action/detail?id=1')
  await expect(page.getByText('Termininja / wger', { exact: false })).toHaveCount(0)
  await page.locator('.source-button').filter({ hasText: '图片来源与许可' }).click()
  await expect(page.getByText('Termininja / wger', { exact: false })).toBeVisible()
})
test('all six muscle filters, equipment, difficulty, sort and keyword controls work on the curated library', async ({
  page
}, info) => {
  await mock(page)
  await page.goto('/#/pages/action/index')
  await expect(page.locator('.action-card')).toHaveCount(48)
  await expect(page.locator('.recommend')).toHaveCount(0)
  await expect(page.locator('.action-image--anatomy')).toHaveCount(0)
  await expect(page.locator('.action-image__badge')).toHaveCount(0)
  await expect(page.locator('.action-image__picture img').first()).toHaveAttribute(
    'src',
    /\/movements\/barbell-bench-press.png$/
  )
  await page.locator('.filter').filter({ hasText: /^腿$/ }).click()
  await expect(page.locator('.action-card')).toHaveCount(9)
  await select(page, 'equipment-filter', /^杠铃$/)
  await expect(page.locator('.action-card')).toHaveCount(3)
  await select(page, 'difficulty-filter', /^中级$/)
  await expect(page.locator('.action-card')).toHaveCount(2)
  await select(page, 'sort-filter', /^名称排序$/)
  await expect(page.locator('.sort-filter')).toHaveText('名称排序')
  await page.locator('.search-input input').fill('罗马尼亚')
  await expect(page.locator('.action-card')).toHaveCount(1)
  await page.locator('.reset-filters').click()
  await expect(page.locator('.action-card')).toHaveCount(48)
  await expect
    .poll(() =>
      page
        .locator('.action-image__picture img')
        .first()
        .evaluate((img) => img.naturalWidth)
    )
    .toBeGreaterThan(0)
  await page.screenshot({ path: info.outputPath('curated-actions.png') })
})
test('detail joins the current plan with editable sets, confirmation and safe retry', async ({
  page
}, info) => {
  const state = await mock(page)
  await login(page)
  await page.goto('/#/pages/action/detail?id=2')
  await expect(page.locator('.page-title')).toHaveText('上斜哑铃卧推')
  await expect(page.locator('.target-muscles')).toContainText('胸大肌锁骨部')
  await expect(page.locator('.movement-figure .action-image__picture img')).toHaveAttribute(
    'src',
    /\/movements\/incline-dumbbell-press.png$/
  )
  await expect
    .poll(() => page.locator('.muscle-figure img').evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0)
  await page.screenshot({ path: info.outputPath('action-guide.png') })
  await page.locator('.join-sets input').fill('4')
  await page.locator('.join-reps input').fill('10')
  await page.locator('.add-current-action').click()
  await page.locator('.uni-modal__btn_default').click()
  expect(state.adds).toBe(0)
  state.failAdd = true
  await page.locator('.add-current-action').click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.detail-error')).toHaveText('加入暂时失败')
  await expect(page.locator('.join-sets input')).toHaveValue('4')
  state.failAdd = false
  await page.locator('.add-current-action').click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.add-current-action')).toHaveText('已加入当前训练计划')
  await expect(page.locator('.add-current-action')).toHaveAttribute('disabled', 'true')
  expect(state.plan.actions).toHaveLength(2)
  expect(state.plan.actions[1]).toMatchObject({ actionId: 2, sets: 4, reps: 10 })
  await page.reload()
  await expect(page.locator('.add-current-action')).toHaveAttribute('disabled', 'true')
  expect(state.adds).toBe(2)
})
test('missing pictures show a visible fallback; login and missing-plan paths lead to a usable plan editor', async ({
  page
}) => {
  const state = await mock(page, { noPlan: true })
  await page.route('**/static/action-images/**', (r) => r.abort())
  await page.goto('/#/pages/action/detail?id=oops')
  await expect(page.locator('.message-card')).toContainText('动作编号无效')
  await page.goto('/#/pages/action/detail?id=999')
  await page.reload()
  await expect(page.locator('.message-card')).toContainText('动作不存在')
  await page.goto('/#/pages/action/detail?id=2')
  await page.reload()
  await expect(page.locator('.movement-figure .action-image__empty')).toContainText(
    '示范图暂不可用'
  )
  await expect(page.locator('.muscle-figure .action-image__empty')).toContainText('肌群图暂不可用')
  await expect(page.locator('.action-image__picture')).toHaveCount(0)
  await page.locator('.add-current-action').click()
  await expect(page.locator('.uni-modal__title')).toHaveText('请先登录')
  await page.locator('.uni-modal__btn_default').click()
  await login(page)
  await page.goto('/#/pages/action/detail?id=2')
  await page.locator('.add-current-action').click()
  await expect(page.locator('.uni-modal__title')).toHaveText('还没有当前计划')
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page).toHaveURL(/pages\/plan\/edit\?actionIds=2/)
  await page.locator('.name-input input').fill('从动作库创建')
  await page.locator('.save-button').click()
  await expect(page.locator('.add-current-action')).toHaveText('已加入当前训练计划')
  await page.locator('.view-plan').click()
  await expect(page.locator('.plan-card')).toContainText('从动作库创建')
  expect(state.plan.actions[0].actionId).toBe(2)
})
test('plan selection keeps checked actions when filtering and opening a guide never toggles selection', async ({
  page
}) => {
  await mock(page)
  await login(page)
  await page.goto('/#/pages/plan/select')
  await expect(page.locator('.action-card')).toHaveCount(48)
  await page.locator('.action-card').first().click()
  await expect(page.locator('.checkmark.checked')).toHaveCount(1)
  await page.locator('.action-detail-button').nth(1).click()
  await expect(page).toHaveURL(/action\/detail\?id=2/)
  await page.locator('.detail-back').click()
  await expect(page.locator('.checkmark.checked')).toHaveCount(1)
  await page
    .locator('.filter')
    .filter({ hasText: /^核心$/ })
    .click()
  await expect(page.locator('.action-card')).toHaveCount(8)
  await expect(page.locator('.next-button')).toContainText('已选 1 个')
  await page
    .locator('.filter')
    .filter({ hasText: /^全部$/ })
    .click()
  await expect(page.locator('.checkmark.checked')).toHaveCount(1)
  await page.locator('.next-button').click()
  await expect(page).toHaveURL(/actionIds=1$/)
})

test('home training dock stays anchored after repeated reveals and scrolling with a resumable draft', async ({
  page
}, info) => {
  const state = await mock(page)
  state.today.draftId = 81
  state.plan.actions = Array.from({ length: 12 }, (_, index) => ({
    actionId: index + 1,
    actionName: '训练动作 ' + (index + 1),
    sets: 4,
    reps: 8,
    sortOrder: index
  }))
  await login(page)
  const tab = async (label) => {
    await page.locator('.app-tabbar__item').filter({ hasText: label }).click()
    await expect(page.locator('.member-tabs--switching')).toHaveCount(0)
  }
  await tab('训练')
  const dock = page.locator('.app-dock')
  await expect(page.locator('.start-button')).toHaveText('继续训练')
  const initial = await dock.boundingBox()
  const checkDock = async () => {
    await expect(page.locator('.start-button')).toHaveText('继续训练')
    await expect(page.locator('.member-tab-window .app-dock')).toHaveCount(0)
    const box = await dock.boundingBox(),
      nav = await page.locator('.app-tabbar').boundingBox()
    expect(Math.abs(box.y - initial.y)).toBeLessThan(1)
    expect(Math.abs(box.x - initial.x)).toBeLessThan(1)
    expect(box.y + box.height).toBeLessThanOrEqual(nav.y - 8)
  }
  for (let cycle = 0; cycle < 3; cycle++) {
    for (const label of ['计划', '动作库', '我的']) {
      await tab(label)
      await expect(dock).toHaveCount(0)
    }
    await tab('训练')
    await checkDock()
    await page.locator('.warmup').scrollIntoViewIfNeeded()
    await checkDock()
  }
  await page.screenshot({ path: info.outputPath('stable-resume-dock.png') })
  state.today = { ...state.today, draftId: null, full: true }
  await tab('我的')
  await tab('训练')
  await expect(page.locator('.repeat-button')).toBeVisible()
  await expect(page.locator('.start-button')).toHaveText('今日已训练完成')
  const box = await dock.boundingBox(),
    nav = await page.locator('.app-tabbar').boundingBox()
  expect(box.y + box.height).toBeLessThanOrEqual(nav.y - 8)
})
