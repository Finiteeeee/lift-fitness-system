// Small native test adapter for the API29 WebView; screenshots come from the real emulator.
import { execFileSync } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
export const adb = (...args) =>
  execFileSync('E:/AndroidSdk/platform-tools/adb.exe', [
    '-s',
    process.env.LIFT_ANDROID_SERIAL || 'emulator-5554',
    ...args
  ])
export function isolatedAndroidAddress(bundle, serial = 'emulator-5554') {
  const expected = serial.startsWith('emulator-')
    ? ['http://10.0.2.2:8081']
    : ['http://127.0.0.1:8081', 'http://127.0.0.1:18081']
  return expected.find(
    (url) => bundle.includes('"' + url + '"') || bundle.includes("'" + url + "'")
  )
}
export function assertIsolatedAndroidApi() {
  const bundle = adb(
    'shell',
    'cat',
    '/sdcard/Android/data/io.dcloud.HBuilder/apps/HBuilder/www/app-service.js'
  ).toString()
  const serial = process.env.LIFT_ANDROID_SERIAL || 'emulator-5554'
  assert.ok(
    isolatedAndroidAddress(bundle, serial),
    'Rebuild with the explicit isolated App URL (emulator 10.0.2.2:8081; physical 127.0.0.1:8081 or controlled proxy 127.0.0.1:18081); an ADB reverse alone is not sufficient'
  )
}
export async function until(probe, label) {
  for (let i = 0; i < 70; i++) {
    const value = await probe()
    if (value) return value
    await new Promise((r) => setTimeout(r, 200))
  }
  throw Error('Timed out: ' + label)
}
export async function androidWebview() {
  const name = adb('shell', 'cat', '/proc/net/unix')
    .toString()
    .match(/@webview_devtools_remote_\d+/)
  assert.ok(name, 'Start Lift in HBuilderX first')
  adb('forward', 'tcp:9223', 'localabstract:' + name[0].slice(1))
  let socket,
    sequence = 0
  const waiting = new Map()
  async function targets() {
    return (await fetch('http://127.0.0.1:9223/json/list')).json()
  }
  async function connect(title) {
    socket?.close()
    // Redirected native WebViews can remain cached. Wait for the view bridge to attach its replacement.
    await new Promise((resolve) => setTimeout(resolve, 500))
    const target = await until(
      async () =>
        (await targets())
          .filter((p) => p.title.includes(title) && !p.description.includes('"attached":false'))
          .sort(
            (a, b) =>
              Number(b.title.match(/\[(\d+)\]/)?.[1] || 0) -
              Number(a.title.match(/\[(\d+)\]/)?.[1] || 0)
          )[0],
      title
    )
    socket = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      socket.onopen = resolve
      socket.onerror = reject
    })
    socket.onmessage = (e) => {
      const message = JSON.parse(e.data),
        task = waiting.get(message.id)
      if (task) {
        waiting.delete(message.id)
        clearTimeout(task.timer)
        message.error ? task.reject(Error(message.error.message)) : task.resolve(message.result)
      }
    }
    socket.onclose = () => {
      for (const task of waiting.values()) {
        clearTimeout(task.timer)
        task.reject(Error('WebView changed during test; stop source hot reload'))
      }
      waiting.clear()
    }
  }
  const send = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++sequence,
        timer = setTimeout(() => {
          waiting.delete(id)
          reject(Error('CDP timeout'))
        }, 10000)
      waiting.set(id, { resolve, reject, timer })
      socket.send(JSON.stringify({ id, method, params }))
    })
  async function dom(fn, ...args) {
    const result = await send('Runtime.evaluate', {
      expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
      returnByValue: true,
      awaitPromise: true
    })
    if (result.exceptionDetails)
      throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  async function tap(selector, text) {
    await until(
      () =>
        dom(
          (s, t) =>
            Array.from(document.querySelectorAll(s)).some((e) => !t || e.textContent.includes(t)),
          selector,
          text
        ),
      selector
    )
    await dom(
      (s, t) => {
        var e = Array.from(document.querySelectorAll(s)).find(
          (e) => !t || e.textContent.includes(t)
        )
        e.scrollIntoView({ block: 'center' })
        e.click()
      },
      selector,
      text
    )
  }
  async function fill(selector, value) {
    await until(() => dom((s) => !!document.querySelector(s), selector), selector)
    await dom(
      (s, v) => {
        var e = document.querySelector(s)
        e.value = v
        e.dispatchEvent(new Event('input', { bubbles: true }))
      },
      selector,
      value
    )
  }
  async function screenshot(path) {
    await new Promise((r) => setTimeout(r, 500))
    await writeFile(path, adb('exec-out', 'screencap', '-p'))
  }
  async function confirm(text) {
    adb('shell', 'uiautomator', 'dump', '/sdcard/lift-window.xml')
    const xml = adb('shell', 'cat', '/sdcard/lift-window.xml').toString()
    const node = xml.match(
      new RegExp(
        '<node[^>]*text="' + text + '"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"'
      )
    )
    assert.ok(node, 'Native confirmation ' + text)
    adb(
      'shell',
      'input',
      'tap',
      String((+node[1] + +node[3]) / 2),
      String((+node[2] + +node[4]) / 2)
    )
  }
  return { targets, connect, dom, tap, fill, screenshot, confirm, close: () => socket?.close() }
}
