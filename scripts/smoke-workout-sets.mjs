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
const output = '.backups/workout-sets-visual'
await mkdir(output, { recursive: true })
try {
  for (const role of ['教练', '会员'])
    accounts.push(
      await api('/api/auth/login', null, { username: '逐组联调' + role + '_' + suffix, password })
    )
  const [coach, member] = accounts
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id}; INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id});`
  )
  const actions = await api('/api/action/list')
  const plan = await api('/api/plan/create', member.accessToken, {
    planName: '逐组真实验收',
    actions: [{ actionId: actions[0].id, sets: 4, reps: 8, sortOrder: 0 }]
  })
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('http://localhost:5173/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(member.user.username)
  await page.locator('.field-input input').nth(1).fill(password)
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toHaveText(member.user.username)
  await page.locator('.app-tabbar__item').filter({ hasText: '训练' }).click()
  await expect(page.locator('.headline .page-title')).toHaveText('逐组真实验收')
  await page.locator('.start-button').click()
  await expect(page.locator('.set-card')).toHaveCount(4)
  const rows = page.locator('.set-card')
  await rows.nth(0).locator('input').first().fill('60')
  await rows.nth(0).locator('input').nth(1).fill('10')
  await rows.nth(0).locator('.set-complete').click()
  await rows.nth(1).locator('input').first().fill('55')
  await rows.nth(1).locator('input').nth(1).fill('8')
  await rows.nth(1).locator('.set-complete').click()
  await page.locator('.draft-button').click()
  await expect(page.locator('.start-button')).toHaveText('继续训练')
  assert.equal((await api('/api/workout/history', member.accessToken)).total, 0)
  assert.equal(Number((await api('/api/stats/me', member.accessToken)).totalVolume), 0)
  await page.reload()
  await page.locator('.start-button').click()
  await expect(rows.nth(1).locator('input').first()).toHaveValue('55')
  await expect(page.locator('.set-complete.is-done')).toHaveCount(2)
  await rows.first().scrollIntoViewIfNeeded()
  await page.screenshot({ path: output + '/sets-restored.png' })
  await page.locator('.complete-button').click()
  await expect(page.locator('.uni-modal__title')).toHaveText('提前结束并保存？')
  await page.locator('.uni-modal__btn_primary').click()
  await expect(page.locator('.today-result')).toContainText('完成 2/4 组')
  const history = await api('/api/workout/history', member.accessToken)
  assert.equal(history.total, 1)
  const detail = await api('/api/workout/detail/' + history.items[0].id, member.accessToken)
  assert.equal(detail.session.completionType, 'PARTIAL')
  assert.equal(Number(detail.session.totalVolume), 1040)
  assert.deepEqual(
    detail.records[0].setRecords.map((s) => [Number(s.weight), s.reps]),
    [
      [60, 10],
      [55, 8]
    ]
  )
  assert.equal(Number((await api('/api/stats/me', member.accessToken)).totalVolume), 1040)
  await page.locator('.app-tabbar__item').filter({ hasText: '我的' }).click()
  await page.locator('.history-entry').click()
  await expect(page.locator('.history-completion')).toContainText('提前结束 · 完成 2/4 组')
  await page.locator('.history-card').click()
  await expect(page.locator('.actual-set')).toHaveCount(2)
  await expect(page.locator('.actual-set').last()).toContainText('55 kg × 8 次')
  await page.locator('.actual-sets').scrollIntoViewIfNeeded()
  await page.screenshot({ path: output + '/member-history.png' })
  const web = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  web.on('pageerror', (e) => errors.push(e.message))
  await web.goto('http://127.0.0.1:5184/#/login')
  await web.getByPlaceholder('请输入账号').fill(coach.user.username)
  await web.getByPlaceholder('请输入密码').fill(password)
  await web.getByRole('button', { name: '登录工作台', exact: true }).click()
  await expect(web).toHaveURL(/#\/$/)
  await web.goto(`http://127.0.0.1:5184/#/member/${member.user.id}`)
  await web.getByRole('button', { name: '查看训练' }).click()
  await expect(web.locator('.workout-drawer')).toContainText('提前结束')
  await expect(web.locator('.actual-prescription')).toHaveText([
    '第1组 · 60kg × 10次',
    '第2组 · 55kg × 8次'
  ])
  await web.screenshot({ path: output + '/coach-history.png' })
  assert.deepEqual(errors, [])
  console.log(
    'PASS real HTTP/browser: different loads, draft resume, partial 2/4, member/coach history and 1040kg stats agree; no mocked business APIs'
  )
} finally {
  await browser?.close()
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every(Number.isSafeInteger))
    const list = ids.join(',')
    sql(
      `DELETE FROM coach_member WHERE created_by IN (${list}); UPDATE user SET active_plan_id=NULL WHERE id IN (${list}); DELETE FROM record WHERE user_id IN (${list}); DELETE FROM workout_session WHERE user_id IN (${list}); DELETE FROM plan WHERE user_id IN (${list}); DELETE FROM user WHERE id IN (${list});`
    )
  }
  console.log('Isolated set fixtures cleaned')
}
