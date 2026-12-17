import test from 'node:test'
import assert from 'node:assert/strict'
import { isolatedAndroidAddress } from '../scripts/android-webview.mjs'
test('native regression address checks exclude formal APIs and distinguish physical USB from emulator routes', () => {
  assert.equal(isolatedAndroidAddress('base="http://10.0.2.2:8081"'), 'http://10.0.2.2:8081')
  assert.equal(
    isolatedAndroidAddress("base='http://127.0.0.1:8081'", 'tablet'),
    'http://127.0.0.1:8081'
  )
  assert.equal(
    isolatedAndroidAddress('base="http://127.0.0.1:18081"', 'tablet'),
    'http://127.0.0.1:18081'
  )
  for (const serial of ['tablet', 'emulator-5554']) {
    for (const url of [
      'http://localhost:8080',
      'http://127.0.0.1:8080',
      'http://127.0.0.1:80810',
      'http://127.0.0.1:180810'
    ])
      assert.equal(isolatedAndroidAddress('base="' + url + '"', serial), undefined)
  }
  assert.equal(isolatedAndroidAddress('base="http://127.0.0.1:8081"'), undefined)
  assert.equal(isolatedAndroidAddress('base="http://10.0.2.2:8081"', 'tablet'), undefined)
})
