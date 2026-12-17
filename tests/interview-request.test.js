import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

test('only interview builds expose a failed API host, without login payload, token or URL secrets', async () => {
  const source = readFileSync('src/utils/request.ts', 'utf8').replace(
    /\/\/ #ifdef APP-PLUS[\s\S]*?\/\/ #endif/g,
    ''
  )
  const warnings = []
  const originalWarn = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    for (const enabled of [false, true]) {
      warnings.length = 0
      const code = ts
        .transpileModule(source, {
          compilerOptions: { module: ts.ModuleKind.ESNext }
        })
        .outputText.replaceAll(
          'import.meta.env',
          JSON.stringify({
            VITE_API_BASE_URL: 'https://url-user:url-secret@demo.example?private-query',
            VITE_INTERVIEW_DIAGNOSTICS: enabled ? 'true' : 'false'
          })
        )
      const { request } = await import(
        'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
      )
      globalThis.uni = {
        getStorageSync: () => ({ accessToken: 'private-token' }),
        request: (o) => o.fail({ errMsg: 'net::ERR_NAME_NOT_RESOLVED' })
      }
      let message
      await assert.rejects(
        request('/api/user/login?private-path', {
          method: 'POST',
          data: { username: 'private-user', password: 'private-password' }
        }),
        (error) => {
          message = error.message
          return true
        }
      )
      assert.match(message, /ERR_NAME_NOT_RESOLVED/)
      if (enabled) {
        assert.match(message, /演示接口：demo\.example/)
        assert.equal(warnings.length, 1)
      } else {
        assert.equal(message, 'net::ERR_NAME_NOT_RESOLVED')
        assert.deepEqual(warnings, [])
      }
      assert.doesNotMatch(message + warnings.join(''), /url-user|url-secret|private-/)
    }
  } finally {
    console.warn = originalWarn
    delete globalThis.uni
  }
})
