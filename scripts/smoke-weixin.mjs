// Requires WeChat IDE automation port 9420 and an MP build with VITE_API_BASE_URL=http://127.0.0.1:8081.
import automator from 'miniprogram-automator'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
const base = 'http://127.0.0.1:8081',
  password = 'stage5-test-password',
  suffix = Date.now()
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
let mini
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
async function pageAt(path) {
  return until(async () => {
    const p = await mini.currentPage()
    return p?.path === path ? p : null
  }, path)
}
async function element(page, selector) {
  return until(() => page.$(selector), selector)
}
const output = '.backups/stage5-visual/weixin'
await mkdir(output, { recursive: true })
try {
  mini = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' })
  for (const role of ['教练', '会员'])
    accounts.push(
      await api('/api/auth/login', null, { username: `小程序回归${role}_${suffix}`, password })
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
  const errors = []
  mini.on('console', (msg) => {
    if (msg.type === 'error') {
      const detail = msg.args.map((arg) => arg?.message || arg?.stack || String(arg)).join(' ')
      console.error('WeChat console error:', detail)
      errors.push(detail)
    }
  })
  mini.on('exception', (e) => {
    errors.push(String(e.message || e))
    console.error('WeChat exception', e)
  })
  await mini.reLaunch('/pages/login/login')
  let page = await pageAt('pages/login/login')
  const inputs = await page.$$('.field-input')
  assert.equal(inputs.length, 2)
  await inputs[0].input(member.user.username)
  await inputs[1].input(password)
  await (await element(page, '.submit-button')).tap()
  page = await pageAt('pages/mine/index')
  console.log('WeChat: real login passed')
  assert.equal(await (await element(page, '.nickname')).text(), member.user.username)
  await mini.screenshot({ path: `${output}/login-mine.png` })
  await mini.reLaunch('/pages/profile/index')
  page = await pageAt('pages/profile/index')
  await (await element(page, '.profile-input')).input('3')
  const fields = await page.$$('.profile-textarea')
  await fields[0].input('哑铃、训练凳')
  await fields[1].input('无')
  await (await element(page, '.primary-button')).tap()
  await until(
    async () =>
      (await api('/api/profile', member.accessToken)).availableEquipment === '哑铃、训练凳',
    'profile saved'
  )
  await pageAt('pages/mine/index') // Wait for the form's own navigateBack fallback before issuing another route command.
  console.log('WeChat: profile saved and returned')
  await mini.reLaunch('/pages/action/index')
  page = await pageAt('pages/action/index')
  await until(async () => (await page.$$('.action-card')).length >= 10, 'real action list')
  await mini.screenshot({ path: `${output}/action-list.png` })
  await mini.reLaunch('/pages/push/index')
  page = await pageAt('pages/push/index')
  await (await element(page, '.detail-button')).tap()
  await mini.pageScrollTo(10000) // Native automation taps visible coordinates; move the decision above the floating navigation.
  await new Promise((r) => setTimeout(r, 250))
  const accept = await element(page, '.accept-button')
  await until(async () => String(await accept.property('disabled')) !== 'true', 'decision ready')
  await mini.mockWxMethod('showModal', { confirm: true, cancel: false, errMsg: 'showModal:ok' })
  await accept.tap()
  await new Promise((r) => setTimeout(r, 700))
  await mini.screenshot({ path: `${output}/accept-confirm.png` })
  await mini.restoreWxMethod('showModal')
  await until(
    async () => (await api('/api/plan/current', member.accessToken))?.planName === '小程序联调训练',
    'accepted active plan'
  )
  assert.equal((await api(`/api/push/detail/${push.id}`, member.accessToken)).status, 'ACCEPTED')
  const plan = await api('/api/plan/current', member.accessToken)
  await (await page.$$('.subtle-button'))[1].tap()
  page = await pageAt('pages/index/index')
  await (await element(page, '.start-button')).tap()
  page = await pageAt('pages/workout/index')
  await until(async () => (await page.$$('.workout-input')).length === 4, 'workout inputs')
  const values = await page.$$('.workout-input')
  await values[0].input('20')
  await values[1].input('8')
  await values[2].input('20')
  await values[3].input('8')
  await until(
    async () => (await page.$$('.action-complete')).length === 1,
    'latest workout completion control'
  )
  const checkboxes = await page.$$('.action-complete')
  for (const box of checkboxes) await box.tap()
  await until(
    async () => (await (await element(page, '.progress-count')).text()) === '2 / 2 组',
    'rendered progress'
  )
  await mini.screenshot({ path: `${output}/workout.png` })
  const complete = await element(page, '.complete-button')
  await until(async () => String(await complete.property('disabled')) !== 'true', 'workout ready')
  await complete.tap()
  await until(
    async () => (await api('/api/stats/me', member.accessToken)).completedSessions === 1,
    'completed session'
  )
  await pageAt('pages/index/index') // Wait for workout's delayed navigation before opening statistics.
  await mini.reLaunch('/pages/mine/index')
  page = await pageAt('pages/mine/index')
  const stats = await api('/api/stats/me', member.accessToken)
  assert.equal(Number(stats.totalVolume), 320)
  assert.equal(stats.trainingDays, 1)
  assert.equal(stats.trend.length, 7) // The nested native chart is visually checked in native-chart.png.
  const display = await page.$$('.stat-value')
  assert.equal(await display[0].text(), '1')
  assert.equal(await display[1].text(), '320')
  await mini.screenshot({ path: `${output}/native-chart.png` })
  assert.deepEqual(errors, [])
  console.log(
    'PASS: WeChat IDE real login/profile/actions/push acceptance/workout save/native chart (320 kg); no request or chart mocks; modal confirmation simulated because IDE native automation does not confirm it'
  )
} catch (error) {
  console.error('Failed page state', await (await mini?.currentPage())?.data().catch(() => null))
  await mini?.screenshot({ path: `${output}/failure.png` }).catch(() => {})
  throw error
} finally {
  const ids = accounts.map((a) => a.user.id)
  if (ids.length) {
    assert.ok(ids.every(Number.isSafeInteger))
    const list = ids.join(',')
    sql(
      `DELETE FROM coach_member WHERE created_by IN (${list}); DELETE FROM plan_push WHERE coach_id IN (${list}); UPDATE user SET active_plan_id=NULL WHERE id IN (${list}); DELETE FROM record WHERE user_id IN (${list}); DELETE FROM workout_session WHERE user_id IN (${list}); UPDATE plan SET origin_plan_id=NULL WHERE user_id IN (${list}); DELETE FROM plan WHERE user_id IN (${list}); DELETE FROM recommendation WHERE member_id IN (${list}) OR requested_by IN (${list}); DELETE FROM user WHERE id IN (${list});`
    )
  }
  if (mini) {
    await mini.restoreWxMethod('showModal').catch(() => {})
    await mini
      .evaluate(() => {
        wx.removeStorageSync('lift.auth')
      })
      .catch(() => {})
    await mini.reLaunch('/pages/login/login').catch(() => {})
    await mini.disconnect().catch(() => {})
  }
  console.log('Isolated WeChat fixtures cleaned')
}
