// Use a wall-clock deadline so delayed callbacks cannot stretch a 60-second rest into several minutes.
export function secondsUntil(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((deadline - now) / 1000))
}
