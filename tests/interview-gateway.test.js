import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request as httpRequest } from 'node:http'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterviewGateway } from '../scripts/interview-gateway.mjs'

test('interview gateway preserves API auth, limits exposure and serves only compiled files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lift-interview-'))
  await writeFile(join(root, 'index.html'), '<h1>Lift</h1>')
  let received
  const backend = createServer((req, res) => {
    received = {
      url: req.url,
      auth: req.headers.authorization,
      cookie: req.headers.cookie,
      origin: req.headers.origin
    }
    res.writeHead(req.headers.authorization ? 200 : 401, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ code: req.headers.authorization ? 200 : 401, name: '杠铃卧推' }))
  })
  await new Promise((r) => backend.listen(0, '127.0.0.1', r))
  const gateway = createInterviewGateway({
    backend: `http://127.0.0.1:${backend.address().port}`,
    staticRoot: root
  })
  await new Promise((r) => gateway.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${gateway.address().port}`
  try {
    assert.equal((await fetch(base + '/api/auth/me')).status, 401)
    const reply = await fetch(base + '/api/plan/list?userId=7', {
      headers: { Authorization: 'Bearer fixture', Cookie: 'private=excluded', Origin: base }
    })
    assert.equal(reply.status, 200)
    assert.deepEqual(received, {
      url: '/api/plan/list?userId=7',
      auth: 'Bearer fixture',
      cookie: undefined,
      origin: undefined
    })
    assert.equal(reply.headers.get('cache-control'), 'no-store')
    assert.equal(reply.headers.get('content-type'), 'application/json; charset=utf-8')
    const rawBody = Buffer.from(await reply.arrayBuffer())
    assert.ok(rawBody.includes(Buffer.from('杠铃卧推', 'utf8')))
    assert.equal(JSON.parse(rawBody.toString('utf8')).name, '杠铃卧推')
    assert.equal(
      (await fetch(base + '/api/auth/me', { headers: { Origin: 'https://foreign.example' } }))
        .status,
      403
    )
    assert.equal((await fetch(base + '/api/auth/me', { method: 'DELETE' })).status, 405)
    const absoluteTarget = await new Promise((resolve, reject) => {
      const req = httpRequest(base, { path: 'http://127.0.0.1:9/api/unrelated' }, (res) => {
        res.resume()
        resolve(res.statusCode)
      })
      req.on('error', reject)
      req.end()
    })
    assert.equal(absoluteTarget, 400, 'The gateway must never become an arbitrary forward proxy')
    assert.match(await (await fetch(base)).text(), /Lift/)
    for (const path of [
      '/.env.backend.properties',
      '/%2e%2e%5cpackage.json',
      '/package.json',
      '/unknown'
    ]) {
      assert.equal((await fetch(base + path)).status, 404, path)
    }
    await new Promise((r) => backend.close(r))
    assert.equal((await fetch(base + '/api/action/list')).status, 502)
  } finally {
    gateway.closeAllConnections()
    await new Promise((r) => gateway.close(r))
    backend.closeAllConnections()
    if (backend.listening) await new Promise((r) => backend.close(r))
    await rm(root, { recursive: true, force: true })
  }
})
