import { assertIsolatedAndroidApi } from './android-webview.mjs'
// Android layout regression on the real emulator WebView, never production data.
// Start isolated backend on 8081 and reverse emulator port 8080 to 8081 first.
// MYSQL_PWD=... node scripts/smoke-android-layout.mjs
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:8081',
  password = 'stage5-test-password',
  suffix = Date.now()
assertIsolatedAndroidApi()
if (!process.env.MYSQL_PWD) throw new Error('Set MYSQL_PWD for isolated fixtures')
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
const accounts = []

async function api(path, token, body) {
  const response = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  const value = await response.json()
  assert.equal(response.status, 200, `${path}: ${value.msg}`)
  return value.data
}
async function until(probe, label) {
  for (let i = 0; i < 60; i++) {
    const result = await probe()
    if (result) return result
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('Timed out: ' + label)
}
const output = process.env.LIFT_LAYOUT_OUTPUT || '.backups/workout-sets-visual/android'
import { writeFileSync } from 'node:fs'
const adb = 'E:/AndroidSdk/platform-tools/adb.exe'
const runAdb = (...args) =>
  execFileSync(adb, ['-s', process.env.LIFT_ANDROID_SERIAL || 'emulator-5554', ...args])
const sockets = runAdb('shell', 'cat', '/proc/net/unix').toString()
const socket = sockets.match(/@webview_devtools_remote_\d+/)
assert.ok(socket, 'Start Lift with HBuilderX before testing')
runAdb('forward', 'tcp:9223', 'localabstract:' + socket[0].slice(1))
let connection
async function connect(title) {
  const targets = await (await fetch('http://127.0.0.1:9223/json/list')).json()
  const target = targets
    .filter((p) => p.title.includes(title))
    .sort(
      (a, b) =>
        Number(b.title.match(/\[(\d+)\]/)?.[1] || 0) - Number(a.title.match(/\[(\d+)\]/)?.[1] || 0)
    )[0]
  if (!target) return null
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = reject
  })
  let sequence = 0
  const waiting = new Map()
  ws.onmessage = (e) => {
    const message = JSON.parse(e.data)
    const task = waiting.get(message.id)
    if (task) {
      waiting.delete(message.id)
      clearTimeout(task.timeout)
      message.error ? task.reject(Error(message.error.message)) : task.resolve(message.result)
    }
  }
  ws.onclose = () => {
    for (const task of waiting.values()) {
      clearTimeout(task.timeout)
      task.reject(Error('Android WebView disconnected'))
    }
    waiting.clear()
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++sequence
      const timeout = setTimeout(() => {
        waiting.delete(id)
        reject(Error('CDP timeout: ' + method))
      }, 10000)
      waiting.set(id, { resolve, reject, timeout })
      ws.send(JSON.stringify({ id, method, params }))
    })
  return { ws, send }
}
async function page(title) {
  connection?.ws.close()
  connection = await until(() => connect(title), title)
}
async function dom(fn, ...args) {
  const result = await connection.send('Runtime.evaluate', {
    expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
    returnByValue: true,
    awaitPromise: true
  })
  if (result.exceptionDetails) throw Error(result.exceptionDetails.text)
  return result.result.value
}
async function tap(selector) {
  await until(() => dom((s) => !!document.querySelector(s), selector), selector)
  await dom((s) => {
    const el = document.querySelector(s)
    el.scrollIntoView({ block: 'center' })
    el.click()
  }, selector)
}
async function fill(selector, value) {
  await dom(
    (s, v) => {
      const el = document.querySelector(s)
      el.value = v
      el.dispatchEvent(new Event('input', { bubbles: true }))
    },
    selector,
    value
  )
}
async function screenshot(name) {
  await new Promise((resolve) => setTimeout(resolve, 500)) // Let Android's compositor present the latest WebView frame.
  writeFileSync(output + '/' + name + '.png', runAdb('exec-out', 'screencap', '-p'))
}
async function rect(selector) {
  await until(() => dom((s) => !!document.querySelector(s), selector), 'render ' + selector)
  return dom((s) => {
    var e = document.querySelector(s)
    if (!e) throw Error('Missing ' + s)
    var r = e.getBoundingClientRect()
    return {
      x: r.left,
      y: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height
    }
  }, selector)
}
async function rowGap(left, right, min) {
  const a = await rect(left),
    b = await rect(right)
  assert.ok(
    b.x - a.right >= min - 1,
    `${left} -> ${right}: expected ${min}px spacing, got ${b.x - a.right}`
  )
}
async function columnGap(selector, min) {
  const boxes = await dom(
    (s) =>
      Array.from(document.querySelectorAll(s)).map(function (e) {
        var r = e.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom }
      }),
    selector
  )
  assert.ok(boxes.length >= 2)
  for (let i = 1; i < boxes.length; i++)
    assert.ok(boxes[i].top - boxes[i - 1].bottom >= min - 1, selector + ' cards must not touch')
}
async function checkPage(label) {
  await until(() => dom(() => !!document.querySelector('.app-page')), 'render ' + label)
  const check = await dom(() => ({
    android: document.querySelector('.app-page').classList.contains('app-page--android'),
    width: innerWidth,
    scroll: document.documentElement.scrollWidth,
    overflows: Array.from(
      document.querySelectorAll('.app-card,.app-tabbar,.app-dock,.plan-name,.nickname,.app-input')
    )
      .filter(function (e) {
        var r = e.getBoundingClientRect()
        return (
          r.width && (r.left < -1 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2)
        )
      })
      .map(function (e) {
        return e.className
      })
  }))
  assert.ok(check.android, label + ' must use Android-only overrides')
  assert.ok(check.scroll <= check.width + 1, label + ' page horizontal overflow')
  assert.deepEqual(check.overflows, [], label + ' content must stay in bounds')
  const centers = await dom(() =>
    Array.from(
      document.querySelectorAll(
        '.app-tabbar__icon uni-image,.brand-mark uni-image,.empty-icon uni-image'
      )
    ).map(function (e) {
      var a = e.getBoundingClientRect(),
        b = e.parentElement.getBoundingClientRect()
      return (
        Math.abs(a.left + a.width / 2 - b.left - b.width / 2) +
        Math.abs(a.top + a.height / 2 - b.top - b.height / 2)
      )
    })
  )
  for (const delta of centers) assert.ok(delta < 2, label + ' icon must be centered')
}
await mkdir(output, { recursive: true })
try {
  const member = await api('/api/auth/login', null, { username: '安卓排版_' + suffix, password })
  accounts.push(member)
  const actions = await api('/api/action/list')
  await api('/api/plan/create', member.accessToken, {
    planName: '安卓逐组训练',
    actions: [{ actionId: actions[0].id, sets: 4, reps: 8, sortOrder: 0 }]
  })
  const targets = await (await fetch('http://127.0.0.1:9223/json/list')).json()
  let initial = targets
    .filter((target) => target.title.includes('pages/'))
    .sort(
      (a, b) =>
        Number(b.title.match(/\[(\d+)\]/)?.[1] || 0) - Number(a.title.match(/\[(\d+)\]/)?.[1] || 0)
    )[0]
  assert.ok(initial, 'Launch Lift in HBuilderX first')
  await page(initial.title.split('[')[0])
  for (
    let i = 0;
    i < 4 &&
    !initial.title.includes('pages/login/login') &&
    !(await dom(() => !!document.querySelector('.app-tabbar')));
    i++
  ) {
    runAdb('shell', 'input', 'keyevent', '4')
    await new Promise((r) => setTimeout(r, 600))
    const open = await (await fetch('http://127.0.0.1:9223/json/list')).json()
    initial = open
      .filter((t) => t.title.includes('pages/'))
      .sort(
        (a, b) =>
          Number(b.title.match(/\[(\d+)\]/)?.[1] || 0) -
          Number(a.title.match(/\[(\d+)\]/)?.[1] || 0)
      )[0]
    await page(initial.title.split('[')[0])
  }
  if (!initial.title.includes('pages/login/login')) {
    if (!initial.title.includes('pages/mine/index')) {
      await tap('.app-tabbar__item:last-child')
      await until(
        async () =>
          (await (await fetch('http://127.0.0.1:9223/json/list')).json()).some((target) =>
            /pages\/(mine\/index|login\/login)/.test(target.title)
          ),
        'mine or login'
      )
    }
    const current = await (await fetch('http://127.0.0.1:9223/json/list')).json()
    if (!current.some((target) => target.title.includes('pages/login/login'))) {
      await page('pages/mine/index')
      await tap('.login-entry')
    }
  }
  await page('pages/login/login')
  await fill('.field-input input', member.user.username)
  await fill('#password input', password)
  await tap('.submit-button')
  await page('pages/mine/index')
  await until(
    () =>
      dom(
        () =>
          document.querySelector('.nickname') &&
          document.querySelector('.nickname').textContent.includes('安卓排版')
      ),
    'Android login'
  )
  assert.equal(
    await dom(() => getComputedStyle(document.querySelector('.app-page')).paddingLeft),
    '20px'
  )
  await screenshot('login-mine')

  await tap('.app-tabbar__item:first-child')
  await page('pages/index/index')
  await tap('.start-button')
  await page('pages/workout/index')
  await until(() => dom(() => document.querySelectorAll('.set-card').length === 4), 'four sets')
  async function input(index, field, value) {
    await dom(
      (i, f, v) => {
        var el = document.querySelectorAll('.set-card')[i].querySelectorAll('input')[f]
        el.value = v
        el.dispatchEvent(new Event('input', { bubbles: true }))
      },
      index,
      field,
      value
    )
  }
  async function check(index) {
    await dom(
      (i) => document.querySelectorAll('.set-card')[i].querySelector('.set-complete').click(),
      index
    )
    await until(
      () =>
        dom(
          (i) =>
            document
              .querySelectorAll('.set-card')
              [i].querySelector('.set-complete')
              .getAttribute('aria-checked') === 'true',
          index
        ),
      'checked set'
    )
  }
  await input(0, 0, '60')
  await input(0, 1, '10')
  await check(0)
  await input(1, 0, '55')
  await input(1, 1, '8')
  await check(1)
  await tap('.timer-preset')
  await until(
    () => dom(() => document.querySelector('.timer-display').textContent.trim().startsWith('00:5')),
    'timer started'
  )
  await tap('.timer-pause')
  const paused = await dom(() => document.querySelector('.timer-display').textContent)
  await new Promise((r) => setTimeout(r, 1200))
  assert.equal(await dom(() => document.querySelector('.timer-display').textContent), paused)
  await tap('.timer-reset')
  await until(
    () => dom(() => document.querySelector('.timer-display').textContent.trim() === '00:00'),
    'reset rendered'
  )
  await tap('.draft-button')
  await page('pages/index/index')
  await until(
    () => dom(() => document.querySelector('.start-button').textContent.includes('继续训练')),
    'resume button'
  )
  await tap('.start-button')
  await page('pages/workout/index')
  await until(() => dom(() => document.querySelectorAll('.set-card').length === 4), 'restored sets')
  assert.equal(
    await dom(() => document.querySelectorAll('.set-card')[1].querySelector('input').value),
    '55'
  )
  await dom(() => document.querySelectorAll('.set-card')[1].scrollIntoView({ block: 'center' }))
  await screenshot('sets-restored')
  assert.ok(
    await dom(() => document.documentElement.scrollWidth <= innerWidth + 1),
    'No horizontal overflow'
  )
  await tap('.complete-button')
  runAdb('shell', 'uiautomator', 'dump', '/sdcard/lift-window.xml')
  const xml = runAdb('shell', 'cat', '/sdcard/lift-window.xml').toString()
  const confirm = xml.match(/<node[^>]*text="保存训练"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
  assert.ok(confirm, 'native save confirmation')
  runAdb(
    'shell',
    'input',
    'tap',
    String((+confirm[1] + +confirm[3]) / 2),
    String((+confirm[2] + +confirm[4]) / 2)
  )
  const history = await until(async () => {
    const result = await api('/api/workout/history', member.accessToken)
    return result.total ? result : null
  }, 'partial history')
  assert.equal(history.items[0].completionType, 'PARTIAL')
  assert.equal(history.items[0].completedSets, 2)
  assert.equal(Number(history.items[0].totalVolume), 1040)
  await page('pages/index/index')
  await tap('.app-tabbar__item:last-child')
  await page('pages/mine/index')
  await tap('.history-entry')
  await page('pages/history/index')
  await tap('.history-card')
  await page('pages/history/detail')
  await until(
    () => dom(() => document.querySelectorAll('.actual-set').length === 2),
    'actual groups in history'
  )
  await dom(() => document.querySelector('.actual-sets').scrollIntoView({ block: 'center' }))
  await screenshot('history')
  await tap('.history-back')
  await page('pages/history/index')
  await tap('.history-back')
  await page('pages/mine/index')
  await tap('.performance-entry')
  await page('pages/performance/index')
  await until(
    () =>
      dom(() => {
        var result = document.querySelector('.performance-result')
        return result && result.textContent.includes('60') && result.textContent.includes('10')
      }),
    'real action performance'
  )
  assert.equal(await dom(() => document.querySelectorAll('.performance-column').length), 1)
  await screenshot('performance')
  await tap('.app-back-button')
  await page('pages/mine/index')
  await until(
    () =>
      dom(() =>
        Array.from(document.querySelectorAll('.login-entry')).some(function (e) {
          return e.textContent.includes('退出登录')
        })
      ),
    'logout ready'
  )
  await dom(() =>
    Array.from(document.querySelectorAll('.login-entry'))
      .find(function (e) {
        return e.textContent.includes('退出登录')
      })
      .click()
  )
  await page('pages/login/login')
  await tap('.app-tabbar__item:first-child')
  await page('pages/index/index')
  console.log(
    'PASS Android actual WebView: 60kg x10 +55kg x8, pause/reset, suspend/resume, native partial save, history 2/4 and1040kg, real 60kg x10 performance; no simulated vibration claim'
  )
} finally {
  connection?.ws.close()
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every(Number.isSafeInteger))
    const list = ids.join(',')
    sql(
      `UPDATE user SET active_plan_id=NULL WHERE id IN (${list});DELETE FROM record WHERE user_id IN (${list});DELETE FROM workout_session WHERE user_id IN (${list});DELETE FROM plan WHERE user_id IN (${list});DELETE FROM user WHERE id IN (${list});`
    )
  }
  console.log('Isolated Android set fixtures cleaned')
}
