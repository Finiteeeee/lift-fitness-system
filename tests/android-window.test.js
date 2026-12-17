import test from 'node:test'
import assert from 'node:assert/strict'
import { applyAndroidNavigationBar } from '../src/utils/android-window.js'

function nativeRuntime(sdk) {
  const calls = []
  const window = {}
  const decor = {}
  const classes = {
    'android.os.Build$VERSION': { SDK_INT: sdk },
    'android.view.WindowManager$LayoutParams': {
      FLAG_TRANSLUCENT_NAVIGATION: 0x08000000,
      FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS: -2147483648
    },
    'android.graphics.Color': { parseColor: (value) => value },
    'android.view.View': { SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR: 16 }
  }
  return {
    calls,
    os: { name: 'Android' },
    android: {
      importClass: (name) => classes[name],
      runtimeMainActivity: () => ({}),
      invoke(_target, method, ...args) {
        calls.push([method, ...args])
        if (method === 'getWindow') return window
        if (method === 'getDecorView') return decor
        if (method === 'getSystemUiVisibility') return 16 | 1024
      }
    }
  }
}

test('Android gesture bar matches the dark page and keeps other system UI flags', () => {
  const runtime = nativeRuntime(34)
  applyAndroidNavigationBar(runtime)
  assert.ok(
    runtime.calls.some(
      ([method, value]) => method === 'setNavigationBarColor' && value === '#0D0D12'
    )
  )
  assert.ok(
    runtime.calls.some(([method, value]) => method === 'setSystemUiVisibility' && value === 1024)
  )
  assert.ok(
    runtime.calls.some(
      ([method, value]) => method === 'setNavigationBarContrastEnforced' && value === false
    )
  )
})

test('older Android skips APIs unavailable at that SDK level', () => {
  for (const sdk of [21, 25, 26, 28]) {
    const runtime = nativeRuntime(sdk)
    applyAndroidNavigationBar(runtime)
    const methods = runtime.calls.map(([method]) => method)
    assert.ok(methods.includes('setNavigationBarColor'))
    assert.equal(methods.includes('setSystemUiVisibility'), sdk >= 26)
    assert.equal(methods.includes('setNavigationBarContrastEnforced'), false)
  }
})

test('iOS, absent runtime and pre-21 Android are left untouched', () => {
  applyAndroidNavigationBar(undefined)
  applyAndroidNavigationBar({ os: { name: 'iOS' } })
  const runtime = nativeRuntime(19)
  applyAndroidNavigationBar(runtime)
  assert.deepEqual(runtime.calls, [])
})
