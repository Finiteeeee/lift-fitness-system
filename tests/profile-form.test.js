import test from 'node:test'
import assert from 'node:assert/strict'
import { readProfile, writeProfile } from '../src/utils/profile-form.js'
import { profileOptions as options } from './fixtures/profile-options.js'
const profile = {
  goal: '增肌',
  fitnessLevel: 'BEGINNER',
  weeklyTrainingDays: 3,
  availableEquipment: '哑铃、训练凳',
  trainingLimitations: '无'
}
test('profile preserves unknown equipment and free-text limitations while editing other fields', () => {
  const model = readProfile(
    {
      ...profile,
      availableEquipment: '哑铃，弹力带、哑铃',
      trainingLimitations: '之前手腕不舒服，请先沟通'
    },
    options
  )
  assert.deepEqual(model.equipment, ['哑铃'])
  assert.deepEqual(model.legacyEquipment, ['弹力带'])
  model.weeklyTrainingDays = 4
  assert.deepEqual(writeProfile(model, options), {
    ...profile,
    weeklyTrainingDays: 4,
    availableEquipment: '哑铃、弹力带',
    trainingLimitations: '之前手腕不舒服，请先沟通'
  })
})
test('profile limitation parts round-trip without requiring typed action names', () => {
  const model = readProfile(profile, options)
  model.limitationMode = 'ATTENTION'
  model.limitationParts = ['肩部', '膝部']
  model.limitationNote = '请先联系我'
  const saved = writeProfile(model, options)
  assert.equal(saved.trainingLimitations, '关注部位：肩部、膝部；补充：请先联系我')
  assert.deepEqual(readProfile(saved, options), model)
  assert.equal(
    writeProfile({ ...model, limitationNote: '' }, options).trainingLimitations,
    '关注部位：肩部、膝部'
  )
})
test('missing choices never silently become an unrestricted or fully-equipped profile', () => {
  const model = readProfile(
    { ...profile, availableEquipment: '', trainingLimitations: '' },
    options
  )
  assert.equal(model.limitationMode, '')
  assert.throws(() => writeProfile(model, options), /器械/)
  model.equipment = ['无器械']
  assert.throws(() => writeProfile(model, options), /确认/)
  model.limitationMode = 'ATTENTION'
  assert.throws(() => writeProfile(model, options), /关注部位/)
  model.limitationMode = 'NONE'
  assert.equal(writeProfile(model, options).trainingLimitations, '无')
  assert.throws(() => writeProfile({ ...model, weeklyTrainingDays: 8 }, options), /天数/)
})
