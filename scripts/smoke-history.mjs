// Real two-client verification. Fixtures are confined to fitness_stage2_test and cleaned in finally.
import { chromium, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
if (!process.env.MYSQL_PWD) throw new Error('Set MYSQL_PWD locally')
const base = 'http://127.0.0.1:8081',
  password = 'stage4-test-password',
  suffix = Date.now()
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
const accounts = []
async function api(path, token, body, expected = 200) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  const result = await response.json()
  assert.equal(response.status, expected, `${path}: ${result.msg}`)
  return result.data
}
let browser
const output = '.backups/history-visual'
await mkdir(output, { recursive: true })
try {
  for (const role of ['教练', '会员', '其他会员'])
    accounts.push(
      await api('/api/auth/login', null, { username: '历史联调' + role + '_' + suffix, password })
    )
  const [coach, member, other] = accounts
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id}; INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id});`
  )
  const actions = await api('/api/action/list')
  const plan = await api('/api/plan/create', member.accessToken, {
    planName: '历史联调计划',
    actions: [
      { actionId: actions[1].id, sets: 2, reps: 10, sortOrder: 0 },
      { actionId: actions[0].id, sets: 4, reps: 8, sortOrder: 1 }
    ]
  })
  const session = await api('/api/workout/start', member.accessToken, {
    planId: plan.id,
    requestId: 'history_smoke_' + suffix
  })
  await api('/api/workout/complete', member.accessToken, {
    sessionId: session.id,
    records: [
      { actionId: actions[0].id, weight: 60, sets: 3, reps: 8 },
      { actionId: actions[1].id, weight: 20, sets: 2, reps: 10 }
    ]
  })
  sql(`UPDATE plan SET plan_name='后来修改的计划名' WHERE id=${plan.id}`)
  const history = await api('/api/workout/history', member.accessToken)
  assert.equal(history.total, 1)
  assert.equal(Number(history.items[0].totalVolume), 1840)
  assert.equal(history.items[0].planName, '历史联调计划')
  const detail = await api('/api/workout/detail/' + session.id, member.accessToken)
  assert.equal(detail.records[0].actionId, actions[1].id)
  assert.equal(detail.records[1].plannedSets, 4)
  await api('/api/workout/detail/' + session.id, other.accessToken, undefined, 403)
  assert.equal(
    (await api(`/api/coach/member/${member.user.id}/workouts`, coach.accessToken)).total,
    1
  )
  browser = await chromium.launch()
  const errors = []
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
  mobile.on('pageerror', (e) => errors.push(e.message))
  await mobile.goto('http://localhost:5173/#/pages/login/login')
  await mobile.locator('.field-input input').nth(0).fill(member.user.username)
  await mobile.locator('.field-input input').nth(1).fill(password)
  await mobile.locator('.submit-button').click()
  await expect(mobile).toHaveURL(/pages\/mine\/index/)
  await mobile.locator('.history-entry').click()
  await expect(mobile.locator('.history-card')).toContainText('历史联调计划')
  await expect(mobile.locator('uni-toast:visible')).toHaveCount(0)
  await mobile.screenshot({ path: output + '/member-list.png', fullPage: true })
  await mobile.locator('.history-card').click()
  await expect(mobile.locator('.summary-value')).toHaveText(['2', '1,840'])
  await expect(mobile.locator('.record-name')).toHaveText([actions[1].name, actions[0].name])
  await expect(mobile.locator('.record-footer').last()).toContainText('开始时计划 4组 × 8次')
  await mobile.screenshot({ path: output + '/member-detail.png', fullPage: true })
  const web = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  web.on('pageerror', (e) => errors.push(e.message))
  web.on('console', (msg) => {
    if (/Failed to resolve component|Unhandled error/.test(msg.text())) errors.push(msg.text())
  })
  await web.goto('http://127.0.0.1:5184/#/login')
  await web.getByPlaceholder('请输入账号').fill(coach.user.username)
  await web.getByPlaceholder('请输入密码').fill(password)
  await web.getByRole('button', { name: '登录工作台', exact: true }).click()
  await expect(web).toHaveURL(/#\/$/)
  await web.goto(`http://127.0.0.1:5184/#/member/${member.user.id}`)
  await web.getByRole('button', { name: '查看训练' }).click()
  await expect(web.locator('.workout-drawer')).toContainText('1,840')
  await expect(web.locator('.actual-prescription').last()).toHaveText('60 kg · 3 组 × 8 次')
  await expect(web.getByRole('dialog')).toBeVisible()
  await expect(web.locator('.el-drawer')).toHaveCSS('transform', 'none')
  await web.screenshot({ path: output + '/coach-detail.png', fullPage: true })
  await web.setViewportSize({ width: 390, height: 1000 })
  await web.screenshot({ path: output + '/coach-detail-390.png', fullPage: true })
  assert.ok(await web.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  sql(
    `UPDATE coach_member SET status='ENDED' WHERE coach_id=${coach.user.id} AND member_id=${member.user.id}`
  )
  await api(
    `/api/coach/member/${member.user.id}/workout/${session.id}`,
    coach.accessToken,
    undefined,
    403
  )
  assert.deepEqual(errors, [])
  console.log(
    'PASS: real member/coach history and 1840 kg match; snapshot survives rename; owner and binding permissions enforced'
  )
} finally {
  await browser?.close()
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every((id) => Number.isSafeInteger(id)))
    const list = ids.join(',')
    sql(
      `DELETE FROM coach_member WHERE created_by IN (${list}); DELETE FROM plan_push WHERE coach_id IN (${list}); UPDATE user SET active_plan_id=NULL WHERE id IN (${list}); DELETE FROM record WHERE user_id IN (${list}); DELETE FROM workout_session WHERE user_id IN (${list}); UPDATE plan SET origin_plan_id=NULL WHERE user_id IN (${list}); DELETE FROM plan WHERE user_id IN (${list}); DELETE FROM recommendation WHERE member_id IN (${list}) OR requested_by IN (${list}); DELETE FROM user WHERE id IN (${list});`
    )
  }
  console.log('Isolated history fixtures cleaned')
}
