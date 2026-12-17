import { test, expect } from '@playwright/test'

const actions = [
  { id: 1, name: '卧推', targetMuscle: '胸部', equipment: '杠铃', difficulty: '中级' },
  { id: 2, name: '深蹲', targetMuscle: '腿部', equipment: '杠铃', difficulty: '中级' }
]
async function mockApi(page, { failFirstAction = false } = {}) {
  const state = {
    plans: [],
    workoutEquipment: '杠铃',
    created: null,
    saved: null,
    actionCalls: 0,
    loginCalls: 0,
    saveCalls: 0,
    failSave: false,
    pauseSave: false,
    releaseSave: null,
    session: { id: 81, status: 'IN_PROGRESS', version: 0 },
    draftRows: [],
    lastRequests: new Map(),
    recordModes: {},
    failDraft: false,
    dropDraftResponse: false,
    user: { id: 7, username: '', goal: '增肌', role: 'MEMBER', gymId: 1, activePlanId: null }
  }
  await page.route('http://localhost:8080/api/**', async (route) => {
    const url = new URL(route.request().url())
    const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null
    let data
    if (url.pathname === '/api/action/list') {
      state.actionCalls++
      if (failFirstAction && state.actionCalls === 1) {
        await route.fulfill({ status: 500, json: { code: 500, msg: '动作服务暂不可用' } })
        return
      }
      data = actions
    } else if (url.pathname === '/api/auth/login') {
      state.loginCalls++
      state.user.username = body.username
      data = {
        accessToken: 'mock-member-token',
        tokenType: 'Bearer',
        expiresIn: 7200,
        user: state.user
      }
    } else if (url.pathname === '/api/auth/me') {
      data = state.user
    } else if (url.pathname === '/api/auth/logout') {
      data = null
    } else if (url.pathname === '/api/push/unread-count') {
      data = 0
    } else if (url.pathname === '/api/stats/me') {
      data = { trainingDays: 0, completedSessions: 0, totalVolume: 0, legacyRecords: 0, trend: [] }
    } else if (url.pathname === '/api/plan/create') {
      state.created = body
      data = {
        id: 42,
        userId: state.user.id,
        planName: body.planName,
        createTime: '2026-10-26T10:00:00'
      }
      state.plans = [data]
      state.user.activePlanId = data.id
    } else if (url.pathname === '/api/plan/list') data = state.plans
    else if (url.pathname === '/api/plan/current/42') {
      state.user.activePlanId = 42
      data = null
    } else if (url.pathname === '/api/plan/current' && !state.plans.length) {
      data = null
    } else if (url.pathname === '/api/plan/detail/42' || url.pathname === '/api/plan/current') {
      data = {
        ...state.plans[0],
        actions: state.created.actions.map((entry) => {
          const action = actions.find((a) => a.id === entry.actionId)
          return {
            ...entry,
            actionName: action.name,
            targetMuscle: action.targetMuscle,
            equipment: action.equipment
          }
        })
      }
    } else if (url.pathname === '/api/record/last') data = { weight: 60, reps: 8, sets: 4 }
    else if (url.pathname === '/api/workout/last-sets') data = []
    else if (url.pathname === '/api/workout/history') {
      const items =
        state.session.status === 'COMPLETED'
          ? [
              {
                ...state.session,
                planName: state.plans[0].planName,
                completedAt: '2026-10-31T10:00:00',
                actionCount: 1
              }
            ]
          : []
      data = { items, total: items.length, page: 1, pageSize: 10 }
    } else if (url.pathname === '/api/workout/today')
      data = {
        date: '2026-10-31',
        full: state.session.status === 'COMPLETED' && state.session.completionType === 'FULL',
        partial: state.session.status === 'COMPLETED' && state.session.completionType === 'PARTIAL',
        draftId:
          state.session.status === 'IN_PROGRESS' && state.draftRows.length
            ? state.session.id
            : null,
        completedSets: state.session.completedSets || 0,
        plannedSets: state.session.plannedSets || 0
      }
    else if (url.pathname === '/api/workout/start') {
      if (state.session.status !== 'IN_PROGRESS') {
        state.session = { id: state.session.id + 1, status: 'IN_PROGRESS', version: 0 }
        state.draftRows = []
      }
      data = state.session
    } else if (url.pathname.startsWith('/api/workout/state/'))
      data = {
        session: state.session,
        sets: state.draftRows,
        plan: {
          ...state.plans[0],
          actions: state.created.actions.map((entry) => ({
            ...entry,
            actionName: actions.find((a) => a.id === entry.actionId).name,
            targetMuscle: '胸部',
            equipment: state.workoutEquipment,
            recordMode: state.recordModes[entry.actionId] || 'WEIGHT_REPS'
          }))
        }
      }
    else if (url.pathname === '/api/workout/cancel') {
      state.session = { ...state.session, status: 'CANCELLED' }
      state.draftRows = []
      data = state.session
    } else if (url.pathname === '/api/workout/save') {
      if (body.finish) state.saveCalls++
      if (state.pauseSave && body.finish)
        await new Promise((resolve) => (state.releaseSave = resolve))
      if ((state.failSave && body.finish) || (state.failDraft && !body.finish)) {
        await route.fulfill({ status: 500, json: { code: 500, msg: '保存暂时失败' } })
        return
      }
      if (state.lastRequests.has(body.requestId)) data = state.lastRequests.get(body.requestId)
      else {
        if (body.version !== state.session.version) {
          await route.fulfill({
            status: 409,
            json: { code: 409, msg: '训练已在其他页面更新，请重新打开后继续' }
          })
          return
        }
        state.draftRows = body.sets
        const planned = state.created.actions.reduce(
          (n, a) => n + Math.max(a.sets, body.sets.filter((s) => s.actionId === a.actionId).length),
          0
        )
        state.session = {
          ...state.session,
          version: state.session.version + 1,
          completedSets: body.sets.filter((s) => s.completed).length,
          plannedSets: planned
        }
        if (body.finish) {
          state.saved = body
          state.session.status = 'COMPLETED'
          state.session.completionType =
            state.session.completedSets === planned ? 'FULL' : 'PARTIAL'
        }
        data = state.session
        state.lastRequests.set(body.requestId, { ...data })
        if (state.dropDraftResponse && !body.finish) {
          state.dropDraftResponse = false
          await route.fulfill({ status: 500, json: { code: 500, msg: '响应中断' } })
          return
        }
      }
    } else throw new Error(`Unexpected endpoint ${url.pathname}`)
    await route.fulfill({ json: { code: 200, msg: '成功', data } })
  })
  return state
}

