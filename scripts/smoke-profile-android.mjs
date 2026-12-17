// Actual device profile selectors and unsaved-return confirmations, isolated DB only.
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { androidWebview, assertIsolatedAndroidApi, until } from './android-webview.mjs'
assertIsolatedAndroidApi()
assert.ok(process.env.MYSQL_PWD)
const sql = (q) =>
  execFileSync('mysql', ['-uroot', '-h127.0.0.1', '-N', 'fitness_stage2_test', '-e', q], {
    encoding: 'utf8'
  })
assert.equal(sql('SELECT DATABASE()').trim(), 'fitness_stage2_test')
async function api(path, token, body) {
  const response = await fetch('http://127.0.0.1:8081' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  const result = await response.json()
  assert.equal(response.status, 200, result.msg)
  return result.data
}
let id, web
try {
  const username = 'tablet_profile_' + Date.now(),
    password = 'tablet-profile-test'
  const session = await api('/api/auth/login', null, { username, password })
  id = session.user.id
  web = await androidWebview()
  await web.connect('pages/login/login')
  await web.fill('#username input', username)
  await web.fill('#password input', password)
  await web.tap('.submit-button')
  await web.connect('pages/mine/index')
  await web.tap('.status-card')
  await web.connect('pages/profile/index')
  await until(
    () => web.dom(() => document.querySelectorAll('.equipment-chip').length === 16),
    'profile ready'
  )
  async function choose(field, label) {
    await web.tap('.' + field + '-select')
    await web.tap('.sheet-option', label)
    await until(() => web.dom(() => !document.querySelector('.select-sheet')), 'sheet closed')
  }
  await web.tap('.goal-select')
  await mkdir('.backups/tablet-profile', { recursive: true })
  await web.screenshot('.backups/tablet-profile/goal-sheet.png')
  await web.tap('.sheet-option', '减脂')
  await choose('level', '入门')
  await choose('days', '3 天')
  await web.tap('.preset-button', '居家哑铃')
  await web.confirm('确认应用')
  await web.tap('.limitation-attention')
  await web.tap('.limitation-part', '膝部')
  await web.tap('.save-profile')
  await web.connect('pages/mine/index')
  const profile = await api('/api/profile', session.accessToken)
  assert.equal(profile.goal, '减脂')
  assert.equal(profile.fitnessLevel, 'BEGINNER')
  assert.equal(profile.weeklyTrainingDays, 3)
  assert.ok(profile.availableEquipment.includes('哑铃'))
  assert.ok(profile.trainingLimitations.includes('膝部'))
  await web.tap('.status-card')
  await web.connect('pages/profile/index')
  await until(
    () => web.dom(() => document.querySelector('.goal-select')?.textContent.includes('减脂')),
    'saved profile'
  )
  await choose('goal', '增肌')
  await web.tap('.profile-back')
  await web.confirm('取消')
  assert.ok(
    await web.dom(() => document.querySelector('.goal-select').textContent.includes('增肌'))
  )
  assert.equal((await api('/api/profile', session.accessToken)).goal, '减脂')
  await web.tap('.profile-back')
  await web.confirm('放弃修改')
  await web.connect('pages/mine/index')
  await web.tap('.login-entry', '退出登录')
  console.log(
    'PASS native profile: goal/level/days sheets, equipment preset, limitation choice, save/reload and cancel/discard unsaved edits'
  )
} finally {
  web?.close()
  if (id) sql('DELETE FROM user WHERE id=' + id)
}
