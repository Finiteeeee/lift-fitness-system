import test from 'node:test'
import assert from 'node:assert/strict'
import { createPageNavigation } from '../src/navigation/page-navigation.js'

function setup() {
  const calls = [],
    toasts = []
  const runtime = { showToast: (value) => toasts.push(value) }
  for (const method of ['navigateTo', 'redirectTo', 'navigateBack'])
    runtime[method] = (options) => calls.push({ method, options })
  return { calls, toasts, navigation: createPageNavigation(runtime), runtime }
}
test('rapid action taps and competing exits cause one departure until the source page returns', () => {
  const { navigation, calls } = setup()
  assert.equal(navigation.run('navigateTo', { url: '/pages/action/detail?id=1' }), true)
  for (let i = 0; i < 30; i++) {
    assert.equal(navigation.run('navigateTo', { url: '/pages/action/detail?id=2' }), false)
    assert.equal(navigation.run('redirectTo', { url: '/pages/plan/index' }), false)
  }
  // Native success/complete does not mean that its window transition has finished.
  calls[0].options.success?.({})
  calls[0].options.complete?.({})
  assert.equal(navigation.run('navigateBack', {}), false)
  assert.equal(calls.length, 1)
  navigation.reset()
  assert.equal(navigation.run('navigateTo', { url: '/pages/action/detail?id=2' }), true)
  assert.equal(calls.length, 2)
})
test('failed navigation permits a retry and back fallback, and never stays locked after a throw', () => {
  const { navigation, calls, toasts, runtime } = setup()
  navigation.run('navigateBack', {
    fail: () => navigation.run('redirectTo', { url: '/pages/action/index' })
  })
  calls[0].options.fail({ errMsg: 'no previous page' })
  assert.deepEqual(
    calls.map((c) => c.method),
    ['navigateBack', 'redirectTo']
  )
  calls[1].options.fail({ errMsg: 'temporarily unavailable' })
  assert.equal(toasts.length, 1)
  runtime.navigateTo = () => {
    throw Error('bridge unavailable')
  }
  assert.equal(navigation.run('navigateTo', { url: '/pages/action/detail?id=1' }), true)
  assert.equal(toasts.length, 2)
  runtime.navigateTo = (options) => calls.push({ method: 'navigateTo', options })
  assert.equal(navigation.run('navigateTo', { url: '/pages/action/detail?id=2' }), true)
})
test('a detail page has its own exit lock without poisoning the retained library page', () => {
  const { runtime, navigation: library, calls } = setup()
  const detail = createPageNavigation(runtime)
  library.run('navigateTo', { url: '/pages/action/detail?id=1' })
  detail.run('navigateBack', {})
  detail.run('navigateBack', {})
  assert.equal(calls.length, 2)
  library.reset()
  library.run('navigateTo', { url: '/pages/action/detail?id=2' })
  assert.equal(calls.length, 3)
})
