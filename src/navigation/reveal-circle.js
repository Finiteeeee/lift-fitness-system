export const REVEAL_DURATION = 460

// Coordinates belong to the shared viewport, never to a newly created route.
export function revealCircle(width, height, point) {
  if (![width, height].every((value) => Number.isFinite(value) && value > 0))
    throw new RangeError('Reveal viewport must have a positive size')
  const x = Math.max(0, Math.min(width, Number.isFinite(point?.x) ? point.x : width / 2))
  const y = Math.max(0, Math.min(height, Number.isFinite(point?.y) ? point.y : height))
  return {
    x,
    y,
    radius: Math.ceil(Math.hypot(Math.max(x, width - x), Math.max(y, height - y))) + 1
  }
}
