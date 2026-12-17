import visuals from '../data/action-visuals.json' with { type: 'json' }

// New actions use stable catalogue keys; only the original twelve have ID fallbacks.
export function actionVisual(action) {
  if (!action) return null
  if (action.catalogKey) return visuals[action.catalogKey] || null
  if (!Number.isInteger(action.id) || action.id < 1 || action.id > 12) return null
  return Object.values(visuals).find((v) => v.legacyId === action.id) || null
}
