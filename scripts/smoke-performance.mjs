import { chromium, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
assert.ok(process.env.MYSQL_PWD, 'Set MYSQL_PWD locally')
const sql = (q) =>
  execFileSync(
    'mysql',
    [
      '-uroot',
      '-h127.0.0.1',
      '-N',
      '--default-character-set=utf8mb4',
      'fitness_stage2_test',
      '-e',
      q
    ],
    { encoding: 'utf8' }
  )
assert.equal(sql('SELECT DATABASE()').trim(), 'fitness_stage2_test')
const ids = [],
  base = 'http://127.0.0.1:8081',
  password = 'performance-test-password'
async function api(path, token, body) {
  const r = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  const v = await r.json()
  assert.equal(r.status, 200, v.msg)
  return v.data
}
let browser
try {
  const member = await api('/api/auth/login', null, {
    username: 'performance_member_' + Date.now(),
    password
  })
  ids.push(member.user.id)
  let coach = await api('/api/auth/login', null, {
    username: 'performance_coach_' + Date.now(),
    password
  })
  ids.push(coach.user.id)
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id};INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id})`
  )
  coach = await api('/api/auth/login', null, {
    username: coach.user.username,
    password,
    client: 'coach-web'
  })
  const action = (await api('/api/action/list')).find((a) => a.recordMode === 'WEIGHT_REPS')
  assert.ok(action)
  for (const [offset, reps] of [
    [1, 8],
    [0, 10]
  ]) {
    const key = 'performance-' + Date.now() + '-' + offset
    sql(
      `INSERT INTO workout_session(user_id,started_at,completed_at,status,request_id,record_format) VALUES(${member.user.id},DATE_SUB(NOW(),INTERVAL ${offset} DAY),DATE_SUB(NOW(),INTERVAL ${offset} DAY),'COMPLETED','${key}','SET')`
    )
    const id = Number(
      sql(
        `SELECT id FROM workout_session WHERE user_id=${member.user.id} AND request_id='${key}'`
      ).trim()
    )
    sql(
      `INSERT INTO workout_set(session_id,action_id,client_set_id,set_number,record_mode,weight,reps,completed) VALUES(${id},${action.id},'set-one',1,'WEIGHT_REPS',60,${reps},TRUE)`
    )
  }
  const performance = await api(`/api/stats/action/${action.id}`, member.accessToken)
  assert.equal(performance.latest.reps, 10)
  assert.equal(performance.previous.reps, 8)
  assert.deepEqual(
    await api(`/api/coach/member/${member.user.id}/performance/${action.id}`, coach.accessToken),
    performance
  )
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('http://localhost:8080/api/**', (r) =>
    r.continue({ url: r.request().url().replace('http://localhost:8080', base) })
  )
  await page.goto('http://127.0.0.1:5180/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(member.user.username)
  await page.locator('.field-input input').nth(1).fill(password)
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toHaveText(member.user.username)
  await page.locator('.performance-entry').click()
  await expect(page.locator('.performance-comparison')).toContainText('+2 次')
  await mkdir('.backups/performance-visual', { recursive: true })
  await page.locator('.performance-best').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '.backups/performance-visual/member.png' })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await ctx.addInitScript(
    (v) => sessionStorage.setItem('lift.coach.session', JSON.stringify(v)),
    coach
  )
  const web = await ctx.newPage()
  await web.route('http://127.0.0.1:5182/api/**', (r) =>
    r.continue({ url: r.request().url().replace('http://127.0.0.1:5182', base) })
  )
  await web.goto(`http://127.0.0.1:5182/#/member/${member.user.id}`)
  await web.getByRole('button', { name: '查看 / 刷新成绩' }).click()
  await expect(web.locator('.performance-comparison')).toContainText('+2 次')
  await web.locator('.action-performance').scrollIntoViewIfNeeded()
  await web.screenshot({ path: '.backups/performance-visual/coach.png' })
  assert.deepEqual(errors, [])
  console.log('PASS: real isolated member and coach show 60kg x8 -> x10, same API results')
} finally {
  await browser?.close()
  for (const id of ids)
    sql(
      `DELETE FROM workout_session WHERE user_id=${id};DELETE FROM coach_member WHERE member_id=${id} OR coach_id=${id}`
    )
  for (const id of ids) sql(`DELETE FROM user WHERE id=${id}`)
  console.log('Isolated fixtures removed')
}
