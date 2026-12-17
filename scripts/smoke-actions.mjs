// MYSQL_PWD=... node scripts/smoke-actions.mjs [--android]. Uses only disposable isolated data.
import { chromium, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { androidWebview, adb, until, assertIsolatedAndroidApi } from './android-webview.mjs'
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
const base = 'http://127.0.0.1:8081',
  password = 'actions-test-password',
  native = process.argv.includes('--android'),
  output = '.backups/action-visual'
if (native) assertIsolatedAndroidApi()
await mkdir(output, { recursive: true })
async function api(path, token, body) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  const result = await response.json()
  assert.equal(response.status, 200, path + ': ' + result.msg)
  return result.data
}
let member, browser, app
try {
  member = await api('/api/auth/login', null, { username: 'action_smoke_' + Date.now(), password })
  const actions = await api('/api/action/list')
  assert.equal(actions.length, 48)
  const extra = actions.find((a) => a.catalogKey === 'goblet-squat')
  assert.ok(extra.id > 12)
  const plan = await api('/api/plan/create', member.accessToken, {
    planName: '动作库闭环验收',
    actions: [{ actionId: 1, sets: 4, reps: 8, sortOrder: 0 }]
  })
  const session = await api('/api/workout/start', member.accessToken, {
    planId: plan.id,
    requestId: 'action_snapshot_' + Date.now()
  })
  const old = await api('/api/workout/state/' + session.id, member.accessToken)
  if (!native) {
    browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://localhost:5173/#/pages/login/login')
    await page.locator('.field-input input').nth(0).fill(member.user.username)
    await page.locator('.field-input input').nth(1).fill(password)
    await page.locator('.submit-button').click()
    await expect(page.locator('.nickname')).toBeVisible()
    await page.locator('.app-tabbar__item').filter({ hasText: '动作库' }).click()
    await expect(page.locator('.action-card')).toHaveCount(48)
    await page.locator('.filter').filter({ hasText: /^腿$/ }).click()
    await expect(page.locator('.action-card')).toHaveCount(9)
    await page.locator('.action-card').filter({ hasText: '高脚杯深蹲' }).click()
    await expect(page.locator('.page-title')).toHaveText('高脚杯深蹲')
    await expect
      .poll(() => page.locator('.muscle-figure img').evaluate((e) => e.naturalWidth))
      .toBeGreaterThan(0)
    await expect(page.locator('uni-toast')).not.toBeVisible()
    await page.screenshot({ path: output + '/real-guide.png' })
    await page.locator('.join-sets input').fill('3')
    await page.locator('.join-reps input').fill('12')
    await page.locator('.add-current-action').click()
    await page.locator('.uni-modal__btn_primary').click()
    await expect(page.locator('.add-current-action')).toHaveText('已加入当前训练计划')
    await page.screenshot({ path: output + '/real-added.png' })
    assert.deepEqual(errors, [])
  } else {
    adb('reverse', 'tcp:8080', 'tcp:8081')
    app = await androidWebview()
    const targets = await app.targets()
    const active = targets
      .filter((t) => t.title.startsWith('pages/') && !t.description.includes('"attached":false'))
      .sort(
        (a, b) =>
          Number(b.title.match(/\[(\d+)\]/)?.[1] || 0) -
          Number(a.title.match(/\[(\d+)\]/)?.[1] || 0)
      )[0]
    assert.ok(active, 'Open Lift before the native test')
    if (!active.title.includes('pages/login/login')) {
      await app.connect(active.title)
      if (active.title.includes('pages/action/detail')) {
        await app.tap('.detail-back')
        await app.connect('pages/action/index')
      }
      if (!active.title.includes('pages/mine/index')) await app.tap('.app-tabbar__item:last-child')
      await app.connect('pages/mine/index')
      await app.tap('.login-entry')
    }
    await app.connect('pages/login/login')
    await app.fill('.field-input input', member.user.username)
    await app.dom((p) => {
      var e = document.querySelectorAll('.field-input input')[1]
      e.value = p
      e.dispatchEvent(new Event('input', { bubbles: true }))
    }, password)
    await app.tap('.submit-button')
    await app.connect('pages/mine/index')
    await until(
      () =>
        app.dom((n) => {
          var e = document.querySelector('.nickname')
          return e && e.textContent.trim() === n
        }, member.user.username),
      'own member'
    )
    await app.tap('.app-tabbar__item:nth-child(3)')
    await app.connect('pages/action/index')
    await until(
      () => app.dom(() => document.querySelectorAll('.action-card').length === 48),
      'native48'
    )
    await app.tap('.filter', '腿')
    await until(
      () => app.dom(() => document.querySelectorAll('.action-card').length === 9),
      'native leg filter'
    )
    await app.screenshot(output + '/android-library.png')
    await app.tap('.action-card', '高脚杯深蹲')
    await app.connect('pages/action/detail')
    await until(
      () =>
        app.dom(
          () =>
            !!document.querySelector('.muscle-figure img') &&
            document.querySelector('.muscle-figure img').naturalWidth > 0
        ),
      'local anatomy visible'
    )
    await app.screenshot(output + '/android-guide.png')
    await app.fill('.join-sets input', '3')
    await app.fill('.join-reps input', '12')
    await new Promise((r) => setTimeout(r, 500))
    await app.tap('.add-current-action')
    await app.confirm('确认加入')
    await until(
      async () => (await api('/api/plan/current', member.accessToken)).actions.length === 2,
      'native save committed'
    )
    await until(
      () =>
        app.dom(() => document.querySelector('.add-current-action').textContent.includes('已加入')),
      'native joined feedback'
    )
    await app.dom(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await app.screenshot(output + '/android-added.png')
    assert.ok(
      await app.dom(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'no horizontal overflow'
    )
    await app.tap('.view-plan')
    await app.connect('pages/plan/index')
    await app.tap('.app-tabbar__item:last-child')
    await app.connect('pages/mine/index')
    await app.tap('.login-entry', '退出登录')
    await app.connect('pages/login/login')
    await app.tap('.app-tabbar__item:first-child')
    await app.connect('pages/index/index')
  }
  // Native UI logs out before leaving the simulator; obtain a fresh versioned token for final read-back.
  if (native)
    member = await api('/api/auth/login', null, { username: member.user.username, password })
  const updated = await api('/api/plan/current', member.accessToken)
  assert.equal(updated.actions.length, 2)
  assert.equal(updated.actions[1].actionId, extra.id)
  assert.equal(updated.actions[1].sets, 3)
  assert.equal(updated.actions[1].reps, 12)
  await api('/api/plan/current/actions', member.accessToken, {
    expectedPlanId: plan.id,
    actionId: extra.id,
    sets: 9,
    reps: 99
  })
  assert.deepEqual(await api('/api/workout/state/' + session.id, member.accessToken), old)
  assert.equal((await api('/api/plan/current', member.accessToken)).actions.length, 2)
  console.log(
    'PASS real ' +
      (native ? 'Android' : 'H5') +
      ': 48 Chinese actions, filters, local image, confirmed append, duplicate prevention, existing workout snapshot unchanged'
  )
} finally {
  await browser?.close()
  app?.close()
  if (native) adb('reverse', 'tcp:8080', 'tcp:8080')
  if (member) {
    const id = member.user.id
    assert.ok(Number.isSafeInteger(id))
    sql(
      `UPDATE user SET active_plan_id=NULL WHERE id=${id};DELETE FROM workout_session WHERE user_id=${id};DELETE FROM plan WHERE user_id=${id};DELETE FROM user WHERE id=${id}`
    )
  }
  console.log('Isolated action fixtures cleaned')
}
