// Display formatting helpers.

// Percentage text for a 0..1 number, or "n/a".
export function percent(value) {
  return value === null || value === undefined ? 'n/a' : `${Math.round(Number(value) * 100)}%`
}