async function checkVisual(page, testInfo, name) {
  await expect(page.locator('.member-tabs--switching')).toHaveCount(0)
  await expect(page.locator('.app-page')).toBeVisible()
  await expect(page.locator('.app-page')).toHaveCSS('background-color', 'rgb(13, 13, 18)')
  const root = await page.locator('.app-page').boundingBox()
  expect(root.width).toBeLessThanOrEqual(480)
  expect(root.width).toBeLessThanOrEqual(page.viewportSize().width)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
  ).toBeTruthy()
  const card = page.locator('.app-card').first()
  if (await card.count()) {
    await expect(card).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.05)')
    await expect(card).toHaveCSS('border-radius', '24px')
    await expect(card).toHaveCSS('backdrop-filter', 'blur(16px)')
  }
  const nav = page.locator('.app-tabbar')
  if (await nav.count()) {
    await expect(nav).toHaveCSS('backdrop-filter', 'blur(20px)')
    await expect(nav).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.05)')
    const bounds = await nav.boundingBox()
    expect(bounds.width).toBeLessThanOrEqual(440)
    expect(Math.abs(bounds.x + bounds.width / 2 - page.viewportSize().width / 2)).toBeLessThan(2)
  }
  const dock = page.locator('.app-dock')
  if (await dock.count()) {
    const bounds = await dock.boundingBox()
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(page.viewportSize().height - 20)
    if (await nav.count())
      expect(bounds.y + bounds.height).toBeLessThan((await nav.boundingBox()).y)
  }
  await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true })
}

