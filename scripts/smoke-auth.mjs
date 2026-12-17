// Real HTTP + browser verification. Only the isolated stage-2 database/server is allowed.
import { chromium } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

if (!process.env.MYSQL_PWD) throw new Error('Set MYSQL_PWD for isolated test cleanup')
const api = 'http://127.0.0.1:8081'
const prefix = `stage2_http_${Date.now()}`
const password = 'stage2-test-only-password'
const names = [`${prefix}_a`, `${prefix}_b`]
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
async function call(path, token, body, expected = 200) {
  const response = await fetch(`${api}${path}`, {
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
try {
  await call('/api/plan/list', null, undefined, 401)
  const a = await call('/api/auth/login', null, { username: names[0], password, role: 'ADMIN' })
  const b = await call('/api/auth/login', null, { username: names[1], password })
  assert.equal(a.user.role, 'MEMBER')
  assert.equal(a.user.password, undefined)
  const actions = await call('/api/action/list')
  assert.ok(actions.length >= 10)
  const plan = await call('/api/plan/create', a.accessToken, {
    planName: '阶段二真实联调计划',
    actions: [{ actionId: actions[0].id, sets: 4, reps: 8, sortOrder: 0 }]
  })
  assert.equal((await call('/api/plan/current', a.accessToken)).id, plan.id)
  await call(`/api/plan/detail/${plan.id}`, b.accessToken, undefined, 403)
  await call(`/api/plan/list?userId=${a.user.id}`, b.accessToken, undefined, 403)
  await call('/api/record/save-batch', a.accessToken, {
    records: [{ actionId: actions[0].id, weight: 60, reps: 8, sets: 4 }]
  })
  await call('/api/admin/users', a.accessToken, undefined, 403)
  await call('/api/auth/me', 'invalid.token.value', undefined, 401)

  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  async function login() {
    await page.goto('http://127.0.0.1:5180/#/pages/login/login')
    await page.locator('.field-input input').nth(0).fill(names[0])
    await page.locator('.field-input input').nth(1).fill(password)
    await page.locator('.submit-button').click()
    await page.waitForURL(/pages\/mine\/index/)
    await page.locator('.nickname').filter({ hasText: names[0] }).waitFor()
  }
  await login()
  await page.reload()
  await page.locator('.nickname').filter({ hasText: names[0] }).waitFor()
  await page.locator('.app-tabbar__item').filter({ hasText: '训练' }).click()
  await page.locator('.exercise-card').waitFor()
  await page.locator('.start-button').click()
  await page.waitForURL(/pages\/workout\/index/)
  await page.waitForFunction(() => document.querySelector('.workout-input input')?.value === '60')
  await page.locator('.workout-input input').first().fill('65')
  for (const box of await page.locator('.action-complete').all()) await box.click()
  await page.locator('.complete-button').click()
  await page.waitForURL(/#\/(?:pages\/index\/index)?$/)
  assert.equal((await call(`/api/record/last?actionId=${actions[0].id}`, a.accessToken)).weight, 65)
  await page.locator('.app-tabbar__item').filter({ hasText: '我的' }).click()
  await page.locator('.login-entry').filter({ hasText: '退出登录' }).click()
  await page.waitForURL(/pages\/login\/login/)
  await call('/api/auth/me', a.accessToken, undefined, 401)

  await login()
  const session = await call('/api/auth/login', null, { username: names[0], password })
  await call('/api/auth/logout', session.accessToken, {})
  await page.locator('.app-tabbar__item').filter({ hasText: '计划' }).click()
  await page.waitForURL(/pages\/login\/login/)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: real HTTP authorization, persisted browser login, training save, logout and 401 recovery'
  )
} finally {
  await browser?.close()
  // Strict generated username prefix; no existing member data is selected or printed.
  const ids = sql(`SELECT id FROM user WHERE username IN ('${names[0]}','${names[1]}')`)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  for (const id of ids) {
    assert.match(id, /^\d+$/)
    sql(
      `UPDATE user SET active_plan_id=NULL WHERE id=${id}; DELETE FROM record WHERE user_id=${id}; DELETE FROM workout_session WHERE user_id=${id}; DELETE FROM plan WHERE user_id=${id}; DELETE FROM user WHERE id=${id};`
    )
  }
  console.log('Isolated HTTP/browser fixtures cleaned')
}
