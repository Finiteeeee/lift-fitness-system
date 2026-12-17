// Read-only physical touch smoke test; no credentials and no form submission.
import { mkdir } from 'node:fs/promises'
import { adb, androidWebview, until } from './android-webview.mjs'
const web = await androidWebview()
let shown = false
try {
  await web.connect('pages/login/login')
  const point = await web.dom(() => {
    var r = document.querySelector('#username input').getBoundingClientRect()
    return {
      x: Math.round((r.x + r.width / 2) * devicePixelRatio),
      y: Math.round((r.y + r.height / 2) * devicePixelRatio)
    }
  })
  adb('shell', 'input', 'tap', String(point.x), String(point.y))
  await until(() => {
    shown = /mInputShown=true/.test(adb('shell', 'dumpsys', 'input_method').toString())
    return shown
  }, 'physical soft keyboard')
  await mkdir('.backups/tablet-keyboard', { recursive: true })
  await web.screenshot('.backups/tablet-keyboard/username.png')
  console.log(
    'PASS actual touch opened IME; inspect screenshot for occlusion. Password screenshot/manual viewing remains separate.'
  )
} finally {
  if (shown) adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
  web.close()
}
