// Integration smoke uses only the isolated server/database; never creates formal member data.
import { chromium, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:8081',
  ids = [],
  suffix = Date.now()
if (!process.env.MYSQL_PWD) throw Error('Set MYSQL_PWD locally')
const sql = (s) =>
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
      s
    ],
    { encoding: 'utf8' }
  )
assert.equal(sql('SELECT DATABASE()').trim(), 'fitness_stage2_test')
async function api(path, token, body) {
  const r = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  const value = await r.json()
  assert.equal(r.status, 200, path + ': ' + value.msg)
  return value.data
}
async function account(name) {
  const value = await api('/api/auth/login', null, {
    username: name,
    password: 'body-smoke-password'
  })
  ids.push(value.user.id)
  return value
}
let browser
try {
  const member = await account('body_smoke_' + suffix),
    coach = await account('body_coach_' + suffix)
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id}; INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id})`
  )
  const today = new Date()
  for (const [offset, weight] of [
    [12, 73.5],
    [5, 73]
  ]) {
    const date = new Date(today)
    date.setDate(date.getDate() - offset)
    const measuredOn = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    await api('/api/body/save', member.accessToken, {
      measuredOn,
      weight,
      bodyFat: null,
      waist: null,
      version: 0
    })
  }
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('http://localhost:8080/api/**', (route) =>
    route.continue({ url: route.request().url().replace('http://localhost:8080', base) })
  )
  await page.goto('http://127.0.0.1:5180/#/pages/login/login')
  await page.locator('.field-input input').nth(0).fill(member.user.username)
  await page.locator('.field-input input').nth(1).fill('body-smoke-password')
  await page.locator('.submit-button').click()
  await expect(page.locator('.nickname')).toBeVisible()
  await page.locator('.body-entry').click()
  await expect(page.locator('.body-row')).toHaveCount(2)
  await page.locator('.body-weight input').fill('72.5')
  await page.locator('.body-waist input').fill('81')
  await page.locator('.body-save').click()
  await expect(page.locator('.body-row')).toHaveCount(3)
  await expect(page.locator('.body-latest')).toHaveText('72.5 kg')
  await expect(page.locator('.body-trend-point')).toHaveCount(3)
  const rows = await api(`/api/coach/member/${member.user.id}/body`, coach.accessToken)
  assert.equal(rows.records.length, 3)
  assert.equal(rows.latest.weight, 72.5)
  assert.equal(rows.latest.waist, 81)
  await mkdir('.backups/body-visual', { recursive: true })
  await page.locator('.body-row').last().scrollIntoViewIfNeeded()
  await expect(page.locator('uni-toast')).not.toBeVisible()
  await page.screenshot({ path: '.backups/body-visual/member-trend.png' })
  assert.deepEqual(errors, [])
  console.log('PASS: real member save/backfill, three measurement trend and bound coach read agree')
} finally {
  await browser?.close()
  for (const id of ids)
    sql(
      `DELETE FROM body_measurement WHERE user_id=${id}; DELETE FROM coach_member WHERE coach_id=${id} OR member_id=${id}`
    )
  for (const id of ids) sql(`DELETE FROM user WHERE id=${id}`)
  console.log('Isolated accounts and measurements removed')
}