test('login, navigation, DIY plan and workout remain usable in the unified theme', async ({
  page
}, testInfo) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (/Failed to resolve component|Unhandled error|Invalid prop/.test(m.text()))
      errors.push(m.text())
  })
  const state = await mockApi(page)
  await page.goto('/#/pages/login/login')
  await checkVisual(page, testInfo, 'login')
  await page.locator('.field-input input').nth(0).fill('UI验收用户')
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page).toHaveURL(/pages\/mine\/index/)
  await expect(page.locator('.nickname')).toHaveText('UI验收用户')
  await checkVisual(page, testInfo, 'mine')

  await page.locator('.app-tabbar__item').filter({ hasText: '动作库' }).click()
  await expect(page.locator('.action-card')).toHaveCount(2)
  await page.locator('.search-input input').fill('深蹲')
  await expect(page.locator('.action-card')).toHaveCount(1)
  await expect(page.locator('.action-card')).toContainText('深蹲')
  await page.locator('.search-input input').fill('')
  await checkVisual(page, testInfo, 'action')

  await page.locator('.app-tabbar__item').filter({ hasText: '计划' }).click()
  await expect(page.locator('.empty-card')).toBeVisible()
  await checkVisual(page, testInfo, 'plan-empty')
  await page.locator('.add-button').click()
  await expect(page).toHaveURL(/pages\/plan\/select/)
  await expect(page.locator('.next-button')).toHaveAttribute('disabled', 'true')
  await page.locator('.action-card').nth(0).press('Enter')
  await page.locator('.action-card').nth(1).click()
  await expect(page.locator('.checkmark.checked')).toHaveCount(2)
  await checkVisual(page, testInfo, 'select')
  await page.locator('.next-button').click()
  await expect(page).toHaveURL(/pages\/plan\/edit\?actionIds=1,2/)
  await page.locator('.name-input input').fill('周一')
  await page.locator('.name-input input').press('End')
  await page.locator('.name-input input').press('Space')
  await expect(page.locator('.name-input input')).toHaveValue('周一 ')
  await page.locator('.name-input input').fill('周一胸+三头')
  await page.locator('.control-group').first().locator('.step-button').last().click()
  await expect(page.locator('.step-value').first()).toHaveText('5')
  const firstSets = page.locator('.control-group').first()
  await firstSets.locator('.sets-wheel-trigger').click()
  const setsSheet = page.getByRole('dialog', { name: '卧推 · 组数' })
  const activeSetCount = setsSheet.locator('.wd-picker-view-column__item--active')
  await expect(activeSetCount).toHaveText('5')
  await setsSheet.locator('.uni-picker-view-group').dispatchEvent('wheel', { deltaY: 40 })
  await expect(activeSetCount).toHaveText('6')
  await setsSheet.getByRole('button', { name: '取消', exact: true }).click()
  await expect(firstSets.locator('.step-value')).toHaveText('5')
  await firstSets.locator('.sets-wheel-trigger').click()
  await expect(activeSetCount).toHaveText('5')
  await setsSheet.locator('.uni-picker-view-group').dispatchEvent('wheel', { deltaY: 40 })
  await expect(activeSetCount).toHaveText('6')
  await setsSheet.getByRole('button', { name: '确认', exact: true }).click()
  await expect(firstSets.locator('.step-value')).toHaveText('6')
  await expect(page.locator('.sets-wheel-trigger').nth(1)).toHaveText('4')
  for (let i = 0; i < 5; i++) await firstSets.getByLabel('减少组数').click()
  await expect(firstSets.getByLabel('减少组数')).toBeDisabled()
  await expect(firstSets.locator('.step-value')).toHaveText('1')
  for (let i = 0; i < 4; i++) await firstSets.getByLabel('增加组数').click()
  await checkVisual(page, testInfo, 'edit')
  await page.locator('.save-button').click()
  await expect(page.locator('.plan-page')).toBeVisible()
  expect(state.created).toMatchObject({
    planName: '周一胸+三头',
    actions: [
      { actionId: 1, sets: 5, reps: 8, sortOrder: 0 },
      { actionId: 2, sets: 4, reps: 8, sortOrder: 1 }
    ]
  })
  await expect(page.locator('.plan-card')).toContainText('周一胸+三头')
  await checkVisual(page, testInfo, 'plan')
  state.user.activePlanId = null
  await page.reload()
  await page.locator('.plan-summary').click()
  await expect(page.locator('.plan-action')).toHaveCount(2)
  await expect(page.locator('.plan-action').first()).toBeVisible()
  await expect(page.locator('.plan-stack')).toHaveClass(/is-open/)
  await expect(page.locator('.plan-summary')).toHaveAttribute('aria-expanded', 'true')
  expect(state.user.activePlanId).toBeNull()
  await page.locator('.plan-summary').click()
  await expect(page.locator('.plan-summary')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.plan-action').first()).toBeHidden()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.plan-summary').click()
  await expect(page.locator('.plan-disclosure')).toHaveCSS('transition-duration', '0s')
  await expect(page.locator('.plan-action').first()).toBeVisible()
  await page.locator('.plan-summary').click()
  await expect(page.locator('.plan-action').first()).toBeHidden()
  expect(state.user.activePlanId).toBeNull()
  await page.getByText('设为当前', { exact: true }).click()
  await expect(page.locator('.current-plan')).toHaveText('当前计划')
  expect(state.user.activePlanId).toBe(42)
  await page.locator('.app-tabbar__item').filter({ hasText: '训练' }).click()
  await expect(page.locator('.exercise-card')).toHaveCount(2)
  await checkVisual(page, testInfo, 'home')
  await page.locator('.start-button').click()
  await expect(page).toHaveURL(/pages\/workout\/index\?planId=42/)
  await page.locator('.manual-entry-toggle').click()
  await expect(page.locator('.workout-input input').first()).toHaveValue('60')
  await page.locator('.workout-input input').first().fill('65')
  await page
    .locator('.input-row')
    .last()
    .evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const lastInput = await page.locator('.input-row').last().boundingBox()
  expect(lastInput.y + lastInput.height).toBeLessThan(
    (await page.locator('.app-dock').boundingBox()).y
  )
  await page.locator('.timer-card').scrollIntoViewIfNeeded()
  await checkVisual(page, testInfo, 'workout')
  await page.clock.install()
  await page.locator('.timer-preset').first().click()
  await expect(page.locator('.timer-display')).toHaveText('01:00')
  await page.clock.runFor(1000)
  await expect(page.locator('.timer-display')).toHaveText('00:59')
  await page.locator('.timer-pause').click()
  await expect(page.locator('.timer-pause')).toHaveText('继续')
  await page.locator('.timer-reset').click()
  await expect(page.locator('.timer-display')).toHaveText('00:00')
  await page.locator('.timer-preset').filter({ hasText: '90 秒' }).click()
  await expect(page.locator('.timer-display')).toHaveText('01:30')
  await page.clock.runFor(90_000)
  await expect(page.locator('.uni-modal__title')).toHaveText('休息结束')
  await page.locator('.uni-modal__btn_primary').click()
  await page.clock.resume()
  for (const box of await page.locator('.action-complete').all()) await box.click()
  await page.locator('.complete-button').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.getByText('返回训练', { exact: true }).click()
  await expect(page).toHaveURL(/#\/(?:pages\/index\/index)?$/)
  await expect(page.locator('.home-page')).toBeVisible()
  expect(state.created).not.toHaveProperty('userId')
  expect(state.saved).not.toHaveProperty('userId')
  expect(state.saved.sets).toHaveLength(9)
  expect(state.saved.sets[0]).toMatchObject({ actionId: 1, weight: 65, reps: 8, completed: true })
  expect(errors).toEqual([])
})

