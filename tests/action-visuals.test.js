import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { actionVisual } from '../src/utils/action-visuals.js'

const catalog = JSON.parse(readFileSync('src/main/resources/catalog/actions.json', 'utf8'))
const credits = JSON.parse(readFileSync('assets/action-sources/movements.json', 'utf8'))

test('all 48 actions have distinct local static pose images, specific muscles and source licences', () => {
  const paths = new Set()
  for (const action of catalog) {
    const visual = actionVisual({ catalogKey: action.key })
    assert.ok(visual.muscles.includes('肌'))
    assert.equal(visual.frames.length, 1)
    for (const path of visual.frames) {
      assert.match(path, /^\/static\/action-images\/movements\/[a-z-]+\.png$/)
      const png = readFileSync('src' + path)
      assert.equal(png.readUInt32BE(16), 256)
      assert.equal(png.readUInt32BE(20), 256)
      const credit = credits.find((c) => c.file === path)
      assert.equal(credit.license, 'CC BY-SA 4.0')
      assert.match(credit.source, /^https:\/\/raw.githubusercontent.com\//)
      paths.add(path)
    }
  }
  assert.equal(paths.size, 48)
  assert.equal(credits.length, 48)
})

test('unknown keys never pick another action by ID; only legacy IDs can omit the key', () => {
  assert.equal(actionVisual({ catalogKey: 'unknown', id: 1 }), null)
  assert.equal(actionVisual({ id: 13 }), null)
  assert.equal(actionVisual({ id: null }), null)
  assert.equal(actionVisual({}), null)
  assert.equal(actionVisual(null), null)
  assert.equal(actionVisual({ id: 1 }), actionVisual({ catalogKey: 'barbell-bench-press' }))
})
