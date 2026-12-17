import { test, expect } from '@playwright/test'

test('inbox previews plans, accepts one and rejects another without losing the current plan', async ({
  page
}) => {
  const user = {
    id: 7,
    username: '消息验收会员',
    role: 'MEMBER',
    gymId: 1,
    activePlanId: null,
    goal: '增肌'
  }
  const messages = [1, 2].map((id) => ({
    id,
    memberId: 7,
    coachName: '测试教练',
    planName: `定制训练${id}`,
    status: 'PENDING',
    coachNote: '注意控制动作速度',
    rejectReason: '',
    acceptedPlanId: null,
    sentAt: '2026-10-26T10:00:00',
    readAt: null,
    actions: [
      {
        actionId: 1,
        actionName: '卧推',
        targetMuscle: '胸部',
        equipment: '杠铃',
        sets: 4,
        reps: 8,
        sortOrder: 0
      }
    ]
  }))
  let accepted = 0,
    rejected = 0
  await page.route('http://localhost:8080/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const id = Number(path.split('/').at(-1))
    let data
    if (path === '/api/auth/login') data = { accessToken: 'mock-member', user, expiresIn: 7200 }
    else if (path === '/api/auth/me') data = user
    else if (path === '/api/stats/me')
      data = { trainingDays: 0, completedSessions: 0, totalVolume: 0, legacyRecords: 0, trend: [] }
    else if (path === '/api/push/unread-count')
      data = messages.filter((m) => !m.readAt && m.status === 'PENDING').length
    else if (path === '/api/push/list')
      data = {
        items: messages,
        total: 2,
        unreadCount: messages.filter((m) => !m.readAt && m.status === 'PENDING').length,
        page: 1,
        pageSize: 20
      }
    else if (path.startsWith('/api/push/detail/')) data = messages.find((m) => m.id === id)
    else if (path.startsWith('/api/push/read/')) {
      messages.find((m) => m.id === id).readAt = '2026-10-26T10:01:00'
      data = null
    } else if (path.startsWith('/api/push/accept/')) {
      const item = messages.find((m) => m.id === id)
      item.status = 'ACCEPTED'
      item.acceptedPlanId = 42
      user.activePlanId = 42
      accepted++
      data = item
    } else if (path.startsWith('/api/push/reject/')) {
      const item = messages.find((m) => m.id === id)
      item.status = 'REJECTED'
      item.rejectReason = route.request().postDataJSON().reason
      rejected++
      data = item
    } else if (path === '/api/workout/today')
      data = { date: '2026-10-31', full: false, partial: false, draftId: null }
    else throw new Error(`Unexpected endpoint ${path}`)
    await route.fulfill({ json: { code: 200, msg: '成功', data } })
  })
  await page.goto('/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(user.username)
  await page.locator('.field-input input').nth(1).fill('test-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.inbox-entry')).toContainText('2 条未读')
  await page.locator('.inbox-entry').click()
  await expect(page.locator('.push-card')).toHaveCount(2)
  await page.locator('.push-card').first().locator('.detail-button').click()
  await expect(page.locator('.push-action')).toContainText('卧推')
  await page.locator('.accept-button').click()
  await page.getByText('确认采纳', { exact: true }).click()
  await expect(page.locator('.push-card').first().locator('.status')).toHaveText('已采纳')
  await page.locator('.push-card').nth(1).locator('.detail-button').click()
  await page.locator('.reason-input textarea').fill('器械不合适')
  await page.locator('.reject-button').click()
  await page.getByText('确认拒绝', { exact: true }).click()
  await expect(page.locator('.push-card').nth(1).locator('.status')).toHaveText('已拒绝')
  expect(user.activePlanId).toBe(42)
  expect(accepted).toBe(1)
  expect(rejected).toBe(1)
})