test('action errors offer retry and empty search remains readable', async ({ page }, testInfo) => {
  await mockApi(page, { failFirstAction: true })
  await page.goto('/#/pages/action/index')
  await expect(page.locator('.empty-state')).toContainText('点击重试')
  await page.locator('.empty-state').click()
  await expect(page.locator('.action-card')).toHaveCount(2)
  await page.locator('.search-input input').fill('不存在的动作')
  await expect(page.locator('.empty-state')).toHaveText('没有找到相关动作')
  await checkVisual(page, testInfo, 'action-empty')
})

test('logged-out plan access still leads to login and incomplete forms are blocked', async ({
  page
}) => {
  const state = await mockApi(page)
  await page.goto('/#/pages/plan/index')
  await expect(page.locator('.uni-modal__title')).toHaveText('请先登录')
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page).toHaveURL(/pages\/login\/login/)
  await page.locator('.submit-button').click()
  await expect(page.locator('uni-toast')).toContainText('请输入账号和密码')
  expect(state.loginCalls).toBe(0)
  await page.locator('.app-tabbar__item').filter({ hasText: '我的' }).click()
  await expect(page).toHaveURL(/pages\/mine\/index/)
})

test('rest deadline catches up after suspended callbacks and notifies only once', async ({
  page
}) => {
  const state = await mockApi(page)
  state.created = { actions: [{ actionId: 1, sets: 3, reps: 8, sortOrder: 0 }] }
  state.plans = [{ id: 42, planName: '计时回归计划' }]
  state.user.activePlanId = 42
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill('计时回归用户')
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page).toHaveURL(/pages\/mine\/index/)
  await page.locator('.app-tabbar__item').filter({ hasText: '训练' }).click()
  await page.locator('.start-button').click()
  await expect(page.locator('.workout-input input').first()).toHaveValue('60')
  await page.clock.install()
  await page.locator('.timer-preset').first().click()
  await page.clock.fastForward(65_000)
  await expect(page.locator('.timer-display')).toHaveText('00:00')
  await expect(page.locator('.uni-modal__title')).toHaveText('休息结束')
  await page.locator('.uni-modal__btn_primary').click()
  await page.clock.runFor(2_000)
  await expect(page.locator('.uni-modal')).not.toBeVisible()
  await expect(page.locator('.timer-pause')).toHaveCount(0)
})

