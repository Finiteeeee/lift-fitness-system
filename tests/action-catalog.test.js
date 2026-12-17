import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { filterActions, defaultActionFilters } from '../src/utils/action-filters.js'
import { profileOptions } from './fixtures/profile-options.js'
const catalog = JSON.parse(readFileSync('src/main/resources/catalog/actions.json', 'utf8'))
test('curated 48-action library preserves 12 legacy IDs and uses only the six canonical muscle tags', () => {
  assert.equal(catalog.length, 48)
  assert.equal(new Set(catalog.map((a) => a.name)).size, 48)
  const known = profileOptions.equipmentGroups.flatMap((g) => g.items)
  for (const [i, a] of catalog.entries()) {
    assert.match(a.name, /^[\u4e00-\u9fff]+$/)
    assert.equal(a.legacyId, i < 12 ? i + 1 : null)
    assert.ok(['胸', '背', '腿', '肩', '手臂', '核心'].includes(a.targetMuscle))
    assert.ok(known.includes(a.equipment))
    assert.ok(a.requiredEquipment.every((e) => known.includes(e)))
    assert.ok(a.steps.length >= 2)
    if (a.demoImageId) assert.ok(existsSync('src/static/action-images/demos/' + a.key + '.jpg'))
  }
})
test('muscle, equipment, difficulty and keyword filters combine without mutating source or faking recommendations', () => {
  const items = catalog.map((a, i) => ({ ...a, id: i + 1 })),
    copy = structuredClone(items)
  const base = defaultActionFilters()
  const subset = filterActions(items, {
    ...base,
    muscle: '胸',
    equipment: '哑铃',
    difficulty: '初级'
  })
  assert.deepEqual(
    subset.map((a) => a.name),
    ['哑铃飞鸟']
  )
  assert.equal(filterActions(items, { ...base, keyword: '不存在' }).length, 0)
  assert.ok(filterActions(items, { ...base, sort: 'easy' })[0].difficulty === '初级')
  assert.deepEqual(items, copy)
})
test('all anatomy and demonstration images are packaged locally with explicit attribution and a small asset budget', () => {
  const directory = 'src/static/action-images/'
  for (const name of ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'])
    assert.ok(existsSync(directory + 'muscles/' + name + '.png'))
  const credits = JSON.parse(readFileSync('assets/action-sources/illustrations.json', 'utf8'))
  assert.equal(credits.length, catalog.filter((a) => a.demoImageId).length)
  for (const entry of credits) {
    assert.equal(entry.author, 'Everkinetic')
    assert.equal(entry.license, 'CC BY-SA 3.0')
    assert.ok(existsSync('src' + entry.file))
  }
  const size = readdirSync(directory, { recursive: true })
    .filter((name) => statSync(directory + name).isFile())
    .reduce((n, name) => n + statSync(directory + name).size, 0)
  assert.ok(size < 1050000, 'local imagery must stay below 1.05MB')
})
