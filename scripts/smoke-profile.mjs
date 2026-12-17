import { assertIsolatedAndroidApi } from './android-webview.mjs'
// Real API/UI checks, restricted to disposable accounts in fitness_stage2_test.
// MYSQL_PWD=... node scripts/smoke-profile.mjs [--android]
import { chromium, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:8081',
  password = 'profile-test-password',
  suffix = Date.now()
if (process.argv.includes('--android')) assertIsolatedAndroidApi()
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
const accounts = [],
  output = '.backups/profile-visual'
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
async function until(probe, label) {
  for (let i = 0; i < 60; i++) {
    const result = await probe()
    if (result) return result
    await new Promise((r) => setTimeout(r, 200))
  }
  throw Error('Timed out: ' + label)
}
let browser, socket
try {
  for (const role of ['member', 'coach'])
    accounts.push(
      await api('/api/auth/login', null, { username: `profile_${role}_${suffix}`, password })
    )
  const [member, coach] = accounts
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id};INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id});`
  )
  const original = {
    goal: '增肌',
    fitnessLevel: 'INTERMEDIATE',
    weeklyTrainingDays: 3,
    availableEquipment: '哑铃、弹力带',
    trainingLimitations: '手腕以前不舒服，请先联系我'
  }
  await api('/api/profile', member.accessToken, original)
  const choices = await api('/api/profile/options', member.accessToken)
  assert.equal(choices.weeklyDays.length, 7)
  if (!process.argv.includes('--android')) {
    browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('http://localhost:5173/#/pages/login/login')
    await page.locator('.field-input input').nth(0).fill(member.user.username)
    await page.locator('.field-input input').nth(1).fill(password)
    await page.locator('.submit-button').click()
    await page.locator('.status-card').click()
    await expect(page.locator('.legacy-chip')).toContainText('弹力带')
    await expect(page.locator('.profile-textarea textarea')).toHaveValue(
      original.trainingLimitations
    )
    await page.locator('.days-select').click()
    await page
      .locator('.sheet-option')
      .filter({ hasText: /^4 天$/ })
      .click()
    await page.locator('.save-profile').click()
    await expect(page.locator('.nickname')).toBeVisible()
    assert.deepEqual(await api('/api/profile', member.accessToken), {
      ...original,
      weeklyTrainingDays: 4
    })
    await page.locator('.status-card').click()
    await page.locator('.days-select').click()
    await expect(page.locator('uni-toast')).not.toBeVisible()
    await page.screenshot({ path: output + '/real-days-sheet.png' })
    await page.locator('.sheet-close').click()
    await page.locator('.limitation-attention').scrollIntoViewIfNeeded()
    await page.screenshot({ path: output + '/real-legacy-profile.png' })
    assert.deepEqual(errors, [])
  } else {
    const adb = 'E:/AndroidSdk/platform-tools/adb.exe'
    const run = (...args) => execFileSync(adb, ['-s', 'emulator-5554', ...args])
    run('reverse', 'tcp:8080', 'tcp:8081')
    const name = run('shell', 'cat', '/proc/net/unix')
      .toString()
      .match(/@webview_devtools_remote_\d+/)
    assert.ok(name, 'Start Lift in HBuilderX first')
    run('forward', 'tcp:9223', 'localabstract:' + name[0].slice(1))
    let sequence = 0,
      waiting = new Map()
    async function connect(title) {
      socket?.close()
      const target = await until(async () => {
        const list = await (await fetch('http://127.0.0.1:9223/json/list')).json()
        return list
          .filter((p) => p.title.includes(title))
          .sort(
            (a, b) =>
              Number(b.title.match(/\[(\d+)\]/)?.[1] || 0) -
              Number(a.title.match(/\[(\d+)\]/)?.[1] || 0)
          )[0]
      }, title)
      socket = new WebSocket(target.webSocketDebuggerUrl)
      await new Promise((resolve, reject) => {
        socket.onopen = resolve
        socket.onerror = reject
      })
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data)
        const task = waiting.get(message.id)
        if (task) {
          waiting.delete(message.id)
          clearTimeout(task.timer)
          message.error ? task.reject(Error(message.error.message)) : task.resolve(message.result)
        }
      }
    }
    const send = (method, params) =>
      new Promise((resolve, reject) => {
        const id = ++sequence
        const timer = setTimeout(() => {
          waiting.delete(id)
          reject(Error('CDP timeout: ' + method))
        }, 10000)
        waiting.set(id, { resolve, reject, timer })
        socket.send(JSON.stringify({ id, method, params }))
      })
    async function dom(fn, ...args) {
      const result = await send('Runtime.evaluate', {
        expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
        returnByValue: true,
        awaitPromise: true
      })
      if (result.exceptionDetails)
        throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
      return result.result.value
    }
    async function tap(selector, text) {
      await until(
        () =>
          dom(
            (s, t) =>
              Array.from(document.querySelectorAll(s)).some(function (e) {
                return !t || e.textContent.trim().includes(t)
              }),
            selector,
            text
          ),
        selector
      )
      await dom(
        (s, t) => {
          var e = Array.from(document.querySelectorAll(s)).find(function (e) {
            return !t || e.textContent.trim().includes(t)
          })
          e.scrollIntoView({ block: 'center' })
          e.click()
        },
        selector,
        text
      )
    }
    async function shot(name) {
      await new Promise((r) => setTimeout(r, 500))
      await writeFile(output + '/android-' + name + '.png', run('exec-out', 'screencap', '-p'))
    }
    const current = await (await fetch('http://127.0.0.1:9223/json/list')).json()
    if (!current.some((p) => p.title.includes('pages/login/login'))) {
      if (!current.some((p) => p.title.includes('pages/mine/index'))) {
        await connect('pages/index/index')
        await tap('.app-tabbar__item:last-child')
      }
      await connect('pages/mine/index')
      await tap('.login-entry')
    }
    await connect('pages/login/login')
    await until(
      () => dom(() => document.querySelectorAll('.field-input input').length === 2),
      'login inputs rendered'
    )
    await dom(
      (name, password) => {
        var fields = document.querySelectorAll('.field-input input')
        ;[name, password].forEach(function (value, i) {
          fields[i].value = value
          fields[i].dispatchEvent(new Event('input', { bubbles: true }))
        })
      },
      member.user.username,
      password
    )
    await tap('.submit-button')
    await connect('pages/mine/index')
    await until(
      () =>
        dom((name) => {
          var e = document.querySelector('.nickname')
          return e && e.textContent.trim() === name
        }, member.user.username),
      'own fixture logged in'
    )
    await tap('.status-card')
    await connect('pages/profile/index')
    await until(
      () => dom(() => document.querySelectorAll('.equipment-chip').length === 16),
      'choices loaded'
    )
    await tap('.days-select')
    await until(() => dom(() => !!document.querySelector('.select-sheet')), 'native sheet rendered')
    await until(
      () =>
        dom(() => {
          var layer = document.querySelector('.select-layer').getBoundingClientRect()
          var panel = document.querySelector('.select-sheet').getBoundingClientRect()
          return (
            layer.width >= innerWidth - 2 &&
            panel.width > 300 &&
            panel.height > 200 &&
            panel.top >= 0 &&
            panel.bottom <= innerHeight + 1
          )
        }),
      'native sheet visibly fills viewport'
    )
    await shot('days-sheet')
    await tap('.sheet-option', '4 天')
    await until(
      () => dom(() => document.querySelector('.days-select').textContent.trim() === '4 天'),
      'selected day rendered'
    )
    await tap('.save-profile')
    await until(
      async () => (await api('/api/profile', member.accessToken)).weeklyTrainingDays === 4,
      'native save committed'
    )
    await connect('pages/mine/index')
    assert.deepEqual(await api('/api/profile', member.accessToken), {
      ...original,
      weeklyTrainingDays: 4
    })
    await tap('.status-card')
    await connect('pages/profile/index')
    await until(
      () => dom(() => document.querySelectorAll('.legacy-chip').length === 1),
      'legacy restored'
    )
    assert.equal(
      await dom(() => document.querySelector('.profile-textarea textarea').value),
      original.trainingLimitations
    )
    await tap('.limitation-attention')
    await dom(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await until(
      () =>
        dom(() => {
          var field = document.querySelector('.profile-textarea').getBoundingClientRect()
          var card = document.querySelectorAll('.profile-section')[2].getBoundingClientRect()
          return field.right <= card.right && field.left >= card.left
        }),
      'textarea contained in card'
    )
    await shot('legacy-profile')
    assert.ok(
      await dom(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'no horizontal overflow'
    )
    await tap('.profile-back')
    await connect('pages/mine/index')
    await tap('.login-entry', '退出登录')
    await connect('pages/login/login')
    await tap('.app-tabbar__item:first-child')
    await connect('pages/index/index')
    run('reverse', 'tcp:8080', 'tcp:8080')
  }
  const detail = await api('/api/coach/member/' + member.user.id, coach.accessToken)
  assert.equal(detail.availableEquipment, original.availableEquipment)
  assert.equal(detail.trainingLimitations, original.trainingLimitations)
  assert.equal(detail.weeklyTrainingDays, 4)
  assert.equal(
    (await api('/api/recommend/plan', coach.accessToken, { memberId: member.user.id })).actions
      .length,
    0
  )
  console.log(
    'PASS real ' +
      (process.argv.includes('--android') ? 'Android WebView' : 'H5') +
      ': choices, legacy round-trip, save/read-back, coach linkage, restricted recommendation; no API mocks'
  )
} finally {
  socket?.close()
  await browser?.close()
  if (process.argv.includes('--android'))
    execFileSync('E:/AndroidSdk/platform-tools/adb.exe', [
      '-s',
      'emulator-5554',
      'reverse',
      'tcp:8080',
      'tcp:8080'
    ])
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every(Number.isSafeInteger))
    const list = ids.join(',')
    sql(
      `DELETE FROM coach_member WHERE coach_id IN (${list}) OR member_id IN (${list});DELETE FROM recommendation WHERE member_id IN (${list}) OR requested_by IN (${list});DELETE FROM user WHERE id IN (${list});`
    )
  }
  console.log('Isolated profile fixtures cleaned')
}