test('new workout buttons center their labels and the completed home dock never covers the last content', async ({
  page
}, testInfo) => {
  const state = await mockApi(page)
  await enterWorkout(page, state, 2)
  await page.locator('.timer-preset').first().click()
  await expect(page.locator('.timer-pause')).toBeVisible()
  const alignment = await page.locator('.workout-page uni-button').evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect()
      const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT)
      const rects = []
      while (walker.nextNode()) {
        if (!walker.currentNode.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(walker.currentNode)
        rects.push(range.getBoundingClientRect())
      }
      // Navigation controls center the complete icon + label group, not just its text.
      const arrow = button.querySelector('.app-back-button__arrow')
      if (arrow) rects.push(arrow.getBoundingClientRect())
      const left = Math.min(...rects.map((r) => r.left))
      const right = Math.max(...rects.map((r) => r.right))
      const top = Math.min(...rects.map((r) => r.top))
      const bottom = Math.max(...rects.map((r) => r.bottom))
      return {
        label: button.textContent.trim(),
        dx: Math.abs((left + right - box.left - box.right) / 2),
        dy: Math.abs((top + bottom - box.top - box.bottom) / 2)
      }
    })
  )
  expect(alignment.length).toBeGreaterThan(10)
  for (const button of alignment) {
    expect(button.dx, `${button.label}: horizontal center`).toBeLessThanOrEqual(2)
    expect(button.dy, `${button.label}: vertical center`).toBeLessThanOrEqual(2)
  }
  await page.locator('.action-controls').scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('centered-workout-buttons.png') })
  await page.locator('.timer-reset').click()
  await page.locator('.action-complete').click()
  await page.locator('.complete-button').click()
  await page.locator('.uni-modal__btn_primary').click()
  await page.getByText('返回训练', { exact: true }).click()
  await expect(page.locator('.repeat-button')).toBeVisible()
  await page.locator('.member-tab-scroll').evaluate((root) => {
    const port = [root, ...root.querySelectorAll('*')].find(
      (node) =>
        node.scrollHeight > node.clientHeight + 1 && getComputedStyle(node).overflowY === 'auto'
    )
    if (port) port.scrollTop = port.scrollHeight
  })
  await expect
    .poll(async () => {
      const warmup = await page.locator('.warmup').boundingBox()
      const dock = await page.locator('.app-dock').boundingBox()
      return dock.y - warmup.y - warmup.height
    })
    .toBeGreaterThanOrEqual(16)
  await page.screenshot({ path: testInfo.outputPath('completed-home-bottom.png') })
  await page.locator('.repeat-button').click()
  await expect(page.locator('.set-card')).toHaveCount(2)
})

