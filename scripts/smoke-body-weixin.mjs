// Native WeChat regression; writes are restricted to the isolated backend/database.
import automator from 'miniprogram-automator'
import { readFile, mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const output = process.env.LIFT_WEIXIN_OUTPUT || 'dist/build/mp-weixin'
const bundle = await readFile(output + '/utils/request.js', 'utf8')
assert.ok(bundle.includes('http://127.0.0.1:8081'), 'Build isolated WeChat output before running')
assert.ok(process.env.MYSQL_PWD, 'Set MYSQL_PWD locally')
const sql = (q) =>
  execFileSync('mysql', ['-uroot', '-h127.0.0.1', '-N', 'fitness_stage2_test', '-e', q], {
    encoding: 'utf8'
  })
assert.equal(sql('SELECT DATABASE()').trim(), 'fitness_stage2_test')
const mini = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9420' })
let id
async function until(fn, label) {
  for (let n = 0; n < 60; n++) {
    const v = await fn()
    if (v) return v
    await new Promise((r) => setTimeout(r, 200))
  }
  throw Error(label)
}
async function pageAt(path) {
  return until(async () => {
    try {
      const page = await mini.currentPage()
      return page?.path === path ? page : null
    } catch (error) {
      if (String(error).includes('rawPath')) return null
      throw error
    }
  }, 'page ready: ' + path)
}
async function api(path, token, body) {
  const r = await fetch('http://127.0.0.1:8081' + path, {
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
async function submit(page) {
  // Automator tap emits bindtap but does not perform the button's native form default action.
  // Feed the form submit event from actual rendered input values, leaving app/API behavior real.
  const value = {}
  for (const key of ['weight', 'bodyFat', 'waist'])
    value[key] = await (await page.$('.body-' + key)).attribute('value')
  await (await page.$('form')).trigger('submit', { value })
}
try {
  const name = 'native_body_' + Date.now(),
    password = 'native-body-test'
  const session = await api('/api/auth/login', null, { username: name, password })
  id = session.user.id
  await mini.reLaunch('/pages/login/login')
  let p = await pageAt('pages/login/login')
  const inputs = await until(async () => {
    const a = await p.$$('.field-input')
    return a.length === 2 ? a : null
  }, 'login inputs')
  await inputs[0].input(name)
  await inputs[1].input(password)
  await (await p.$('.submit-button')).tap()
  await pageAt('pages/mine/index')
  await mini.reLaunch('/pages/body/index')
  p = await pageAt('pages/body/index')
  await (await until(() => p.$('.body-weight'), 'weight input')).input('72.5')
  await (await p.$('.body-bodyFat')).input('18.2')
  await submit(p)
  await until(
    async () => (await api('/api/body', session.accessToken)).records.length === 1,
    'native form save'
  )
  await (await p.$('.body-row .secondary-button')).tap()
  await (await p.$('.body-weight')).input('71.5')
  await (await p.$('.body-bodyFat')).input('')
  await submit(p)
  await until(async () => {
    const d = await api('/api/body', session.accessToken)
    return d.latest.weight === 71.5 && d.latest.bodyFat === null
  }, 'native edit clears optional field')
  assert.equal((await p.$$('.body-trend-point')).length, 1)
  await mkdir('.backups/body-native', { recursive: true })
  await mini.screenshot({ path: '.backups/body-native/weixin.png' })
  console.log(
    'PASS WeChat: form-submit event saves/edits, optional field clears, one record and one trend point'
  )
} finally {
  if (id) {
    sql(`DELETE FROM body_measurement WHERE user_id=${id}`)
    sql(`DELETE FROM user WHERE id=${id}`)
  }
  await mini.disconnect()
}
