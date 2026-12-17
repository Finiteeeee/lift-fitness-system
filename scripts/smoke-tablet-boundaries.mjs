// Real NP03J regression: landscape, unavailable USB API, modes, cancel, expiry and push decisions.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer, createConnection } from 'node:net'
import { mkdir } from 'node:fs/promises'
import { adb, androidWebview, assertIsolatedAndroidApi, until } from './android-webview.mjs'
assertIsolatedAndroidApi()
assert.ok(process.env.MYSQL_PWD)
const out = '.backups/tablet-extended',
  accounts = [],
  password = 'tablet-boundary-test'
const sql = (q) =>
  execFileSync(
    'mysql',
    [
      '-uroot',
      '-h127.0.0.1',
      '--default-character-set=utf8mb4',
      '-N',
      'fitness_stage2_test',
      '-e',
      q
    ],
    { encoding: 'utf8' }
  ).trim()
assert.equal(sql('SELECT DATABASE()'), 'fitness_stage2_test')
async function response(path, token, body) {
  const r = await fetch('http://127.0.0.1:8081' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
  return { status: r.status, body: await r.json() }
}
async function api(path, token, body) {
  const r = await response(path, token, body)
  assert.equal(r.status, 200, r.body.msg)
  return r.body.data
}
await mkdir(out, { recursive: true })
// This test owns the tunnel and its keep-alive connections, never the backend process.
let online = true
let connections = 0
const sockets = new Set()
const tunnel = createServer((client) => {
  connections++
  if (!online) {
    client.destroy()
    return
  }
  const upstream = createConnection({ host: '127.0.0.1', port: 8081 })
  for (const socket of [client, upstream]) {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
    socket.on('error', () => {
      client.destroy()
      upstream.destroy()
    })
  }
  client.pipe(upstream)
  upstream.pipe(client)
})
await new Promise((resolve) => tunnel.listen(18081, '0.0.0.0', resolve))
adb('reverse', 'tcp:18081', 'tcp:18081')
function disconnect() {
  online = false
  for (const socket of sockets) socket.destroy()
}
const web = await androidWebview()
async function page(path) {
  await web.connect(path)
  await new Promise((r) => setTimeout(r, 350))
  await web.connect(path)
}
async function frame(name, landscape) {
  const layout = await web.dom(() => ({
    width: innerWidth,
    height: innerHeight,
    scroll: document.documentElement.scrollWidth,
    bad: Array.from(
      document.querySelectorAll('.app-card,.app-input,.app-tabbar,.app-dock,.select-sheet')
    )
      .filter((e) => {
        var r = e.getBoundingClientRect()
        return r.width && (r.left < -1 || r.right > innerWidth + 1)
      })
      .map((e) => e.className)
  }))
  if (landscape !== undefined)
    assert.equal(layout.width > layout.height, landscape, name + ' orientation')
  assert.ok(layout.scroll <= layout.width + 1, name + ' horizontal page overflow')
  assert.deepEqual(layout.bad, [], name + ' control overflow')
  const file = out + '/' + name + '.png'
  await web.screenshot(file)
  const white = Number(
    execFileSync('python', [
      '-c',
      `from PIL import Image
import sys
im=Image.open(sys.argv[1]).convert('RGB');w,h=im.size
p=[im.getpixel((x,y)) for x in range(w//10,w*9//10,30) for y in range(h//10,h*9//10,30)]
print(sum(min(v)>240 for v in p)/len(p))`,
      file
    ]).toString()
  )
  assert.ok(white < 0.6, name + ' actual native white screen')
  console.log('FRAME ' + name, JSON.stringify(layout))
}
async function login(username) {
  await page('pages/login/login')
  await web.fill('#username input', username)
  await web.fill('#password input', password)
  await web.tap('.submit-button')
  await page('pages/mine/index')
  await until(() => web.dom(() => !!document.querySelector('.nickname')), 'login profile')
}
async function home() {
  await web.tap('.app-tabbar__item', '训练')
  await page('pages/index/index')
  await until(
    () =>
      web.dom(
        () => document.querySelector('.headline .page-title')?.textContent === '边界三种记录'
      ),
    'home plan'
  )
}
async function start(repeat = false) {
  await web.tap(repeat ? '.repeat-button' : '.start-button')
  await page('pages/workout/index')
  await until(
    () => web.dom(() => document.querySelectorAll('.set-card').length === 3),
    'three mode rows'
  )
}
async function fillRows(reps = 9) {
  await web.dom((r) => {
    var cards = document.querySelectorAll('.action-card')
    ;[[61, r], [12], [45]].forEach((values, i) =>
      values.forEach((value, j) => {
        var el = cards[i].querySelectorAll('.set-card input')[j]
        el.value = String(value)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      })
    )
  }, reps)
  await new Promise((r) => setTimeout(r, 300))
  await web.dom(() =>
    Array.from(document.querySelectorAll('.set-complete')).forEach((e) => e.click())
  )
  await until(
    () => web.dom(() => document.querySelectorAll('.set-complete.is-done').length === 3),
    'three completed modes'
  )
}
async function finish() {
  await web.tap('.complete-button')
  await web.confirm('保存训练')
  await page('pages/index/index')
  await until(() => web.dom(() => !!document.querySelector('.repeat-button')), 'finished home')
}
try {
  let member = await api('/api/auth/login', null, {
    username: 'tablet_boundary_' + Date.now(),
    password
  })
  accounts.push(member.user.id)
  let coach = await api('/api/auth/login', null, {
    username: 'tablet_boundary_coach_' + Date.now(),
    password
  })
  accounts.push(coach.user.id)
  sql(
    `UPDATE user SET role='COACH' WHERE id=${coach.user.id};INSERT INTO coach_member(gym_id,coach_id,member_id,status,created_by) VALUES(1,${coach.user.id},${member.user.id},'ACTIVE',${coach.user.id})`
  )
  coach = await api('/api/auth/login', null, { username: coach.user.username, password })
  const actions = await api('/api/action/list'),
    selected = ['WEIGHT_REPS', 'REPS_ONLY', 'DURATION'].map((mode) => {
      const a = actions.find((a) => a.recordMode === mode)
      assert.ok(a, mode)
      return a
    })
  const plan = await api('/api/plan/create', member.accessToken, {
    planName: '边界三种记录',
    actions: selected.map((a, i) => ({
      actionId: a.id,
      sets: 1,
      reps: i === 2 ? 30 : 8,
      sortOrder: i
    }))
  })
  await login(member.user.username)
  if (!process.env.LIFT_SKIP_ROTATION) {
    await frame('landscape-mine', true)
    for (const [label, path] of [
      ['训练', 'pages/index/index'],
      ['计划', 'pages/plan/index'],
      ['动作库', 'pages/action/index'],
      ['我的', 'pages/mine/index']
    ]) {
      await web.tap('.app-tabbar__item', label)
      await page(path)
      await frame('landscape-' + label, true)
    }
    await web.tap('.status-card')
    await page('pages/profile/index')
    await web.tap('.goal-select')
    await frame('landscape-sheet', true)
    await web.tap('.sheet-close')
    await web.tap('.profile-back')
    await page('pages/mine/index')
    for (const [days, weight] of [
      [7, 74],
      [3, 73],
      [0, 72]
    ]) {
      const d = new Date()
      d.setDate(d.getDate() - days)
      const date =
        d.getFullYear() +
        '-' +
        String(d.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(d.getDate()).padStart(2, '0')
      await api('/api/body/save', member.accessToken, {
        measuredOn: date,
        weight,
        bodyFat: 18 + days / 10,
        waist: 80 + days,
        version: 0
      })
    }
    await web.tap('.body-entry')
    await page('pages/body/index')
    await until(
      () => web.dom(() => document.querySelectorAll('.body-trend-point').length === 3),
      'body chart'
    )
    await frame('landscape-body', true)
    adb('shell', 'cmd', 'window', 'user-rotation', 'lock', '0')
    await new Promise((r) => setTimeout(r, 900))
    await page('pages/body/index')
    await frame('portrait-body', false)
    await web.tap('.app-back-button')
    await page('pages/mine/index')
  } else {
    adb('shell', 'cmd', 'window', 'user-rotation', 'lock', '0')
  }
  await home()
  await start()
  await frame('portrait-modes', false)
  const initial = await api('/api/workout/today?planId=' + plan.id, member.accessToken),
    sessionId = initial.draftId
  assert.ok(sessionId)
  assert.ok(connections > 0, 'Actual App traffic must pass through the controlled tunnel')
  console.log('Native tunnel connections before disconnect: ' + connections)
  disconnect()
  await fillRows()
  await until(
    () =>
      web.dom(() => document.querySelector('.draft-button').getAttribute('disabled') !== 'true'),
    'draft ready'
  )
  console.log(
    'OFFLINE before leave',
    JSON.stringify(
      await web.dom(() => ({
        sync: document.querySelector('.sync-status').textContent,
        disabled: document.querySelector('.draft-button').getAttribute('aria-disabled'),
        inputs: Array.from(document.querySelectorAll('.set-card input')).map((e) => e.value)
      }))
    )
  )
  console.log(
    'OFFLINE cloud rows',
    JSON.stringify((await api('/api/workout/state/' + sessionId, member.accessToken)).sets)
  )
  await web.tap('.draft-button')
  await new Promise((r) => setTimeout(r, 600))
  await web.screenshot(out + '/offline-leave.png')
  await until(() => {
    adb('shell', 'uiautomator', 'dump', '/sdcard/lift-window.xml')
    return adb('shell', 'cat', '/sdcard/lift-window.xml').toString().includes('保留返回')
  }, 'offline confirmation visible')
  await web.confirm('保留返回')
  await page('pages/index/index')
  online = true
  await web.tap('.app-tabbar__item', '我的')
  await page('pages/mine/index')
  await home()
  await start()
  assert.deepEqual(
    await web.dom(() =>
      Array.from(document.querySelectorAll('.set-card input')).map((e) => e.value)
    ),
    ['61', '9', '12', '45']
  )
  await finish()
  const first = await api('/api/workout/detail/' + sessionId, member.accessToken)
  assert.equal(first.session.completedSets, 3)
  assert.deepEqual(first.records.map((r) => r.setRecords[0].recordMode).sort(), [
    'DURATION',
    'REPS_ONLY',
    'WEIGHT_REPS'
  ])
  assert.equal(
    first.records.find((r) => r.actionId === selected[2].id).setRecords[0].durationSeconds,
    45
  )
  console.log('PASS offline preserve/exit/reconnect/resume and three record modes')
  await start(true)
  await fillRows(10)
  await finish()
  await web.tap('.app-tabbar__item', '我的')
  await page('pages/mine/index')
  await web.tap('.performance-entry')
  await page('pages/performance/index')
  await until(
    () =>
      web.dom(() => document.querySelector('.performance-comparison')?.textContent.includes('+1')),
    'multi-session progress'
  )
  await frame('performance-comparison', false)
  await web.tap('.app-back-button')
  await page('pages/mine/index')
  await home()
  await start(true)
  const cancelId = (await api('/api/workout/today?planId=' + plan.id, member.accessToken)).draftId
  await web.tap('.discard-button')
  await web.confirm('取消')
  await until(
    () => web.dom(() => !!document.querySelector('.set-card')),
    'cancel discard keeps page'
  )
  await web.tap('.discard-button')
  await web.confirm('放弃训练')
  await page('pages/index/index')
  assert.equal(
    (await api('/api/workout/state/' + cancelId, member.accessToken)).session.status,
    'CANCELLED'
  )
  assert.equal((await api('/api/workout/history', member.accessToken)).total, 2)
  console.log('PASS self-weight/timed storage, multi-session +1 rep and discard without history')
  sql(`UPDATE user SET token_version=token_version+1 WHERE id=${member.user.id}`)
  await web.tap('.app-tabbar__item', '我的')
  await page('pages/login/login')
  await until(
    () => web.dom(() => !!document.querySelector('#username input')),
    'expired token redirects'
  )
  await login(member.user.username)
  member = await api('/api/auth/login', null, { username: member.user.username, password })
  console.log('PASS revoked token clears member session and relogin succeeds')
  const makePush = (name) =>
    api('/api/coach/push', coach.accessToken, {
      memberId: member.user.id,
      planName: name,
      coachNote: '隔离边界回归',
      actions: [{ actionId: selected[0].id, sets: 1, reps: 8, sortOrder: 0 }]
    })
  const reject = await makePush('边界拒绝'),
    expired = await makePush('边界过期'),
    accept = await makePush('边界采纳')
  sql(`UPDATE plan_push SET expires_at=DATE_SUB(NOW(),INTERVAL 1 MINUTE) WHERE id=${expired.id}`)
  await web.tap('.inbox-entry')
  await page('pages/push/index')
  await until(
    () => web.dom(() => document.querySelectorAll('.push-card').length === 3),
    'three pushes'
  )
  async function expand(name) {
    await web.dom(
      (name) =>
        Array.from(document.querySelectorAll('.push-card'))
          .find((e) => e.textContent.includes(name))
          .querySelector('.detail-button')
          .click(),
      name
    )
    await until(
      () => web.dom(() => document.querySelectorAll('.push-action').length > 0),
      'push detail'
    )
  }
  await expand('边界拒绝')
  await web.tap('.reject-button')
  await web.confirm('确认拒绝')
  await until(
    async () =>
      (await api('/api/push/detail/' + reject.id, member.accessToken)).status === 'REJECTED',
    'rejected'
  )
  assert.equal(
    (await response('/api/push/reject/' + reject.id, member.accessToken, { reason: '' })).status,
    200
  )
  assert.equal(
    (await response('/api/push/accept/' + reject.id, member.accessToken, {})).status,
    409
  )
  await expand('边界过期')
  assert.equal(
    await web.dom(() => document.querySelectorAll('.accept-button,.reject-button').length),
    0
  )
  assert.equal(
    (await response('/api/push/accept/' + expired.id, member.accessToken, {})).status,
    409
  )
  await expand('边界采纳')
  await web.tap('.accept-button')
  await web.confirm('确认采纳')
  await until(
    async () =>
      (await api('/api/push/detail/' + accept.id, member.accessToken)).status === 'ACCEPTED',
    'accepted'
  )
  const accepted = await api('/api/push/accept/' + accept.id, member.accessToken, {}),
    current = await api('/api/plan/current', member.accessToken)
  assert.equal(accepted.acceptedPlanId, current.id)
  assert.equal(
    Number(sql(`SELECT COUNT(*) FROM plan WHERE user_id=${member.user.id} AND is_frozen=0`)),
    2
  )
  await frame('push-boundaries', false)
  console.log('PASS reject/expired/idempotent decisions; accepted copy exists once')
  await web.tap('.app-back-button')
  await page('pages/mine/index')
  await web.tap('.login-entry', '退出登录')
  await page('pages/login/login')
  console.log('PASS all boundary phases')
} finally {
  disconnect()
  tunnel.close()
  adb('reverse', 'tcp:8081', 'tcp:8081')
  adb('shell', 'cmd', 'window', 'user-rotation', 'free')
  web.close()
  if (accounts.length) {
    const ids = accounts.join(',')
    sql(
      `DELETE FROM coach_member WHERE created_by IN (${ids});DELETE FROM plan_push WHERE coach_id IN (${ids});UPDATE user SET active_plan_id=NULL WHERE id IN (${ids});DELETE FROM body_measurement WHERE user_id IN (${ids});DELETE FROM record WHERE user_id IN (${ids});DELETE FROM workout_session WHERE user_id IN (${ids});UPDATE plan SET origin_plan_id=NULL WHERE user_id IN (${ids});DELETE FROM plan WHERE user_id IN (${ids});DELETE FROM recommendation WHERE member_id IN (${ids}) OR requested_by IN (${ids});DELETE FROM user WHERE id IN (${ids})`
    )
  }
  console.log('Isolated boundary fixtures cleaned and rotation unlocked')
}
