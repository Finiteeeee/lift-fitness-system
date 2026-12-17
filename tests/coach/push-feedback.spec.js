import { test, expect } from '@playwright/test'

test('coach send feedback follows the actual request, restores edits on error and prevents duplicate sends', async ({
  page
}, testInfo) => {
  const coach = { id: 9, username: '反馈教练', role: 'COACH', gymId: 1, status: 1 }
  const member = { id: 7, username: '反馈会员', goal: '增肌', role: 'MEMBER', status: 1 }
  let calls = 0,
    release,
    submitted
  await page.addInitScript(
    (value) => sessionStorage.setItem('lift.coach.session', JSON.stringify(value)),
    { accessToken: 'test-token', user: coach }
  )
  await page.route('http://127.0.0.1:5182/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/me') data = coach
    else if (path === '/api/coach/members') data = [member]
    else if (path === '/api/coach/member/7')
      data = { profile: member, trainingLimitations: '无', records: [] }
    else if (path === '/api/action/list')
      data = [{ id: 1, name: '卧推', equipment: '杠铃', targetMuscle: '胸部' }]
    else if (path === '/api/coach/push/history')
      data = { items: [], total: 0, page: 1, pageSize: 20 }
    else if (path === '/api/coach/push') {
      calls++
      submitted = route.request().postDataJSON()
      if (calls === 1) {
        await route.fulfill({ status: 500, json: { code: 500, msg: '发送暂时失败' } })
        return
      }
      await new Promise((resolve) => {
        release = resolve
      })
      data = { id: 1 }
    } else throw Error('Unexpected path: ' + path)
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/push?memberId=7')
  await expect(page.locator('.member-context')).toContainText('反馈会员')
  const name = page.getByPlaceholder('例如：周一胸部与三头训练')
  await name.fill('教练反馈测试计划')
  await page.locator('.table-tools .el-select').click()
  await page.getByRole('option').filter({ hasText: '卧推' }).click()
  await page.getByRole('button', { name: '添加动作', exact: true }).click()
  const send = page.locator('.send-plan-button')
  await send.click()
  await page.getByRole('dialog').getByRole('button', { name: '发送计划', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('发送暂时失败')
  await expect(send).toBeEnabled()
  await expect(name).toHaveValue('教练反馈测试计划')
  await expect(page.locator('.el-table__body')).toContainText('卧推')
  await send.click()
  await page.getByRole('dialog').getByRole('button', { name: '发送计划', exact: true }).click()
  await expect(send).toContainText('正在发送')
  await expect(page.locator('.send-result')).toHaveCount(0)
  await expect(send).toHaveClass(/is-loading/)
  await expect(name).toBeDisabled()
  await expect.poll(() => !!release).toBe(true)
  await page.clock.install()
  await page.clock.pauseAt(new Date())
  release()
  await expect(send).toContainText('已发送')
  await expect(page.locator('.send-check')).toBeVisible()
  await expect(page.getByRole('status')).toContainText('计划已发送，等待会员采纳或拒绝。')
  await expect(send).toBeDisabled()
  expect(calls).toBe(2)
  expect(submitted).toMatchObject({
    memberId: 7,
    planName: '教练反馈测试计划',
    actions: [{ actionId: 1, sets: 4, reps: 8, sortOrder: 0 }]
  })
  await page.screenshot({ path: testInfo.outputPath('send-success.png'), fullPage: true })
  await page.clock.runFor(1000)
  await expect(page).toHaveURL(/#\/history$/)
})

test('coach chart follows viewport resizing and disposes without observer errors', async ({
  page
}) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const user = { id: 9, username: '图表回归教练', role: 'COACH', gymId: 1, status: 1 }
  await page.addInitScript(
    (value) => sessionStorage.setItem('lift.coach.session', JSON.stringify(value)),
    { accessToken: 'test-token', user }
  )
  await page.route('http://127.0.0.1:5182/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    let data
    if (path === '/api/auth/me') data = user
    else if (path === '/api/coach/dashboard')
      data = {
        totalMembers: 1,
        activeMembers7: 1,
        pendingPushes: 0,
        accepted30: 1,
        rejected30: 0,
        followUps: [],
        activity: []
      }
    else if (path === '/api/coach/stats')
      data = {
        summary: {
          completedSessions: 1,
          trainingDays: 1,
          totalVolume: 320,
          trend: Array.from({ length: 7 }, (_, i) => ({
            date: '2026-10-' + (21 + i),
            volume: i === 6 ? 320 : 0
          }))
        },
        ranking: []
      }
    else if (path === '/api/coach/members') data = []
    else throw Error('Unexpected path: ' + path)
    await route.fulfill({ json: { code: 200, data } })
  })
  await page.goto('/#/')
  await expect(page.locator('.activity-chart canvas')).toBeVisible()
  for (const width of [390, 1280, 768, 430]) {
    await page.setViewportSize({ width, height: 1000 })
    await expect
      .poll(async () =>
        Math.abs(
          (await page.locator('.activity-chart canvas').boundingBox()).width -
            (await page.locator('.activity-chart').boundingBox()).width
        )
      )
      .toBeLessThan(2)
  }
  await page.getByRole('link', { name: '我的会员', exact: true }).click()
  await expect(page.locator('.activity-chart')).toHaveCount(0)
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  )
  expect(errors).toEqual([])
})
