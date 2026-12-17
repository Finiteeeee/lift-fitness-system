export const modeLabel = (mode) =>
  ({ WEIGHT_REPS: '负重', SUMMARY: '历史汇总负重', REPS_ONLY: '自重次数', DURATION: '计时' })[
    mode
  ] || '未知方式'
export function resultText(point, mode) {
  if (!point) return '暂无记录'
  if (mode === 'DURATION') return `${point.durationSeconds} 秒`
  if (mode === 'REPS_ONLY') return `${point.reps} 次`
  return `${Number(point.weight)} kg × ${point.reps} 次`
}
export function comparison(latest, previous, mode) {
  if (!latest || !previous) return '再完成一次相同动作与记录方式的训练后，即可对比。'
  const signed = (n) => (n > 0 ? '+' + n : String(n))
  if (mode === 'DURATION')
    return `单组时长较上次 ${signed(latest.durationSeconds - previous.durationSeconds)} 秒`
  if (mode === 'REPS_ONLY') return `单组次数较上次 ${signed(latest.reps - previous.reps)} 次`
  const weight = Math.round((Number(latest.weight) - Number(previous.weight)) * 100) / 100
  const reps = latest.reps - previous.reps
  return weight === 0
    ? `相同重量下，次数较上次 ${signed(reps)} 次`
    : `代表组重量 ${signed(weight)} kg，次数 ${signed(reps)} 次；负荷不同，请结合动作质量判断。`
}
