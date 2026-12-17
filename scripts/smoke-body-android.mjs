// Actual Android WebView regression; requires an explicitly isolated installed bundle.
import { adb, androidWebview, assertIsolatedAndroidApi, until } from './android-webview.mjs'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
assertIsolatedAndroidApi()
assert.ok(process.env.MYSQL_PWD)
const sql = (q) =>
  execFileSync('mysql', ['-uroot', '-h127.0.0.1', '-N', 'fitness_stage2_test', '-e', q], {
    encoding: 'utf8'
  })
assert.equal(sql('SELECT DATABASE()').trim(), 'fitness_stage2_test')
let id, web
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
try {
  const username = 'android_body_' + Date.now(),
    password = 'native-body-test'
  const session = await api('/api/auth/login', null, { username, password })
  id = session.user.id
  for (const [days, weight] of [
    [7, 74],
    [3, 73]
  ]) {
    const date = new Date()
    date.setDate(date.getDate() - days)
    const measuredOn = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    await api('/api/body/save', session.accessToken, {
      measuredOn,
      weight,
      bodyFat: null,
      waist: days == 7 ? 82 : 81,
      version: 0
    })
  }
  web = await androidWebview()
  await web.connect('pages/login/login')
  await web.fill('.field-input input', username)
  await web.fill('.field-input:nth-of-type(2) input', password)
  await web.tap('.submit-button')
  await web.connect('pages/mine/index')
  await web.tap('.body-entry')
  await web.connect('pages/body/index')
  await web.fill('.body-weight input', '72.5')
  await web.fill('.body-bodyFat input', '18.2')
  await web.fill('.body-waist input', '80')
  await new Promise((resolve) => setTimeout(resolve, 300))
  await web.tap('.body-save')
  await until(
    async () => (await api('/api/body', session.accessToken)).records.length === 3,
    'native body save'
  )
  await web.tap('.body-metric', '体脂率')
  await until(
    () => web.dom(() => document.querySelectorAll('.body-trend-point').length === 1),
    'one true fat measurement'
  )
  assert.ok(
    await web.dom(() => document.querySelector('.body-latest').textContent.includes('18.2'))
  )
  await web.tap('.body-metric', '体重')
  await web.tap('.body-row .secondary-button')
  await until(
    () => web.dom(() => document.querySelector('.body-save').textContent.includes('保存修改')),
    'edit form remounted'
  )
  await web.fill('.body-weight input', '71.5')
  await web.fill('.body-bodyFat input', '')
  await new Promise((resolve) => setTimeout(resolve, 300))
  await web.tap('.body-save')
  await until(async () => {
    const d = await api('/api/body', session.accessToken)
    return d.latest.weight === 71.5 && d.latest.bodyFat === null
  }, 'native body edit')
  await until(
    () => web.dom(() => document.querySelectorAll('.body-trend-point').length === 3),
    'three trend points rendered'
  )
  const result = await web.dom(() => ({
    points: document.querySelectorAll('.body-trend-point').length,
    lines: document.querySelectorAll('.body-trend-line').length,
    overflow: document.documentElement.scrollWidth > innerWidth
  }))
  assert.equal(result.points, 3)
  assert.equal(result.lines, 2)
  assert.equal(result.overflow, false)
  await mkdir('.backups/body-native', { recursive: true })
  await web.tap('.body-periods .secondary-button', '365天')
  const size = adb('shell', 'wm', 'size')
    .toString()
    .match(/(\d+)x(\d+)/)
  assert.ok(size, 'Android screen size')
  const x = String(Math.round(Number(size[1]) * 0.5)),
    from = String(Math.round(Number(size[2]) * 0.8)),
    to = String(Math.round(Number(size[2]) * 0.25))
  adb('shell', 'input', 'swipe', x, from, x, to, '500')
  adb('shell', 'input', 'swipe', x, from, x, to, '500')
  await web.screenshot('.backups/body-native/android.png')
  await web.tap('.body-metric', '体脂率')
  await until(
    () =>
      web.dom(() => {
        var node = document.querySelector('.body-latest')
        return node && node.textContent.indexOf('暂无测量') >= 0
      }),
    'empty fat metric'
  )
  assert.equal(await web.dom(() => document.querySelectorAll('.body-trend-point').length), 0)
  await web.tap('.body-metric', '腰围')
  await until(
    () => web.dom(() => document.querySelectorAll('.body-trend-point').length === 3),
    'three waist points'
  )
  assert.equal(await web.dom(() => document.querySelectorAll('.body-trend-line').length), 2)
  assert.ok(
    await web.dom(() => document.querySelector('.body-latest').textContent.includes('80 cm'))
  )
  console.log(
    'PASS Android: real three-point line, two segments, save/edit/clear, three metrics, missing fat stays empty and no overflow'
  )
} finally {
  web?.close()
  if (id) {
    sql(`DELETE FROM body_measurement WHERE user_id=${id}`)
    sql(`DELETE FROM user WHERE id=${id}`)
  }
}
