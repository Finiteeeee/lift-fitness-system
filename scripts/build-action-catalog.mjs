// Curated content, never an automatic import of a third-party exercise database.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const entries = JSON.parse(readFileSync('src/main/resources/catalog/actions.json','utf8'))
const muscles = ['胸','背','腿','肩','手臂','核心']
const equipment = ['杠铃','哑铃','训练凳','可调训练凳','深蹲架','引体向上杆','高位下拉器械','坐姿划船器械','绳索器械','无器械','推胸器械','蝴蝶机','腿举机','腿屈伸器械','腿弯举器械','牧师凳']
assert.equal(entries.length,48)
assert.equal(new Set(entries.map(a=>a.name)).size,48)
assert.equal(new Set(entries.map(a=>a.key)).size,48)
for (const [i,a] of entries.entries()) {
  assert.match(a.name,/^[\u4e00-\u9fff]+$/)
  assert.ok(muscles.includes(a.targetMuscle) && a.secondaryMuscles.every(m=>muscles.includes(m)))
  assert.ok(equipment.includes(a.equipment) && a.requiredEquipment.every(e=>equipment.includes(e)))
  assert.ok(['初级','中级','高级'].includes(a.difficulty))
  assert.ok(['WEIGHT_REPS','REPS_ONLY','DURATION'].includes(a.recordMode))
  assert.ok(a.steps.length>=2 && a.tips.length>10)
  assert.equal(a.legacyId,i<12?i+1:null)
}
const q=s=>"'"+s.replaceAll("'","''")+"'"
let sql=`-- Curated 48 Chinese actions; existing IDs/names and all historical references stay intact.\n-- Generated once from catalog/actions.json. Never edit an already applied migration.\nALTER TABLE action ADD catalog_key VARCHAR(80) NULL, ADD required_equipment VARCHAR(500) NULL, ADD secondary_muscles VARCHAR(100) NOT NULL DEFAULT '', ADD UNIQUE KEY uk_action_catalog_key(catalog_key);\n`
for (const a of entries) {
  if(a.legacyId) sql+=`UPDATE action SET target_muscle=${q(a.targetMuscle)},catalog_key=${q(a.key)},required_equipment=${q(a.requiredEquipment.join('、'))},secondary_muscles=${q(a.secondaryMuscles.join('、'))} WHERE id=${a.legacyId} AND name=${q(a.name)};\n`
  else sql+=`INSERT INTO action(name,target_muscle,equipment,difficulty,description,record_mode,catalog_key,required_equipment,secondary_muscles) VALUES (${[a.name,a.targetMuscle,a.equipment,a.difficulty,a.steps.join(' '),a.recordMode,a.key,a.requiredEquipment.join('、'),a.secondaryMuscles.join('、')].map(q).join(',')});\n`
}
const output='src/main/resources/db/migration/V7__curated_action_library.sql'
if(process.argv.includes('--write')) writeFileSync(output,sql)
else assert.equal(readFileSync(output,'utf8').replaceAll('\r\n','\n'),sql)
console.log('PASS 48 curated actions: Chinese names, 6 muscle tags, known equipment, legacy IDs, frozen migration')
