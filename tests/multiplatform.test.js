import { readFileSync, existsSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
test('UniApp runtime and all target compilers use the same pinned release', () => {
  const pkg = JSON.parse(read('package.json'))
  const version = pkg.devDependencies['@dcloudio/vite-plugin-uni']
  // HBuilderX and the installed Android standard runtime are both 5.26.
  // A newer compiler can build successfully but trigger a native SDK mismatch dialog.
  assert.match(version, /^3\.0\.0-50206\d+$/)
  assert.equal(pkg.dependencies.vue, '3.4.21')
  assert.equal(pkg.dependencies.pinia, '2.1.7')
  assert.equal(pkg.devDependencies['@dcloudio/types'], '3.4.31')
  for (const target of ['uni-app', 'uni-components', 'uni-h5', 'uni-mp-weixin', 'uni-app-plus']) {
    assert.equal(pkg.dependencies[`@dcloudio/${target}`], version, target)
  }
  assert.ok(pkg.scripts['build:mp-weixin'])
  assert.ok(pkg.scripts['build:app'])
})

test('runtime pages avoid inline SVG and every icon has a packaged PNG fallback', () => {
  const routes = JSON.parse(read('src/pages.json')).pages
  for (const path of routes
    .map((route) => `src/${route.path}.vue`)
    .concat('src/components/ui/AppIcon.vue')) {
    assert.doesNotMatch(read(path), /<svg\b|data:image\/svg/, path)
  }
  for (const name of ['home', 'plan', 'action', 'mine', 'arrow', 'search', 'bolt']) {
    for (const tone of ['accent', 'muted', 'ink']) {
      const path = new URL(`../src/static/icons/${name}-${tone}.png`, import.meta.url)
      assert.ok(existsSync(path))
      const png = readFileSync(path)
      assert.equal(png.subarray(1, 4).toString(), 'PNG')
      assert.equal(png.readUInt32BE(16), 72)
      assert.equal(png.readUInt32BE(20), 72)
    }
  }
})
