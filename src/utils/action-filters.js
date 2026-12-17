export const muscleLabels = ['胸', '背', '腿', '肩', '手臂', '核心']
export function muscleLabel(value = '') {
  if (muscleLabels.includes(value)) return value
  return (
    ['胸', '背', '腿', '肩'].find((m) => value.includes(m)) ||
    (value.includes('臀')
      ? '腿'
      : /手臂|二头|三头/.test(value)
        ? '手臂'
        : /核心|腹/.test(value)
          ? '核心'
          : '')
  )
}
export const defaultActionFilters = () => ({
  keyword: '',
  muscle: '全部',
  equipment: '全部器械',
  difficulty: '全部等级',
  sort: 'default'
})
export function filterActions(actions, filters) {
  const word = filters.keyword.trim().toLocaleLowerCase()
  const result = actions.filter(
    (a) =>
      (!word ||
        [a.name, a.targetMuscle, a.equipment].some((text) =>
          (text || '').toLocaleLowerCase().includes(word)
        )) &&
      (filters.muscle === '全部' || muscleLabel(a.targetMuscle) === filters.muscle) &&
      (filters.equipment === '全部器械' || a.equipment === filters.equipment) &&
      (filters.difficulty === '全部等级' || a.difficulty === filters.difficulty)
  )
  if (filters.sort === 'name')
    result.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN') || a.id - b.id)
  else if (filters.sort === 'easy')
    result.sort(
      (a, b) =>
        ['初级', '中级', '高级'].indexOf(a.difficulty) -
          ['初级', '中级', '高级'].indexOf(b.difficulty) || a.id - b.id
    )
  else result.sort((a, b) => a.id - b.id)
  return result
}