async function enterWorkout(page, state, sets = 4, manual = true) {
  state.created = { actions: [{ actionId: 1, sets, reps: 8, sortOrder: 0 }] }
  state.plans = [{ id: 42, planName: '真实训练验收' }]
  state.user.activePlanId = 42
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill('逐组验收')
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toHaveText('逐组验收')
  await page.locator('.app-tabbar__item').filter({ hasText: '训练' }).click()
  await expect(page.locator('.headline .page-title')).toHaveText('真实训练验收')
  await page.locator('.start-button').click()
  await expect(page.locator('.set-card')).toHaveCount(sets)
  if (manual && (await page.locator('.manual-entry-toggle').count())) {
    await page.locator('.manual-entry-toggle').click()
  }
}
test('workout wheels start at the actual values, cancel without edits and confirm only the target set', async ({
  page
}, testInfo) => {
  const state = await mockApi(page)
  await enterWorkout(page, state, 2, false)
  const rows = page.locator('.set-card')
  const first = rows.first()
  const weight = first.locator('input').first()
  const reps = first.locator('input').nth(1)
  await expect(weight).toBeHidden()
  await expect(reps).toBeHidden()
  await page.locator('.manual-entry-toggle').click()
  await weight.fill('60.2')
  await reps.fill('8')
  await first.locator('.set-complete').click()
  await page.locator('.manual-entry-toggle').click()
  await expect(weight).toBeHidden()
  await expect(first.locator('.weight-wheel')).toHaveText('60.2')
  await first.locator('.weight-wheel').click()
  const popup = page.locator('.workout-wheel-popup')
  await expect(popup).toBeVisible()
  const active = popup.locator('.wd-picker-view-column__item--active')
  const columns = popup.locator('.uni-picker-view-group')
  async function expectSettled(values) {
    await expect(active).toHaveText(values)
    await expect
      .poll(() =>
        active.evaluateAll((items) =>
          Math.max(
            ...items.map((item) => {
              const selected = item.getBoundingClientRect()
              const indicator = item
                .closest('uni-picker-view-column')
                .querySelector('.uni-picker-view-indicator')
                .getBoundingClientRect()
              return Math.abs(
                selected.top + selected.height / 2 - indicator.top - indicator.height / 2
              )
            })
          )
        )
      )
      .toBeLessThan(2)
  }
  await expectSettled(['20', '20.1'])
  await expect(popup.locator('.wheel-total')).toHaveText('总重 60.2 kg')
  await columns.first().dispatchEvent('wheel', { deltaY: -40 })
  await expectSettled(['15', '20.1'])
  await expect(popup.locator('.wheel-total')).toHaveText('总重 55.2 kg')
  await columns.first().dispatchEvent('wheel', { deltaY: 40 })
  await expectSettled(['20', '20.1'])
  await columns.nth(1).dispatchEvent('wheel', { deltaY: 40 })
  await expectSettled(['20', '21.25'])
  await popup.getByText('取消', { exact: true }).click()
  await expect(weight).toHaveValue('60.2')
  await expect(first.locator('.set-complete')).toHaveAttribute('aria-checked', 'true')
  await first.locator('.weight-wheel').click()
  await expectSettled(['20', '20.1'])
  await columns.nth(1).dispatchEvent('wheel', { deltaY: 40 })
  await expectSettled(['20', '21.25'])
  await expect(popup.locator('.wheel-total')).toHaveText('总重 62.5 kg')
  await page.screenshot({ path: testInfo.outputPath('workout-weight-wheel.png') })
  await popup.getByText('确认', { exact: true }).click()
  await expect(weight).toHaveValue('62.5')
  await expect(first.locator('.set-complete')).toHaveAttribute('aria-checked', 'false')
  await first.locator('.reps-wheel').click()
  await expectSettled(['8'])
  await columns.first().dispatchEvent('wheel', { deltaY: 40 })
  await expectSettled(['9'])
  await popup.getByText('确认', { exact: true }).click()
  await expect(reps).toHaveValue('9')
  await expect(rows.nth(1).locator('input').nth(1)).toHaveValue('8')
  await first.locator('.reps-wheel').click()
  await expectSettled(['9'])
  await page.locator('.wheel-backdrop').click({ position: { x: 10, y: 10 } })
  await expect(popup).toHaveCount(0)
  await expect(first.locator('.reps-wheel')).toHaveText('9')
})
test('dumbbell roll records a single dumbbell using stocked weight steps', async ({ page }) => {
  const state = await mockApi(page)
  state.workoutEquipment = '哑铃'
  await enterWorkout(page, state, 1)
  await page.locator('.workout-input input').first().fill('7.5')
  await page.locator('.manual-entry-toggle').click()
  await page.locator('.weight-wheel').click()
  const popup = page.locator('.workout-wheel-popup')
  await expect(popup).toContainText('单只哑铃')
  await expect(popup.locator('.uni-picker-view-group')).toHaveCount(1)
  await expect(popup.locator('.wd-picker-view-column__item--active')).toHaveText('7.5')
  await expect(popup.getByText('12.5', { exact: true })).toHaveCount(1)
  await popup.locator('.uni-picker-view-group').dispatchEvent('wheel', { deltaY: 40 })
  await expect(popup.locator('.wd-picker-view-column__item--active')).toHaveText('8')
  await popup.getByText('确认', { exact: true }).click()
  await expect(page.locator('.weight-wheel')).toHaveText('8')
})
test('partial training restores different set loads after leaving and records only checked groups', async ({
  page
}, testInfo) => {
  const state = await mockApi(page)
  await enterWorkout(page, state)
  const rows = page.locator('.set-card')
  await rows.nth(0).locator('input').nth(0).fill('60')
  await rows.nth(0).locator('input').nth(1).fill('10')
  await rows.nth(0).locator('.set-complete').click()
  await rows.nth(1).locator('.copy-set').click()
  await expect(rows.nth(1).locator('input').nth(1)).toHaveValue('10')
  await expect(rows.nth(1).locator('input').first()).toHaveValue('60')
  await rows.nth(1).locator('input').first().fill('55')
  await rows.nth(1).locator('input').nth(1).fill('8')
  await rows.nth(1).locator('.set-complete').click()
  await page.locator('.add-set').click()
  await expect(rows).toHaveCount(5)
  await rows.last().locator('.remove-set').click()
  await expect(rows).toHaveCount(4)
  await expect(page.locator('.progress-count')).toHaveText('2 / 4 组')
  await expect(page.locator('.action-progress')).toHaveText('2 / 4 组')
  await page.locator('.draft-button').click()
  await expect(page.locator('.start-button')).toHaveText('继续训练')
  expect(state.saved).toBeNull()
  await page.reload()
  await page.locator('.start-button').click()
  await expect(rows.nth(1).locator('input').first()).toHaveValue('55')
  await expect(page.locator('.set-complete.is-done')).toHaveCount(2)
  await checkVisual(page, testInfo, 'real-sets-restored')
  await page.locator('.complete-button').click()
  await expect(page.locator('.uni-modal__title')).toHaveText('提前结束并保存？')
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.getByRole('status').filter({ hasText: '训练已保存' })).toContainText('2 / 4 组')
  await page.getByText('查看训练历史', { exact: true }).click()
  await expect(page).toHaveURL(/pages\/history\/index/)
  await expect(page.locator('.history-page')).toContainText('真实训练验收')
  await page.getByRole('button', { name: '返回本次训练' }).click()
  await page.getByText('返回训练', { exact: true }).click()
  await expect(page.locator('.home-page')).toBeVisible()
  await expect(page.locator('.today-result')).toContainText('完成 2/4 组')
  expect(state.saved.sets.filter((s) => s.completed).map((s) => [s.weight, s.reps])).toEqual([
    [60, 10],
    [55, 8]
  ])
  expect(state.session.completionType).toBe('PARTIAL')
})
test('failed finish is retryable and never loses set inputs or duplicates the finished session', async ({
  page
}, testInfo) => {
  const state = await mockApi(page)
  await enterWorkout(page, state, 3)
  await page.locator('.action-complete').click()
  await expect(page.locator('.progress-count')).toHaveText('3 / 3 组')
  await expect(page.locator('.action-progress')).toHaveText('已完成 · 3 / 3 组')
  await expect(page.locator('.action-ring')).toHaveAttribute('aria-label', '已完成 1 / 1 个动作')
  await page.locator('.action-complete').click()
  await expect(page.locator('.progress-count')).toHaveText('0 / 3 组')
  await expect(page.locator('.action-ring')).toHaveAttribute('aria-label', '已完成 0 / 1 个动作')
  await expect(page.locator('.action-card--done')).toHaveCount(0)
  await page.locator('.action-complete').click()
  await page.locator('.workout-input input').first().fill('65')
  await expect(page.locator('.progress-count')).toHaveText('2 / 3 组')
  await expect(page.locator('.action-progress')).toHaveText('2 / 3 组')
  await expect(page.locator('.action-ring')).toHaveAttribute('aria-label', '已完成 0 / 1 个动作')
  await expect(page.locator('.complete-button')).toBeEnabled()
  await page.locator('.set-complete').first().click()
  state.failSave = true
  await page.locator('.complete-button').click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('uni-toast')).toContainText('保存暂时失败')
  await expect(page.locator('.workout-input input').first()).toHaveValue('65')
  state.failSave = false
  state.pauseSave = true
  await page.locator('.complete-button').click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.complete-button')).toContainText('正在保存')
  await expect(page.locator('.complete-button')).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('.request-check')).toHaveCount(0)
  await expect(page.locator('.set-complete').first()).toHaveAttribute('disabled', 'true')
  await expect(page.locator('.workout-input input').first()).toBeDisabled()
  await expect.poll(() => !!state.releaseSave).toBe(true)
  state.releaseSave()
  await expect(page.locator('.sync-status--saved')).toContainText('训练已保存')
  await expect(page.locator('uni-toast')).not.toBeVisible()
  await expect(page.locator('.request-check')).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.request-check')).toHaveCSS('animation-name', 'none')
  await page.screenshot({ path: testInfo.outputPath('workout-saved-feedback.png'), fullPage: true })
  await page.getByText('返回训练', { exact: true }).click()
  await expect(page.locator('.home-page')).toBeVisible()
  expect(state.saveCalls).toBe(2)
  expect(state.saved.sets).toHaveLength(3)
  expect(state.saved.sets[0].weight).toBe(65)
  await expect(page.locator('.start-button')).toHaveText('今日已训练完成')
  await expect(page.locator('.start-button')).toHaveAttribute('disabled', 'true')
  const encouragement = await page.locator('.today-result').textContent()
  await page.reload()
  await expect(page.locator('.today-result')).toHaveText(encouragement)
  await page.locator('.repeat-button').click()
  await expect(page.locator('.set-card')).toHaveCount(3)
  await expect(page.locator('.set-complete.is-done')).toHaveCount(0)
  expect(state.session.id).toBe(82)
})
test('discard requires confirmation and removes the draft without producing a completed training', async ({
  page
}) => {
  const state = await mockApi(page)
  await enterWorkout(page, state)
  await page.locator('.set-complete').first().click()
  await page.locator('.discard-button').click()
  await page.locator('.uni-modal__btn_default').click()
  await expect(page.locator('.workout-page')).toBeVisible()
  await page.locator('.discard-button').click()
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.home-page')).toBeVisible()
  expect(state.session.status).toBe('CANCELLED')
  expect(state.saved).toBeNull()
  await expect(page.locator('.today-result')).toHaveCount(0)
  await page.locator('.start-button').click()
  await expect(page.locator('.set-card')).toHaveCount(4)
  await expect(page.locator('.set-complete.is-done')).toHaveCount(0)
})
test('custom rest wheel cancels safely and starts the chosen duration only on confirmation', async ({
  page
}, testInfo) => {
  const state = await mockApi(page)
  await enterWorkout(page, state)
  await page.locator('.timer-custom').click()
  const sheet = page.getByRole('dialog', { name: '休息时长 · 秒' })
  const active = sheet.locator('.wd-picker-view-column__item--active')
  await expect(active).toHaveText('90')
  await sheet.locator('.uni-picker-view-group').dispatchEvent('wheel', { deltaY: 40 })
  await expect(active).toHaveText('95')
  await sheet.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.locator('.timer-display')).toHaveText('00:00')
  await page.locator('.timer-custom').click()
  await expect(active).toHaveText('90')
  await sheet.locator('.uni-picker-view-group').dispatchEvent('wheel', { deltaY: 40 })
  await expect(active).toHaveText('95')
  await page.screenshot({ path: testInfo.outputPath('rest-wheel.png') })
  await sheet.getByRole('button', { name: '开始休息', exact: true }).click()
  await expect(sheet).toHaveCount(0)
  await expect(page.locator('.timer-display')).toHaveText(/01:3[45]/)
  await page.locator('.timer-pause').click()
  await page.locator('.timer-custom').click()
  await expect(active).toHaveText('95')
  await sheet.getByRole('button', { name: '取消', exact: true }).click()
  await expect(page.locator('.timer-pause')).toHaveText('继续')
  await page.locator('.timer-reset').click()
})

