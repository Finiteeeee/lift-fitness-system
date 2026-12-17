// Stable for a calendar day, without network calls or refresh-time randomness.
const messages = [
  '每一组认真完成的训练，都在积累改变。',
  '今天的坚持，是送给未来自己的礼物。',
  '不必和别人比较，记住自己的每一次提升。',
  '你已经为今天的目标迈出了扎实的一步。',
  '允许节奏不同，保持向前就好。',
  '把训练留在记录里，把进步交给时间。',
  '认真练过，今天就值得肯定。',
  '一步一步来，你正在变得更有力量。'
]
export function dailyEncouragement(date) {
  const hash = [...date].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 0)
  return messages[hash % messages.length]
}
