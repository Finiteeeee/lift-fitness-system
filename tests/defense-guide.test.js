import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

test('defense code-location paths resolve to real files and folders', () => {
  const root = new URL('../', import.meta.url)
  const guide = readFileSync(new URL('DEFENSE_GUIDE.md', root), 'utf8')
  const paths = [
    ...guide.matchAll(
      /`((?:src\/|coach-web\/|scripts\/|controller\/|service\/|mapper\/|config\/)[^`]+)`/g
    )
  ].map((m) => m[1])
  assert.ok(paths.length > 35, 'Core flow should have concrete source locations')
  for (let path of paths) {
    if (/^(controller|service|mapper|config)\//.test(path))
      path = 'src/main/java/com/fitness/' + path
    assert.ok(existsSync(new URL(path, root)), 'Missing defense location: ' + path)
  }
})
