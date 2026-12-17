import assert from 'node:assert/strict'
import test from 'node:test'
import { checkReleaseConfig } from '../scripts/check-release-config.mjs'

const api = 'https://api.liftfitness.com'

test('release precheck accepts HTTPS API origins with an optional App override', () => {
  checkReleaseConfig({ VITE_API_BASE_URL: api })
  checkReleaseConfig({
    VITE_API_BASE_URL: api,
    VITE_APP_API_BASE_URL: 'https://mobile.liftfitness.com'
  })
})

test('release precheck rejects unusable origins without echoing their values', () => {
  for (const value of [
    undefined,
    'http://localhost:8080',
    'https://localhost',
    'https://192.168.1.10',
    'https://[::1]',
    'https://dev.trycloudflare.com',
    'https://api.lift.test',
    api + '/',
    api + '/api',
    api + '?secret=hidden',
    'https://token:hidden@api.liftfitness.com'
  ]) {
    assert.throws(
      () => checkReleaseConfig({ VITE_API_BASE_URL: value }),
      (error) => error.message.includes('VITE_API_BASE_URL') && !error.message.includes('hidden')
    )
  }
})

test('release precheck catches App-only overrides and interview diagnostics', () => {
  assert.throws(
    () =>
      checkReleaseConfig({
        VITE_API_BASE_URL: api,
        VITE_APP_API_BASE_URL: 'http://127.0.0.1:8081'
      }),
    /VITE_APP_API_BASE_URL/
  )
  assert.throws(
    () => checkReleaseConfig({ VITE_API_BASE_URL: api, VITE_INTERVIEW_DIAGNOSTICS: 'true' }),
    /VITE_INTERVIEW_DIAGNOSTICS/
  )
})
