// Hub Overview chart helpers (colors, slices, labels). The charts themselves: src/components/hub/HubCharts.tsx.

export type Slice = { siteId: string; name: string; color: string; value: number }

/**
 * Chart series colors, in a fixed order (clients have no color of their own: Angel, Dec 16). Checked with the dataviz
 * validator on #FFFFFF and #1A1A1A: lightness, chroma, color-blind and normal-vision separation pass; the orange (light)
 * and purple (dark) are under 3:1 contrast, so every slice also has a legend row with its name and %.
 */
export const CHART_COLORS = ['#5B3FD6', '#1F9E8A', '#D9822B', '#C2477F', '#3B7DD8', '#6E8F1F'] as const
const OTHER = '#A9A3BD' // gray "Other": context, not a series

/**
 * Donut slices: each client keeps the same color as long as the client list is the same (the color follows the client's
 * place among all active clients, never its rank). Past 6 slices the smallest fold into one gray "Other".
 */
export function donutSlices(items: { siteId: string; name: string; value: number }[], allIds: string[]): Slice[] {
  const order = [...allIds].sort()
  const big = items.length > CHART_COLORS.length ? items.slice(0, CHART_COLORS.length - 1) : items
  const rest = items.slice(big.length)
  const used = new Set<string>()
  const out: Slice[] = big.map((it) => {
    let i = Math.max(0, order.indexOf(it.siteId)) % CHART_COLORS.length
    while (used.has(CHART_COLORS[i]) && used.size < CHART_COLORS.length) i = (i + 1) % CHART_COLORS.length
    used.add(CHART_COLORS[i])
    return { ...it, color: CHART_COLORS[i] }
  })
  if (rest.length) out.push({ siteId: 'other', name: `Other (${rest.length})`, color: OTHER, value: rest.reduce((s, r) => s + r.value, 0) })
  return out
}

/** Chart label: the first word ("Acme Site Services" → "Acme"); the full name is in the tooltip. A short
 *  first word ("The", "A") takes the next one too. Works the same for every client, nothing hand-picked. */
export function shortName(name: string): string {
  const w = name.trim().split(/\s+/)
  return w.length > 1 && w[0].length <= 3 ? `${w[0]} ${w[1]}` : w[0]
}
