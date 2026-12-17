export const bodyMetrics = [
  { key: 'weight', label: '体重', unit: 'kg', deltaUnit: 'kg' },
  { key: 'bodyFat', label: '体脂率', unit: '%', deltaUnit: '个百分点' },
  { key: 'waist', label: '腰围', unit: 'cm', deltaUnit: 'cm' }
]
export function bodyTrend(records, key) {
  const points = [...records]
    .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn))
    .map((r) => ({
      date: r.measuredOn,
      value:
        r[key] == null || r[key] === '' || !Number.isFinite(Number(r[key])) ? null : Number(r[key])
    }))
  const valid = points.filter((p) => p.value !== null)
  const first = valid[0] || null,
    latest = valid[valid.length - 1] || null
  const values = valid.map((p) => p.value),
    low = Math.min(...values),
    high = Math.max(...values)
  const padding = valid.length ? Math.max(0.5, (high - low) * 0.1) : 0
  const min = valid.length ? Math.floor((low - padding) * 100) / 100 : 0
  const max = valid.length ? Math.ceil((high + padding) * 100) / 100 : 1
  return {
    points,
    first,
    latest,
    count: valid.length,
    delta: valid.length >= 2 ? Math.round((latest.value - first.value) * 100) / 100 : null,
    min,
    max
  }
}
export function bodyChange(model, key) {
  const metric = bodyMetrics.find((m) => m.key === key)
  if (model.delta === null) return '至少两次有效测量后显示变化'
  return `所选时段较首次变化 ${model.delta > 0 ? '+' : ''}${model.delta.toFixed(2)} ${metric.deltaUnit}（${model.first.date} 至 ${model.latest.date}）`
}
export function bodyLines(model) {
  const width = Math.max(256, model.points.length * 36),
    day = (date) => Date.parse(date + 'T00:00:00Z')
  const start = day(model.points[0]?.date),
    end = day(model.points[model.points.length - 1]?.date)
  const dots = model.points.map((p, i) => ({
    ...p,
    index: i,
    x: end > start ? 16 + ((day(p.date) - start) / (end - start)) * (width - 32) : width / 2,
    y: p.value === null ? null : 16 + ((model.max - p.value) / (model.max - model.min)) * 128
  }))
  const segments = []
  for (let i = 1; i < dots.length; i++) {
    const a = dots[i - 1],
      b = dots[i]
    if (a.y === null || b.y === null) continue
    segments.push({
      x: a.x,
      y: a.y,
      length: Math.hypot(b.x - a.x, b.y - a.y),
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
    })
  }
  return { width, dots: dots.filter((p) => p.value !== null), segments }
}
