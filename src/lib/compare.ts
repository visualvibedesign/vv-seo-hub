// Compare clients (/compare, Angel Dec 16): the same rows as the hub Overview (hubRows), side by side. Plain rules:
// - Each scoreboard column knows which way is better (avg position: lower). Best cell green, worst red, only when 2+
//   clients have a number and they differ.
// - "Doing well / not": per measure, every client as a chart (up/down bars for changes), best first.
// Nothing is made up: a client without a number is left out of that column, shown "—".
import type { HubRow } from './hubOverview'
import { pctChange } from './hubOverview'

export type ColKey = 'score' | 'visitors' | 'clicks' | 'position' | 'top10' | 'gbp' | 'pages' | 'needs'

export type CompareCol = {
  key: ColKey
  label: string
  /** Plain words under the heading (always shown): what it is / which way is good. */
  hint: string
  /** Where the number comes from (header tooltip). */
  source: string
  /** The number used to sort and to pick best / worst. */
  value: (r: HubRow, needs: number) => number | null
  higherIsBetter: boolean
  right?: boolean
}

export const COLUMNS: CompareCol[] = [
  { key: 'score', label: 'SEO score', hint: 'site health, 0–100', source: 'Vibe SEO plugin score from the last check-in', value: (r) => (r.connected ? (r.site?.score ?? null) : null), higherIsBetter: true, right: true },
  { key: 'visitors', label: 'Visitors', hint: 'people on the site', source: 'Vibe SEO check-in, the toggle’s range', value: (r) => r.visitors?.now ?? null, higherIsBetter: true, right: true },
  { key: 'clicks', label: 'Google clicks', hint: 'from Google search', source: 'Search Console, the toggle’s range', value: (r) => r.nums?.gsc?.clicks.now ?? null, higherIsBetter: true, right: true },
  { key: 'position', label: 'Avg position', hint: 'lower = better', source: 'Search Console average position (lower is better)', value: (r) => r.nums?.gsc?.position.now ?? null, higherIsBetter: false, right: true },
  { key: 'top10', label: 'Top 10', hint: 'on page 1 · vs last import', source: 'Semrush Position Tracking, latest import', value: (r) => r.nums?.ranks?.top10 ?? null, higherIsBetter: true, right: true },
  { key: 'gbp', label: 'GBP actions', hint: 'calls + directions', source: 'Google Business Profile calls + directions, newest typed period (periods can differ per client)', value: (r) => r.nums?.gbp?.actions.now ?? null, higherIsBetter: true, right: true },
  { key: 'pages', label: 'Pages', hint: 'live on the site', source: 'Published pages the site sent', value: (r) => (r.connected ? (r.site?.pages ?? null) : null), higherIsBetter: true, right: true },
  { key: 'needs', label: 'Needs you', hint: 'to-dos, fewer = better', source: 'Open items on the client’s Needs you list (fewer is better)', value: (_r, needs) => needs, higherIsBetter: false, right: true },
]

/** Best and worst value of a column ({} when fewer than 2 clients have one, or all are equal). */
export function extremes(values: (number | null)[], higherIsBetter: boolean): { best?: number; worst?: number } {
  const v = values.filter((x): x is number => x !== null)
  if (v.length < 2) return {}
  const hi = Math.max(...v)
  const lo = Math.min(...v)
  if (hi === lo) return {}
  return higherIsBetter ? { best: hi, worst: lo } : { best: lo, worst: hi }
}

export type Measure = {
  key: string
  title: string
  source: string
  /** Value per row; null = left out. */
  value: (r: HubRow) => number | null
  format: (v: number) => string
  /** A change: the "not" side only shows a client that went down. */
  change: boolean
  higherIsBetter: boolean
}

const signed = (v: number, unit = '') => `${v > 0 ? '▲' : v < 0 ? '▼' : ''}${Math.abs(v)}${unit}`

export const MEASURES: Measure[] = [
  { key: 'score', title: 'SEO score', source: 'Vibe SEO plugin', value: (r) => (r.connected ? (r.site?.score ?? null) : null), format: String, change: false, higherIsBetter: true },
  { key: 'visitors', title: 'Visitor growth', source: 'Vibe SEO check-in', value: (r) => r.growth, format: (v) => signed(v, '%'), change: true, higherIsBetter: true },
  { key: 'clicks', title: 'Google clicks growth', source: 'Search Console', value: (r) => pctChange(r.nums?.gsc?.clicks), format: (v) => signed(v, '%'), change: true, higherIsBetter: true },
  {
    key: 'position',
    title: 'Avg position: places gained',
    source: 'Search Console (▲ = moved up)',
    value: (r) => {
      const p = r.nums?.gsc?.position
      return p && p.now !== null && p.before !== null ? Math.round((p.before - p.now) * 10) / 10 : null
    },
    format: (v) => signed(v),
    change: true,
    higherIsBetter: true,
  },
  { key: 'top10', title: 'Top 10 keywords change', source: 'Semrush Position Tracking', value: (r) => (r.nums?.ranks && r.nums.ranks.top10Before !== null ? r.nums.ranks.top10 - r.nums.ranks.top10Before : null), format: (v) => signed(v), change: true, higherIsBetter: true },
  { key: 'gbp', title: 'GBP calls + directions change', source: 'Google Business Profile', value: (r) => pctChange(r.nums?.gbp?.actions), format: (v) => signed(v, '%'), change: true, higherIsBetter: true },
]

/**
 * Every client for a measure (Angel, Dec 16: "put all clients, not just 2"): the ones with a number, best first, and
 * the names of the ones without (shown as "No data yet", never as 0).
 */
export function measureRows(rows: HubRow[], m: Measure): { shown: { row: HubRow; value: number }[]; missing: string[] } {
  const shown: { row: HubRow; value: number }[] = []
  const missing: string[] = []
  for (const row of rows) {
    const value = m.value(row)
    if (value === null) missing.push(row.client.name)
    else shown.push({ row, value })
  }
  const sign = m.higherIsBetter ? 1 : -1
  shown.sort((a, b) => sign * (b.value - a.value) || a.row.client.name.localeCompare(b.row.client.name))
  return { shown, missing: missing.sort((a, b) => a.localeCompare(b)) }
}