test('timer pause freezes remaining seconds, continues and reset never triggers a reminder', async ({
  page
}) => {
  const state = await mockApi(page)
  await enterWorkout(page, state)
  await page.clock.install()
  await page.locator('.timer-preset').first().click()
  await page.clock.runFor(1000)
  await page.locator('.timer-pause').click()
  const remaining = await page.locator('.timer-display').innerText()
  await page.clock.runFor(60000)
  await expect(page.locator('.timer-display')).toHaveText(remaining)
  await expect(page.locator('.uni-modal')).not.toBeVisible()
  await page.locator('.timer-pause').click()
  await page.clock.runFor(1000)
  await expect(page.locator('.timer-display')).not.toHaveText(remaining)
  await page.locator('.timer-reset').click()
  await expect(page.locator('.timer-display')).toHaveText('00:00')
  await page.clock.runFor(90000)
  await expect(page.locator('.uni-modal')).not.toBeVisible()
})
test('a stale cloud version preserves local edits and blocks overwriting the other device', async ({
  page
}) => {
  const state = await mockApi(page)
  await enterWorkout(page, state)
  await expect.poll(() => state.session.version).toBeGreaterThan(0)
  state.session.version++
  await page.locator('.workout-input input').first().fill('72')
  await expect(page.locator('.conflict-card')).toBeVisible()
  await expect(page.locator('.workout-input input').first()).toHaveValue('72')
  await expect(page.locator('.complete-button')).toHaveAttribute('disabled', 'true')
  await expect(page.locator('.draft-button')).toHaveAttribute('disabled', 'true')
})

