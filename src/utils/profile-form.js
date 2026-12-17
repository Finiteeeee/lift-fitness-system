// Keep old string-based member/coach APIs readable without discarding unknown text.
export function readProfile(profile, options) {
  const known = options.equipmentGroups.flatMap((group) => group.items)
  const equipment = [
    ...new Set(
      (profile.availableEquipment || '')
        .trim()
        .split(/[、,，;；\s]+/)
        .filter(Boolean)
    )
  ]
  const limitations = (profile.trainingLimitations || '').trim()
  const none = ['无', '无特殊限制', '无训练限制'].includes(limitations)
  const structured = limitations.match(/^关注部位：([^；]+)(?:；补充：([\s\S]*))?$/)
  return {
    goal: profile.goal || '',
    fitnessLevel: profile.fitnessLevel || '',
    weeklyTrainingDays: profile.weeklyTrainingDays || null,
    equipment: equipment.filter((item) => known.includes(item)),
    legacyEquipment: equipment.filter((item) => !known.includes(item)),
    limitationMode: none ? 'NONE' : limitations ? 'ATTENTION' : '',
    limitationParts: structured ? structured[1].split('、') : [],
    limitationNote: none ? '' : structured ? structured[2] || '' : limitations
  }
}
export function writeProfile(form, options) {
  if (!options.goals.includes(form.goal)) throw new Error('请选择训练目标')
  if (!options.levels.some((level) => level.value === form.fitnessLevel))
    throw new Error('请选择训练等级')
  if (!options.weeklyDays.includes(form.weeklyTrainingDays)) throw new Error('请选择每周训练天数')
  const equipment = [...new Set([...form.equipment, ...form.legacyEquipment])].join('、')
  if (!equipment) throw new Error('请至少选择一种实际可用器械；自重训练可选无器械')
  if (equipment.length > 500) throw new Error('器械资料超过500字，请先整理旧资料')
  if (!['NONE', 'ATTENTION'].includes(form.limitationMode))
    throw new Error('请确认是否有需要教练关注的情况')
  const parts = form.limitationParts.join('、'),
    note = form.limitationNote.trim()
  const limitations =
    form.limitationMode === 'NONE'
      ? '无'
      : parts
        ? `关注部位：${parts}${note ? `；补充：${note}` : ''}`
        : note
  if (!limitations) throw new Error('请选择关注部位，或补充需要教练了解的情况')
  if (limitations.length > 1000) throw new Error('训练限制总长度不能超过1000字')
  return {
    goal: form.goal,
    fitnessLevel: form.fitnessLevel,
    weeklyTrainingDays: form.weeklyTrainingDays,
    availableEquipment: equipment,
    trainingLimitations: limitations
  }
}
