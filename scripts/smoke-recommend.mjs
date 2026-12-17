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
const output = '.backups/stage4-visual'
async function capture(page, name) {
  await expect(
    page.locator('.el-message:visible,.uni-toast:visible,.el-loading-mask:visible')
  ).toHaveCount(0)
  await page.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
  })
  await page.screenshot({ path: `${output}/${name}.png`, fullPage: true, animations: 'disabled' })
}
await mkdir(output, { recursive: true })
try {
  for (const role of ['教练', '会员'])
    accounts.push(
      await api('/api/auth/login', null, { username: `推荐联调${role}_${suffix}`, password })
    )
  const [coach, member] = accounts
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id}; INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id});`
  )
  const profile = {
    goal: '增肌',
    fitnessLevel: 'INTERMEDIATE',
    weeklyTrainingDays: 3,
    availableEquipment: '杠铃、深蹲架、训练凳、哑铃、绳索器械',
    trainingLimitations: '无'
  }
  await api('/api/profile', member.accessToken, profile)
  sql(
    `INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) SELECT ${member.user.id},id,60,8,4,DATE_SUB(CURDATE(),INTERVAL 14 DAY) FROM action WHERE name='深蹲';`
  )
  sql(
    `INSERT INTO record(user_id,action_id,weight,reps,sets,train_date) SELECT ${member.user.id},id,40,8,3,DATE_SUB(CURDATE(),INTERVAL 3 DAY) FROM action WHERE name='卧推';`
  )
  const recommendation = await api('/api/recommend/plan', coach.accessToken, {
    memberId: member.user.id
  })
  assert.equal(recommendation.actions[0].name, '深蹲')
  assert.ok(recommendation.actions[0].reasons.some((r) => r.includes('14天')))
  browser = await chromium.launch()
  const web = await browser.newPage({ viewport: { width: 1440, height: 1050 } })
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  for (const page of [web, mobile]) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (/Failed to resolve component|Unhandled error|Invalid prop/.test(m.text()))
        errors.push(m.text())
    })
  }
  await web.goto('http://127.0.0.1:5182/#/login')
  await web.getByPlaceholder('请输入账号').fill(coach.user.username)
  await web.getByPlaceholder('请输入密码').fill(password)
  await web.getByRole('button', { name: '登录工作台' }).click()
  await expect(web.getByRole('heading', { name: '会员活跃度排行' })).toBeVisible()
  await web.goto(`http://127.0.0.1:5182/#/push?memberId=${member.user.id}`)
  await web.getByRole('button', { name: '获取算法建议' }).click()
  await expect(web.locator('.recommendation-explanation')).toContainText('lift-rule-v1')
  await expect(web.locator('.el-input-number')).toHaveCount(recommendation.actions.length * 2)
  await web.locator('summary').click()
  await expect(web.locator('.recommendation-explanation')).toContainText('14天')
  await web.locator('.el-input-number input').first().fill('2')
  await web.locator('.el-input-number input').first().press('Tab')
  await capture(web, 'algorithm-editor')
  // A changed restriction produces no automatic actions and MUST preserve the coach's edits.
  await api('/api/profile', member.accessToken, { ...profile, trainingLimitations: '肩部不适' })
  await web.getByRole('button', { name: '获取算法建议' }).click()
  await web.getByRole('button', { name: '获取并替换', exact: true }).click()
  await expect(web.locator('.recommendation-explanation')).toContainText('教练先评估')
  await expect(web.locator('.el-input-number input').first()).toHaveValue('2')
  await api('/api/profile', member.accessToken, profile)
  // Re-fetch a current usable suggestion before sending; edit remains a deliberate coach decision.
  await web.getByRole('button', { name: '获取算法建议' }).click()
  await web.getByRole('button', { name: '获取并替换', exact: true }).click()
  await expect(web.locator('.recommendation-explanation')).toContainText('评分')
  await web.locator('.el-input-number input').first().fill('2')
  await web.locator('.el-input-number input').first().press('Tab')
  await web.getByRole('button', { name: '发送定制计划', exact: true }).click()
  await web.getByRole('button', { name: '发送计划', exact: true }).click()
  await expect(web.getByRole('cell', { name: '待处理', exact: true })).toBeVisible()
  await mobile.goto(
    (process.env.LIFT_MEMBER_URL || 'http://127.0.0.1:5183') + '/#/pages/login/login'
  )
  await mobile.locator('.field-input input').nth(0).fill(member.user.username)
  await mobile.locator('.field-input input').nth(1).fill(password)
  await mobile.locator('.submit-button').click()
  await mobile.locator('.inbox-entry').click()
  await mobile.locator('.detail-button').click()
  await mobile.locator('.accept-button').click()
  await mobile.getByText('确认采纳', { exact: true }).click()
  await expect(mobile.locator('.status')).toHaveText('已采纳')
  const currentPlan = await api('/api/plan/current', member.accessToken)
  const auditId = Number(
    sql(`SELECT recommendation_id FROM plan WHERE id=${currentPlan.id}`).trim()
  )
  assert.ok(auditId > 0)
  assert.equal(
    Number(
      sql(
        `SELECT JSON_EXTRACT(result_snapshot,'$.actions[0].sets') FROM recommendation WHERE id=${auditId}`
      ).trim()
    ),
    3
  )
  assert.equal(currentPlan.actions[0].sets, 2)
  await mobile.getByText('今日训练', { exact: true }).click()
  await mobile.locator('.start-button').click()
  await expect(mobile.locator('.complete-button')).toBeDisabled()
  const cards = mobile.locator('.action-card')
  await expect(cards).toHaveCount(recommendation.actions.length)
  for (let i = 0; i < recommendation.actions.length; i++) {
    const inputs = cards.nth(i).locator('.input-field input')
    await inputs.nth(0).fill('20')
    await inputs.nth(1).fill('8')
    await inputs.nth(2).fill('2')
  }
  for (const box of await mobile.locator('.action-complete').all()) await box.click()
  await expect(mobile.locator('.complete-button')).toBeEnabled()
  await mobile.locator('.complete-button').click()
  await expect(mobile.locator('.start-button')).toBeVisible()
  await expect(mobile).not.toHaveURL(/pages\/workout\/index/)
  const stats = await api('/api/stats/me', member.accessToken)
  const expectedVolume = recommendation.actions.length * 320
  assert.equal(stats.completedSessions, 1)
  assert.equal(stats.trainingDays, 1)
  assert.equal(Number(stats.totalVolume), expectedVolume)
  assert.equal(stats.trend.length, 7)
  assert.equal(Number(stats.trend[6].volume), expectedVolume)
  await mobile.locator('.app-tabbar__item').filter({ hasText: '我的' }).click()
  await expect(mobile.locator('.stat-value').first()).toHaveText('1')
  await expect(mobile.locator('.trend-column')).toHaveCount(7)
  await mobile.locator('.profile-card').scrollIntoViewIfNeeded()
  await capture(mobile, 'member-real-stats')
  await mobile.locator('.status-card').click()
  await expect(mobile.locator('.profile-textarea textarea').first()).toHaveValue(
    profile.availableEquipment
  )
  await capture(mobile, 'training-profile')
  await web.getByRole('link', { name: '教练首页', exact: true }).click()
  await expect(web.getByRole('heading', { name: '会员活跃度排行' })).toBeVisible()
  const coachStats = await api('/api/coach/stats', coach.accessToken)
  assert.equal(coachStats.ranking[0].memberId, member.user.id)
  assert.equal(Number(coachStats.ranking[0].volume7), expectedVolume)
  await capture(web, 'coach-real-trend')
  await web.setViewportSize({ width: 390, height: 1000 })
  await capture(web, 'coach-trend-390')
  assert.ok(await web.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  assert.deepEqual(errors, [])
  console.log(
    `PASS: explainable recommendation → coach adjustment → push/accept → completed workout → member & coach statistics (${expectedVolume} kg); restriction fallback preserves edits`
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
  console.log('Isolated stage-4 fixtures cleaned')
}
