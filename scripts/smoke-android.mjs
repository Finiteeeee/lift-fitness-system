import { assertIsolatedAndroidApi, androidWebview, adb as runAdb } from './android-webview.mjs'
// Real Android WebView regression through its debug CDP endpoint. Test database only.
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
const output = '.backups/stage5-visual/android'
const native = await androidWebview()
async function page(title) {
  await native.connect(title)
  await new Promise((resolve) => setTimeout(resolve, 400))
  await native.connect(title)
}
const dom = native.dom,
  tap = native.tap,
  fill = native.fill
const screenshot = (name) => native.screenshot(output + '/' + name + '.png')
await mkdir(output, { recursive: true })
try {
  for (const role of ['教练', '会员'])
    accounts.push(
      await api('/api/auth/login', null, { username: '安卓回归' + role + '_' + suffix, password })
    )
  const [coach, member] = accounts
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id}; INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id});`
  )
  const actions = await api('/api/action/list')
  const push = await api('/api/coach/push', coach.accessToken, {
    memberId: member.user.id,
    planName: '小程序联调训练',
    coachNote: '模拟器验证用计划',
    actions: [{ actionId: actions[0].id, sets: 2, reps: 8, sortOrder: 0 }]
  })

  const targets = await (await fetch('http://127.0.0.1:9223/json/list')).json()
  const initial = targets.find((target) => target.title.includes('pages/'))
  assert.ok(initial, 'Launch Lift in HBuilderX first')
  await page(initial.title.split('[')[0])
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
          document.querySelector('.nickname').textContent.includes('安卓回归')
      ),
    'Android login'
  )
  assert.equal(
    await dom(() => getComputedStyle(document.querySelector('.app-page')).paddingLeft),
    '20px'
  )
  await screenshot('login-mine')
  await tap('.inbox-entry')
  await page('pages/push/index')
  await tap('.detail-button')
  await until(
    () =>
      dom(
        () =>
          !!document.querySelector('.accept-button') &&
          !document.querySelector('.accept-button').disabled
      ),
    'decision ready'
  )
  await tap('.accept-button')
  runAdb('shell', 'uiautomator', 'dump', '/sdcard/lift-window.xml')
  const xml = runAdb('shell', 'cat', '/sdcard/lift-window.xml').toString()
  const confirm = xml.match(/<node[^>]*text="确认采纳"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
  assert.ok(confirm, 'Native Android confirm button must exist')
  runAdb(
    'shell',
    'input',
    'tap',
    String((+confirm[1] + +confirm[3]) / 2),
    String((+confirm[2] + +confirm[4]) / 2)
  )
  await until(async () => !!(await api('/api/plan/current', member.accessToken)), 'accepted plan')
  await tap('.inbox-tools .subtle-button:last-child')
  await page('pages/index/index')
  await until(
    () =>
      dom(() => document.querySelector('.headline .page-title')?.textContent === '小程序联调训练'),
    'accepted home plan rendered'
  )
  await tap('.start-button')
  await page('pages/workout/index')
  await until(
    () => dom(() => document.querySelectorAll('.workout-input input').length === 4),
    'workout inputs'
  )
  if (process.env.LIFT_CHECK_TIMER === '1') {
    await tap('.timer-preset')
    await until(
      () => dom(() => document.querySelector('.timer-display').textContent.trim() === '01:00'),
      '60 second rest started'
    )
    runAdb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
    console.log(
      'Android: resting in background for 61 seconds; testing foreground deadline recovery'
    )
    await new Promise((resolve) => setTimeout(resolve, 31000))
    await new Promise((resolve) => setTimeout(resolve, 30000))
    runAdb(
      'shell',
      'am',
      'start',
      '-a',
      'android.intent.action.MAIN',
      '-c',
      'android.intent.category.LAUNCHER',
      '-n',
      'io.dcloud.HBuilder/io.dcloud.PandoraEntry',
      '-f',
      '0x10200000'
    )
    await until(
      () => dom(() => document.querySelector('.timer-display').textContent.trim() === '00:00'),
      'rest deadline recovered'
    )
    runAdb('shell', 'uiautomator', 'dump', '/sdcard/lift-window.xml')
    const timerXml = runAdb('shell', 'cat', '/sdcard/lift-window.xml').toString()
    assert.ok(
      timerXml.includes('休息结束'),
      'Native rest reminder appears after foreground recovery'
    )
    await screenshot('timer-reminder')
    const ok = timerXml.match(
      /<node[^>]*resource-id="android:id\/button1"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/
    )
    assert.ok(ok, 'Native reminder confirmation exists')
    runAdb('shell', 'input', 'tap', String((+ok[1] + +ok[3]) / 2), String((+ok[2] + +ok[4]) / 2))
    console.log(
      'Android: foreground timer recovery and native reminder passed; physical vibration still needs a phone'
    )
  }
  await dom(() =>
    Array.from(document.querySelectorAll('.set-card')).forEach(function (card) {
      var inputs = card.querySelectorAll('input')
      inputs[0].value = '20'
      inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
      inputs[1].value = '8'
      inputs[1].dispatchEvent(new Event('input', { bubbles: true }))
    })
  )
  if (await dom(() => !!document.querySelector('.action-complete'))) await tap('.action-complete')
  await until(
    () => dom(() => document.querySelector('.action-complete').classList.contains('is-done')),
    'action checked'
  )
  await screenshot('workout')
  await tap('.complete-button')
  runAdb('shell', 'uiautomator', 'dump', '/sdcard/lift-window.xml')
  const finishXml = runAdb('shell', 'cat', '/sdcard/lift-window.xml').toString()
  const saveConfirm = finishXml.match(
    /<node[^>]*text="保存训练"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/
  )
  assert.ok(saveConfirm, 'Native save confirmation')
  runAdb(
    'shell',
    'input',
    'tap',
    String((+saveConfirm[1] + +saveConfirm[3]) / 2),
    String((+saveConfirm[2] + +saveConfirm[4]) / 2)
  )
  await until(
    async () => (await api('/api/stats/me', member.accessToken)).completedSessions === 1,
    'saved training'
  )
  await page('pages/index/index')
  await tap('.app-tabbar__item:last-child')
  await page('pages/mine/index')
  await until(
    () => dom(() => document.querySelectorAll('.trend-column').length === 7),
    'native chart'
  )
  await until(
    () =>
      dom(
        () =>
          document.querySelectorAll('.stat-value')[0].textContent.trim() === '1' &&
          document.querySelectorAll('.stat-value')[1].textContent.trim() === '1'
      ),
    'visible statistics'
  )
  assert.equal(Number((await api('/api/stats/me', member.accessToken)).totalVolume), 320)
  await screenshot('native-chart')
  console.log(
    'PASS Android: real login, native confirm, push acceptance, completed training, seven session-count chart columns (1 session; 320 kg retained in API)'
  )
} catch (error) {
  console.error('Android regression failed:', error.message)
  await screenshot('failure').catch(() => {})
  throw error
} finally {
  native.close()
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every(Number.isSafeInteger))
    const list = ids.join(',')
    sql(
      `DELETE FROM coach_member WHERE created_by IN (${list}); DELETE FROM plan_push WHERE coach_id IN (${list}); UPDATE user SET active_plan_id=NULL WHERE id IN (${list}); DELETE FROM record WHERE user_id IN (${list}); DELETE FROM workout_session WHERE user_id IN (${list}); UPDATE plan SET origin_plan_id=NULL WHERE user_id IN (${list}); DELETE FROM plan WHERE user_id IN (${list}); DELETE FROM recommendation WHERE member_id IN (${list}) OR requested_by IN (${list}); DELETE FROM user WHERE id IN (${list});`
    )
  }
  console.log('Isolated Android fixtures cleaned')
}
