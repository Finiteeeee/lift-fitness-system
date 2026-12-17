import { test, expect } from '@playwright/test'
test('follow-up link filters only enabled inactive members and opens customization', async ({
  page
}) => {
  const user = { id: 9, username: '看板教练', role: 'COACH', gymId: 1, status: 1 }
  await page.addInitScript((v) => sessionStorage.setItem('lift.coach.session', JSON.stringify(v)), {
    accessToken: 'dashboard-test',
    user
  })
  const member = { id: 7, username: '需要跟进', status: 1, trainingDays7: 0, lastTrainDate: null }
  let recommendationRequests = 0
  let submitted
  await page.route('http://127.0.0.1:5182/api/**', async (route) => {
    const p = new URL(route.request().url()).pathname
    let data
    if (p === '/api/auth/me') data = user
    else if (p === '/api/coach/dashboard')
      data = {
        totalMembers: 3,
        activeMembers7: 1,
        pendingPushes: 0,
        accepted30: 0,
        rejected30: 0,
        followUps: [member],
        activity: []
      }
    else if (p === '/api/coach/stats')
      data = { summary: { completedSessions: 0, totalVolume: 0, trend: [] }, ranking: [] }
    else if (p === '/api/coach/members')
      data = [
        member,
        { ...member, id: 8, username: '停用会员', status: 0 },
        { ...member, id: 10, username: '活跃会员', trainingDays7: 1 }
      ]
    else if (p === '/api/coach/member/7') data = { profile: member, records: [] }
    else if (p === '/api/action/list')
      data = [{ id: 1, name: '杠铃卧推', targetMuscle: '胸', equipment: '杠铃' }]
    else if (p === '/api/recommend/plan') {
      recommendationRequests += 1
      data = {
        recommendationId: recommendationRequests === 1 ? 42 : 43,
        ruleVersion: 'lift-rule-v1',
        planName: '规则建议',
        reasons: ['建议基准日期：2026-11-01'],
        warnings: [],
        actions: [
          {
            actionId: 1,
            name: '杠铃卧推',
            sets: 3,
            reps: 10,
            sortOrder: 0,
            score: 46,
            reasons: ['已确认器械']
          }
        ]
      }
      if (recommendationRequests > 1) {
        data.reasons = ['当前器械下没有可用动作']
        data.actions = []
      }
    } else if (p === '/api/coach/push') {
      submitted = route.request().postDataJSON()
      data = { id: 1 }
    } else if (p === '/api/coach/push/history') {
      data = { items: [], total: 0 }
    } else throw Error(p)
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/')
  await expect(page.getByText('已完成场次口径')).toHaveCount(0)
  await page.getByRole('link', { name: '查看全部待跟进会员' }).click()
  await expect(page).toHaveURL(/members\?filter=follow/)
  await expect(page.getByRole('heading', { name: '我的会员' })).toBeVisible()
  await expect(page.locator('.el-table')).toContainText('需要跟进')
  await expect(page.locator('.el-table')).not.toContainText('停用会员')
  await expect(page.locator('.el-table')).not.toContainText('活跃会员')
  await page.getByRole('button', { name: '定制计划' }).click()
  await expect(page).toHaveURL(/push\?memberId=7/)
  await expect(page.locator('.member-context')).toContainText('需要跟进')
  const recommend = page.getByRole('button', { name: '获取算法建议' })
  const name = page.getByPlaceholder('例如：周一胸部与三头训练')
  await expect(recommend).toBeEnabled()
  await name.fill('教练手写计划名')
  await recommend.click()
  await expect(page.getByRole('dialog')).toContainText('替换计划名称')
  await expect(name).toBeDisabled()
  await page.getByRole('button', { name: '保留当前内容' }).click()
  await expect(name).toBeEnabled()
  await expect(name).toHaveValue('教练手写计划名')
  expect(recommendationRequests).toBe(0)
  await recommend.click()
  await page.getByRole('button', { name: '获取并替换' }).click()
  await expect(page.locator('.intervention-summary')).toContainText('调整组次0个')
  await page.getByRole('spinbutton').first().fill('5')
  await page.getByRole('spinbutton').first().blur()
  await expect(page.locator('.intervention-summary')).toContainText('调整组次1个')
  await page.getByRole('button', { name: '获取算法建议' }).click()
  await page.getByRole('button', { name: '获取并替换' }).click()
  await expect(page.getByText('当前器械下没有可用动作')).toBeVisible()
  await expect(page.getByPlaceholder('例如：周一胸部与三头训练')).toHaveValue('规则建议')
  await expect(page.getByRole('spinbutton').first()).toHaveValue('5')
  await expect(page.locator('.intervention-summary')).toContainText('新增0个、移除0个、调整组次1个')
  await page.getByRole('button', { name: '发送定制计划' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '发送计划', exact: true }).click()
  await expect
    .poll(() => submitted)
    .toMatchObject({
      recommendationId: 42,
      actions: [{ actionId: 1, sets: 5, reps: 10 }]
    })
})
