// This is the Android system gesture/key bar, not the app's custom TabBar.
export function applyAndroidNavigationBar(runtime) {
  if (runtime?.os?.name !== 'Android') return

  const android = runtime.android
  const version = android.importClass('android.os.Build$VERSION')
  if (version.SDK_INT < 21) return

  const window = android.invoke(android.runtimeMainActivity(), 'getWindow')
  const flags = android.importClass('android.view.WindowManager$LayoutParams')
  const color = android.importClass('android.graphics.Color')
  android.invoke(window, 'clearFlags', flags.FLAG_TRANSLUCENT_NAVIGATION)
  android.invoke(window, 'addFlags', flags.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
  android.invoke(window, 'setNavigationBarColor', color.parseColor('#0D0D12'))

  if (version.SDK_INT >= 26) {
    const view = android.importClass('android.view.View')
    const decor = android.invoke(window, 'getDecorView')
    const visibility = android.invoke(decor, 'getSystemUiVisibility')
    // White gesture/key indicators on the dark bar; preserve all other window flags.
    android.invoke(
      decor,
      'setSystemUiVisibility',
      visibility & ~view.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
    )
  }
  if (version.SDK_INT >= 29) {
    android.invoke(window, 'setNavigationBarContrastEnforced', false)
  }
}
