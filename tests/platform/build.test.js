// Run after build:mp-weixin and build:app; these checks never claim an IDE/device has launched.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const root = new URL('../../', import.meta.url)
const file = (path) => new URL(path, root)
const read = (path) => readFileSync(file(path), 'utf8')

test('WeChat build contains every registered page and no inline SVG tags', () => {
  const manifest = JSON.parse(read('src/manifest.json'))
  const project = JSON.parse(read('dist/build/mp-weixin/project.config.json'))
  assert.match(manifest['mp-weixin'].appid, /^wx[a-f0-9]{16}$/)
  assert.equal(project.appid, manifest['mp-weixin'].appid)
  assert.equal(project.projectname, 'Lift')
  assert.equal(manifest['mp-weixin'].mergeVirtualHostAttributes, true)
  // Parent-scoped layout classes must reach virtual component roots on WeChat.
  for (const component of ['AppCard', 'AppPage', 'AppDock', 'AppBackButton']) {
    const wxml = read(`dist/build/mp-weixin/components/ui/${component}.wxml`)
    assert.match(wxml, /virtualHostClass/)
    assert.match(wxml, /virtualHostStyle/)
  }
  const routes = JSON.parse(read('src/pages.json')).pages.map((page) => page.path)
  const app = JSON.parse(read('dist/build/mp-weixin/app.json'))
  assert.deepEqual(app.pages, routes)
  for (const route of routes) {
    const wxml = read(`dist/build/mp-weixin/${route}.wxml`)
    assert.doesNotMatch(wxml, /<svg\b|<path\b|data:image\/svg/)
    assert.ok(existsSync(file(`dist/build/mp-weixin/${route}.js`)))
  }
  assert.match(read('dist/build/mp-weixin/pages/login/login.wxml'), /登录/)
  assert.match(read('dist/build/mp-weixin/features/member/HomeTab.wxml'), /LIFT \/ DAILY/)
  assert.doesNotMatch(read('dist/build/mp-weixin/features/member/HomeTab.wxml'), /app-dock/)
  assert.match(read('dist/build/mp-weixin/components/MemberTabs.wxml'), /home-training-dock/)
  assert.match(read('dist/build/mp-weixin/features/member/HomeTrainingDock.wxml'), /app-dock/)
  for (const route of ['index', 'plan', 'action', 'mine'])
    assert.match(read(`dist/build/mp-weixin/pages/${route}/index.json`), /member-tabs/)
  for (const feature of ['HomeTab', 'PlanTab', 'ActionTab', 'MineTab', 'HomeTrainingDock']) {
    const config = read(`dist/build/mp-weixin/features/member/${feature}.js`)
    assert.match(config, /styleIsolation:"shared"/)
    assert.match(config, /virtualHost:!0/)
  }
})

test('App build contains a native manifest, launch view and compiled page services', () => {
  const manifest = JSON.parse(read('dist/build/app/manifest.json'))
  assert.equal(manifest.name, 'Lift')
  assert.ok(manifest['@platforms'].includes('android'))
  for (const name of ['app-service.js', 'app-config-service.js', '__uniappview.html']) {
    assert.ok(read(`dist/build/app/${name}`).length > 0)
  }
  assert.match(read('dist/build/app/app-service.js'), /登录/)
})

test('both target packages include all runtime navigation images', () => {
  for (const target of ['mp-weixin', 'app']) {
    for (const name of ['home', 'plan', 'action', 'mine', 'arrow', 'search', 'bolt']) {
      for (const tone of ['accent', 'muted', 'ink']) {
        assert.ok(existsSync(file(`dist/build/${target}/static/icons/${name}-${tone}.png`)))
      }
    }
  }
})
test('action diagrams are packaged for WeChat/App and the WeChat main package stays below 2MiB', () => {
  const catalog = JSON.parse(read('src/main/resources/catalog/actions.json'))
  for (const target of ['mp-weixin', 'app']) {
    for (const name of ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'])
      assert.ok(existsSync(file(`dist/build/${target}/static/action-images/muscles/${name}.png`)))
    for (const action of catalog.filter((a) => a.demoImageId))
      assert.ok(
        existsSync(file(`dist/build/${target}/static/action-images/demos/${action.key}.jpg`))
      )
    for (const action of catalog)
      assert.ok(
        existsSync(file(`dist/build/${target}/static/action-images/movements/${action.key}.png`))
      )
  }
  function size(path) {
    return readdirSync(file(path), { withFileTypes: true }).reduce(
      (total, entry) =>
        total +
        (entry.isDirectory()
          ? size(path + '/' + entry.name)
          : statSync(file(path + '/' + entry.name)).size),
      0
    )
  }
  assert.ok(size('dist/build/mp-weixin') < 2 * 1024 * 1024, 'WeChat main package exceeds 2MiB')
  // Detail sizing belongs inside the image component: parent scoped overrides
  // can be lost across WeChat virtual hosts inside card slots.
  assert.match(
    read('dist/build/mp-weixin/components/ActionImage.wxss'),
    /\.action-image--detail[^}]*width:100%[^}]*height:260px/
  )
})

// Verify compiled output, not just source directives: native compatibility CSS must
// never be shipped into the other two renderers.
test('Android layout fallbacks are compiled into App only', () => {
  function styles(directory, extension) {
    return readdirSync(file(directory), { withFileTypes: true })
      .map((entry) => {
        const path = directory + '/' + entry.name
        return entry.isDirectory()
          ? styles(path, extension)
          : entry.name.endsWith(extension)
            ? read(path)
            : ''
      })
      .join('\n')
  }
  const appCss = styles('dist/build/app', '.css')
  assert.match(appCss, /\.app-page--android/)
  assert.match(appCss, /word-break:\s*break-word/)
  for (const [target, extension] of [
    ['h5', '.css'],
    ['mp-weixin', '.wxss']
  ]) {
    assert.doesNotMatch(styles('dist/build/' + target, extension), /\.app-page--android/)
  }
})
