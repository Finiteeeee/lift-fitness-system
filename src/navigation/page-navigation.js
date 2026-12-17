// One departure per page instance. API completion precedes native window animations,
// so only the source page's onShow (returning to it) or a failure unlocks navigation.
export function createPageNavigation(runtime) {
  let leaving = false
  function reset() {
    leaving = false
  }
  function run(method, options) {
    if (leaving) return false
    leaving = true
    function fail(error) {
      reset()
      if (options.fail) options.fail(error)
      else runtime.showToast({ title: '页面未能打开，请重试', icon: 'none' })
    }
    try {
      runtime[method]({ ...options, fail })
    } catch (error) {
      fail(error)
    }
    return true
  }
  return { run, reset }
}
