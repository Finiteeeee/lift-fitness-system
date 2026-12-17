import { readFileSync, existsSync, readdirSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { parse, compileScript, compileTemplate } from 'vue/compiler-sfc'
import ts from 'typescript'
import { tabs } from '../src/navigation/tabs.js'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const pages = JSON.parse(read('src/pages.json'))

test('all configured pages and shared navigation resolve to existing UniApp routes', () => {
  const routes = pages.pages.map((p) => p.path)
  assert.equal(new Set(routes).size, routes.length)
  for (const route of routes) {
    assert.match(route, /^pages\/[a-z]+\/[a-z]+$/)
    assert.ok(existsSync(new URL('../src/' + route + '.vue', import.meta.url)))
  }
  assert.equal(new Set(tabs.map((t) => t.key)).size, 4)
  for (const tab of tabs) assert.ok(routes.includes(tab.path.slice(1)))
})

test('every page and shared component has a valid Vue script and template', () => {
  const components = readdirSync(new URL('../src/components/ui/', import.meta.url))
    .filter((p) => p.endsWith('.vue'))
    .map((p) => 'src/components/ui/' + p)
  for (const file of [
    ...pages.pages.map((p) => 'src/' + p.path + '.vue'),
    ...components,
    'src/components/RestTimer.vue'
  ]) {
    const { descriptor, errors } = parse(read(file), { filename: file })
    assert.deepEqual(errors, [], file)
    if (descriptor.scriptSetup) compileScript(descriptor, { id: file })
    const result = compileTemplate({
      source: descriptor.template.content,
      filename: file,
      id: file
    })
    assert.deepEqual(result.errors, [], file)
  }
})

const moduleCode = ts.transpileModule(read('src/utils/request.ts'), {
  compilerOptions: { module: ts.ModuleKind.ESNext }
}).outputText
const { request } = await import(
  'data:text/javascript;base64,' + Buffer.from(moduleCode).toString('base64')
)
test('request unwraps successful payloads and sends method, body and API path', async () => {
  let options
  globalThis.uni = {
    request(o) {
      options = o
      o.success({ statusCode: 200, data: { code: 200, data: { id: 9 } } })
    }
  }
  assert.deepEqual(
    await request('/api/plan/create', { method: 'POST', data: { planName: '训练' } }),
    { id: 9 }
  )
  assert.equal(options.url, 'http://localhost:8080/api/plan/create')
  assert.equal(options.method, 'POST')
  assert.deepEqual(options.data, { planName: '训练' })
})
test('request exposes HTTP, business and network failures for page recovery', async () => {
  for (const [response, message] of [
    [{ statusCode: 401, data: { msg: '请先登录' } }, '请先登录'],
    [{ statusCode: 200, data: { code: 400, msg: '计划无效' } }, '计划无效']
  ]) {
    globalThis.uni = {
      request(o) {
        o.success(response)
      }
    }
    await assert.rejects(request('/api/plan/list'), new RegExp(message))
  }
  globalThis.uni = {
    request(o) {
      o.fail({ errMsg: '连接失败' })
    }
  }
  await assert.rejects(request('/api/action/list'), /连接失败/)
  delete globalThis.uni
})

test('requests carry persisted tokens and protected 401 clears session without clearing login on bad password', async () => {
  const removed = []
  const events = []
  let headers
  globalThis.uni = {
    getStorageSync: () => ({ accessToken: 'test-token' }),
    removeStorageSync: (key) => removed.push(key),
    $emit: (event) => events.push(event),
    request(options) {
      headers = options.header
      options.success({ statusCode: 401, data: { msg: '已过期' } })
    }
  }
  await assert.rejects(request('/api/plan/list'), /已过期/)
  assert.equal(headers.Authorization, 'Bearer test-token')
  assert.deepEqual(removed, ['lift.auth'])
  assert.deepEqual(events, ['auth:expired'])
  await assert.rejects(request('/api/auth/login', { method: 'POST' }), /已过期/)
  assert.deepEqual(headers, {})
  assert.equal(removed.length, 1)
  delete globalThis.uni
})

test('body and secondary text meet WCAG AA on the dark glass surface', () => {
  const tokens = read('src/styles/tokens.scss')
  const color = (name) => tokens.match(new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})'))[1]
  const rgb = (hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((v) => parseInt(v, 16) / 255)
  const luminance = (values) =>
    values
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
  const surface = luminance(rgb(color('color-ground')).map((v) => 0.05 + 0.95 * v))
  for (const name of ['color-text', 'color-muted', 'color-accent']) {
    const foreground = luminance(rgb(color(name)))
    assert.ok((foreground + 0.05) / (surface + 0.05) >= 4.5, name)
  }
})
