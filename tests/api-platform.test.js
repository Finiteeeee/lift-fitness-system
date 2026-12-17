import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'
test('App-only API override cannot redirect H5 or WeChat requests', async () => {
  const source = readFileSync('src/utils/request.ts', 'utf8')
  for (const app of [true, false]) {
    const code = ts
      .transpileModule(
        app ? source : source.replace(/\/\/ #ifdef APP-PLUS[\s\S]*?\/\/ #endif/g, ''),
        { compilerOptions: { module: ts.ModuleKind.ESNext } }
      )
      .outputText.replaceAll(
        'import.meta.env',
        JSON.stringify({
          VITE_API_BASE_URL: 'http://localhost:8080',
          VITE_APP_API_BASE_URL: 'http://10.0.2.2:8081'
        })
      )
    const { request } = await import(
      'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
    )
    let target
    globalThis.uni = {
      request: (o) => {
        target = o.url
        o.success({ statusCode: 200, data: { code: 200, data: [] } })
      }
    }
    await request('/api/action/list')
    assert.equal(
      target,
      (app ? 'http://10.0.2.2:8081' : 'http://localhost:8080') + '/api/action/list'
    )
  }
})
