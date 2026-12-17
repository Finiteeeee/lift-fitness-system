// Dual-client live verification against the isolated database only; never creates production demo accounts.
import { chromium, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
if (!process.env.MYSQL_PWD) throw new Error('Set MYSQL_PWD for isolated fixtures')
const base = 'http://127.0.0.1:8081',
  suffix = String(Date.now()).slice(-7),
  password = 'stage3-test-password'
const names = [
  `联调管理员_${suffix}`,
  `联调教练_${suffix}`,
  `联调会员_${suffix}`,
  `联调会员乙_${suffix}`
]
const sql = (statement) =>
  execFileSync(
    'mysql',
    [
      '-u',
      'root',
      '-h',
      '127.0.0.1',
      '-N',
      '--default-character-set=utf8mb4',
      'fitness_stage2_test',
      '-e',
      statement
    ],
    { encoding: 'utf8' }
  )
assert.equal(sql('SELECT DATABASE()').trim(), 'fitness_stage2_test')
async function api(path, token, body, expected = 200) {
  const res = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  const json = await res.json()
  assert.equal(res.status, expected, `${path}: ${json.msg}`)
  return json.data
}
const accounts = []
let browser
async function capture(page, path, fullPage = true) {
  await expect(page.locator('.el-message:visible, .uni-toast:visible')).toHaveCount(0)
  await expect(page.locator('.el-loading-mask:visible')).toHaveCount(0)
  await page.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
  })
  await page.screenshot({ path, fullPage, animations: 'disabled' })
}
await mkdir('.backups/stage3-visual', { recursive: true })
try {
  for (const username of names)
    accounts.push(await api('/api/auth/login', null, { username, password }))
  const [admin, coach, member, other] = accounts
  sql(
    `UPDATE user SET role='ADMIN' WHERE id=${admin.user.id}; UPDATE user SET role='COACH' WHERE id=${coach.user.id}; UPDATE user SET available_equipment='杠铃、哑铃',training_limitations='避免肩部过度外展',weekly_training_days=3 WHERE id=${member.user.id};`
  )
  for (const m of [member, other])
    await api('/api/admin/bind', admin.accessToken, { coachId: coach.user.id, memberId: m.user.id })
  const actions = await api('/api/action/list')
  sql(
    `INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) VALUES(${member.user.id},${actions[0].id},60,8,4,DATE_SUB(CURDATE(),INTERVAL 8 DAY)),(${other.user.id},${actions[0].id},40,10,3,CURDATE());`
  )
  browser = await chromium.launch()
  const web = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  for (const page of [web, mobile]) page.on('pageerror', (error) => errors.push(error.message))
  await web.goto('http://127.0.0.1:5182/#/login')
  await web.getByPlaceholder('请输入账号').fill(coach.user.username)
  await web.getByPlaceholder('请输入密码').fill(password)
  await web.getByRole('button', { name: '登录工作台' }).click()
  await expect(web.getByRole('heading', { name: '今天需要跟进' })).toBeVisible()
  await expect(web.locator('.summary-strip strong').first()).toHaveText('2')
  await capture(web, '.backups/stage3-visual/dashboard-desktop.png')
  await web.getByRole('link', { name: '我的会员', exact: true }).click()
  await web.locator('.person-link').filter({ hasText: member.user.username }).click()
  await expect(web.getByText('避免肩部过度外展', { exact: true })).toBeVisible()
  await expect(web.getByRole('cell', { name: actions[0].name, exact: true })).toBeVisible()
  await capture(web, '.backups/stage3-visual/member-detail.png')
  await web.getByRole('button', { name: '为该会员定制计划' }).click()
  await web.getByPlaceholder('例如：周一胸部与三头训练').fill('周一胸部定制 · 联调')
  await web.locator('.table-tools .el-select').click()
  await web.getByRole('option').filter({ hasText: actions[0].name }).first().click()
  await web.getByRole('button', { name: '添加动作' }).click()
  await web.locator('.el-input-number input').first().fill('5')
  await web.locator('.el-input-number input').first().press('Tab')
  await web.locator('.el-input-number input').nth(1).fill('10')
  await web.locator('.el-input-number input').nth(1).press('Tab')
  await web
    .getByPlaceholder('说明选择这些动作的原因、负荷建议与注意事项')
    .fill('先做充分热身，按肩部情况调整活动范围。')
  await capture(web, '.backups/stage3-visual/push-editor.png')
  await web.getByRole('button', { name: '发送定制计划' }).click()
  const sent = web.waitForResponse(
    (r) => r.url().endsWith('/api/coach/push') && r.request().method() === 'POST'
  )
  await web.getByRole('button', { name: '发送计划', exact: true }).click()
  const push = (await (await sent).json()).data
  await expect(web.getByRole('cell', { name: '待处理', exact: true })).toBeVisible()
  assert.equal(await api('/api/push/unread-count', member.accessToken), 1)

  await mobile.goto('http://127.0.0.1:5183/#/pages/login/login')
  await mobile.locator('.field-input input').nth(0).fill(member.user.username)
  await mobile.locator('.field-input input').nth(1).fill(password)
  await mobile.locator('.submit-button').click()
  await expect(mobile.locator('.inbox-entry')).toContainText('1 条未读')
  await mobile.locator('.inbox-entry').click()
  await mobile.locator('.push-card .detail-button').first().click()
  await expect(mobile.locator('.push-action')).toContainText('5 组 × 10 次')
  await expect(mobile.locator('.accept-button')).toBeEnabled()
  await capture(mobile, '.backups/stage3-visual/member-inbox.png')
  await mobile.locator('.accept-button').click()
  await mobile.getByText('确认采纳', { exact: true }).click()
  await expect(mobile.locator('.push-card .status')).toHaveText('已采纳')
  const current = await api('/api/plan/current', member.accessToken)
  assert.equal(current.planName, '周一胸部定制 · 联调')
  assert.equal(current.actions[0].sets, 5)
  await mobile.getByText('今日训练', { exact: true }).click()
  await expect(mobile.locator('.exercise-card')).toContainText('5 组 × 10 次')
  await capture(mobile, '.backups/stage3-visual/accepted-home.png')
  await web.getByRole('button', { name: '刷新反馈' }).click()
  await expect(web.getByRole('cell', { name: '已采纳', exact: true })).toBeVisible()

  await api('/api/coach/push', coach.accessToken, {
    memberId: member.user.id,
    planName: '替代器械计划 · 联调',
    coachNote: '可以先沟通器械条件',
    actions: [{ actionId: actions[1].id, sets: 3, reps: 12, sortOrder: 0 }]
  })
  await mobile.locator('.app-tabbar__item').filter({ hasText: '我的' }).click()
  await mobile.locator('.inbox-entry').click()
  await mobile.locator('.push-card .detail-button').first().click()
  await mobile.locator('.reason-input textarea').fill('目前没有对应器械')
  await mobile.locator('.reject-button').click()
  await mobile.getByText('确认拒绝', { exact: true }).click()
  await expect(mobile.locator('.push-card .status').first()).toHaveText('已拒绝')
  assert.equal((await api('/api/plan/current', member.accessToken)).id, current.id)
  await web.getByRole('button', { name: '刷新反馈' }).click()
  await expect(web.getByRole('cell', { name: '已拒绝', exact: true })).toBeVisible()
  await expect(web.getByText('会员回复：目前没有对应器械')).toBeVisible()
  await capture(web, '.backups/stage3-visual/push-feedback.png')
  await api(`/api/push/accept/${push.id}`, other.accessToken, {}, 403)
  await web.getByRole('link', { name: '教练首页', exact: true }).click()
  for (const width of [900, 390]) {
    await web.setViewportSize({ width, height: 1000 })
    await expect(web.getByRole('heading', { name: '今天需要跟进' })).toBeVisible()
    await capture(web, `.backups/stage3-visual/dashboard-${width}.png`)
    const overflow = await web.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      elements: [...document.querySelectorAll('body *')]
        .map((e) => ({
          tag: e.tagName,
          class: e.className?.toString(),
          right: e.getBoundingClientRect().right,
          width: e.getBoundingClientRect().width
        }))
        .filter((e) => e.right > innerWidth + 1)
        .slice(0, 20)
    }))
    assert.ok(overflow.scroll <= width + 1, JSON.stringify(overflow))
  }
  const adminPage = await browser.newPage()
  await adminPage.goto('http://127.0.0.1:5182/#/login')
  await adminPage.getByPlaceholder('请输入账号').fill(admin.user.username)
  await adminPage.getByPlaceholder('请输入密码').fill(password)
  await adminPage.getByRole('button', { name: '登录工作台' }).click()
  await expect(adminPage.getByRole('heading', { name: '账号与教练绑定' })).toBeVisible()
  await expect(adminPage.getByRole('heading', { name: '当前有效绑定' })).toBeVisible()
  assert.deepEqual(errors, [])
  console.log(
    'PASS: coach Web push → member preview/accept → current plan → coach feedback; rejection preserves plan; dashboard, admin and responsive views verified'
  )
} finally {
  await browser?.close()
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every((id) => Number.isSafeInteger(id)))
    const list = ids.join(',')
    sql(
      `DELETE FROM coach_member WHERE created_by IN (${list}); DELETE FROM plan_push WHERE coach_id IN (${list}) OR member_id IN (${list}); UPDATE user SET active_plan_id=NULL WHERE id IN (${list}); DELETE FROM record WHERE user_id IN (${list}); UPDATE plan SET origin_plan_id=NULL WHERE user_id IN (${list}); DELETE FROM plan WHERE user_id IN (${list}); DELETE FROM user WHERE id IN (${list});`
    )
  }
  console.log('Isolated stage-3 fixtures cleaned')
}