test('a lost draft response is retried with the same key after refresh without losing local edits', async ({
  page
}) => {
  const state = await mockApi(page)
  await enterWorkout(page, state)
  await expect.poll(() => state.session.version).toBeGreaterThan(0)
  state.dropDraftResponse = true
  await page.locator('.workout-input input').first().fill('72')
  await expect(page.locator('.sync-status')).toContainText('本机草稿已保留')
  page.on('dialog', (dialog) => dialog.accept())
  await page.reload()
  await expect(page.locator('.workout-input input').first()).toHaveValue('72')
  await expect(page.locator('.sync-status')).not.toContainText('响应中断')
  expect(state.session.id).toBe(81)
  expect(state.saved).toBeNull()
})
for (const mode of ['REPS_ONLY', 'DURATION'])
  test('record mode uses correct units ' + mode, async ({ page }) => {
    const state = await mockApi(page)
    state.recordModes[1] = mode
    await enterWorkout(page, state, 1)
    await expect(page.locator('.set-card input')).toHaveCount(1)
    await page.locator('.set-card input').fill(mode === 'DURATION' ? '45' : '12')
    await page.locator('.set-complete').click()
    await page.locator('.complete-button').click()
    await page.locator('.uni-modal__btn_primary').click()
    await page.getByText('返回训练', { exact: true }).click()
    await expect(page.locator('.home-page')).toBeVisible()
    expect(state.saved.sets[0].recordMode).toBe(mode)
    expect(state.saved.sets[0].weight).toBeNull()
    if (mode === 'DURATION') {
      expect(state.saved.sets[0].durationSeconds).toBe(45)
      expect(state.saved.sets[0].reps).toBeNull()
    } else expect(state.saved.sets[0].reps).toBe(12)
  })
