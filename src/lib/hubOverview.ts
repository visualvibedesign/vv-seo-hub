// Hub Overview (/) rules, as plain functions (design docs/design SEO-Hub-Overview, handoff Dec 16):
// - Strongest SEO (Angel, Dec 16: "good SEO, high impressions and high clicks") = a mix: plugin SEO score + Google clicks +
//   impressions, each 0–100 (clicks and impressions as a share of the best client's), averaged. Connected clients with a
//   score only ("#1 of N" counts connected clients).
// - Highlights: Most Google clicks, Most impressions (any client with Search Console), Best page (from the server), Needs
//   the most help (mostHelp(): a mix).
// - Table: clients with a visitor drop first (red dot), then the rest by visitors; not connected last.
// Nothing here is guessed: a number a source didn't send stays null and shows as "—".
import type { ClientSummary, HubClientNumbers, HubPair, HubRange, SiteOverviewRow } from '../types/seo.js'
import { GUIDE } from './guide.js'

/** Monday (YYYY-MM-DD) of the calendar week a day (YYYY-MM-DD) is in. Also used by the check-in (migration 0031). */
export function weekStart(day: string): string {
  const t = Date.parse(`${day}T12:00:00Z`)
  const back = (new Date(t).getUTCDay() + 6) % 7 // Monday = 0
  return new Date(t - back * 86_400_000).toISOString().slice(0, 10)
}

/** % change, rounded; null when there's no period before (or it was 0). */
export function pctChange(p: HubPair | null | undefined): number | null {
  if (!p || p.before === null || p.before === 0) return null
  return Math.round(((p.now - p.before) / p.before) * 100)
}

export type HubRow = {
  client: ClientSummary
  site: SiteOverviewRow | undefined
  nums: HubClientNumbers | undefined
  /** Checking in from its live site (a stopped site still counts: its last numbers are real). */
  connected: boolean
  /** Visitors for the range (week or 30 days) from the Vibe SEO check-in. */
  visitors: HubPair | null
  growth: number | null
}

export function hubRows(clients: ClientSummary[], sites: Map<string, SiteOverviewRow> | undefined, nums: HubClientNumbers[] | undefined, range: HubRange): HubRow[] {
  const byId = new Map((nums ?? []).map((n) => [n.siteId, n]))
  return clients.map((client) => {
    const site = sites?.get(client.siteId)
    const connected = site?.state === 'connected'
    const visitors = connected ? ((range === 'week' ? site.visitors : site.visitors30) ?? null) : null
    return { client, site, nums: byId.get(client.siteId), connected, visitors, growth: pctChange(visitors) }
  })
}

const byName = (a: HubRow, b: HubRow) => a.client.name.localeCompare(b.client.name)

export type Strongest = { row: HubRow; of: number; points: number; parts: { score: number; clicks: number; impressions: number } }

/** SEO score + clicks share + impressions share, averaged (0–100). No Search Console = 0 for those two. */
export function strongest(rows: HubRow[]): Strongest | null {
  const on = rows.filter((r) => r.connected)
  const scored = on.filter((r) => r.site?.score !== null && r.site?.score !== undefined)
  if (!scored.length) return null
  const maxClicks = Math.max(0, ...scored.map((r) => r.nums?.gsc?.clicks.now ?? 0))
  const maxImpr = Math.max(0, ...scored.map((r) => r.nums?.gsc?.impressions.now ?? 0))
  const share = (v: number | undefined, max: number) => (max > 0 && v ? (v / max) * 100 : 0)
  const ranked = scored
    .map((row) => {
      const parts = { score: row.site!.score!, clicks: share(row.nums?.gsc?.clicks.now, maxClicks), impressions: share(row.nums?.gsc?.impressions.now, maxImpr) }
      return { row, of: on.length, parts, points: Math.round((parts.score + parts.clicks + parts.impressions) / 3) }
    })
    .sort((a, b) => b.points - a.points || b.parts.score - a.parts.score || byName(a.row, b.row))
  return ranked[0]
}

export type Highlight = { row: HubRow; value: number } | null

/** Most Google clicks / impressions for the range: every client with Search Console (it doesn't need the plugin). */
export function highlights(rows: HubRow[]): { mostClicks: Highlight; mostImpressions: Highlight } {
  const on = rows
  const pick = (vals: { row: HubRow; value: number }[], better: (a: number, b: number) => boolean): Highlight =>
    vals.reduce<Highlight>((best, v) => (!best || better(v.value, best.value) || (v.value === best.value && byName(v.row, best.row) < 0) ? v : best), null)
  const of = (f: (r: HubRow) => number | null | undefined) => on.flatMap((row) => { const value = f(row); return value === null || value === undefined ? [] : [{ row, value }] })
  return {
    mostClicks: pick(of((r) => r.nums?.gsc?.clicks.now), (a, b) => a > b),
    mostImpressions: pick(of((r) => r.nums?.gsc?.impressions.now), (a, b) => a > b),
  }
}

/** Drops first (biggest first), then connected by visitors, then not connected; names break ties. */
export function tableOrder(rows: HubRow[]): HubRow[] {
  const group = (r: HubRow) => (!r.connected ? 3 : r.growth !== null && r.growth < 0 ? 0 : r.site?.stopped ? 1 : 2)
  return [...rows].sort((a, b) => group(a) - group(b) || (group(a) === 0 ? a.growth! - b.growth! : (b.visitors?.now ?? -1) - (a.visitors?.now ?? -1)) || byName(a, b))
}

/** "Day 4 · GBP check" + progress (the step's first day / 10). All steps done = "Monthly", full bar. */
export function guideDay(current: number): { label: string; progress: number } {
  const s = GUIDE[current]
  if (!s) return { label: 'Monthly', progress: 1 }
  const day = Number(/\d+/.exec(s.day)?.[0] ?? 0)
  return { label: `${s.day.replace(/ \+ monthly$/, '')} · ${s.short}`, progress: Math.min(1, day / 10) }
}


/** Words for the date toggle's range. */
export const RANGE_TEXT: Record<HubRange, { short: string; was: string; now: string; before: string; strongest: string }> = {
  week: { short: 'week', was: 'vs last week', now: 'This week', before: 'Last week', strongest: 'this week' },
  '30d': { short: '30 days', was: 'vs the 30 days before', now: 'Last 30 days', before: '30 days before', strongest: 'last 30 days' },
}

const arrowOf = (pct: number) => (pct > 0 ? '▲' : pct < 0 ? '▼' : '')
/** "▲ 11% vs last week" / "▼ 4% · Search Console"; null pct = just the tail. */
export const deltaText = (pct: number | null, tail: string) => (pct === null ? tail : `${arrowOf(pct)} ${Math.abs(pct)}% ${tail}`.trim())

/** A client's Needs you item, as far as the "needs help" mix cares (passed in: needsYou.ts is browser-only). */
export type HelpItem = { tone: 'red' | 'orange' | 'purple'; title: string }

export type HelpPick = { row: HubRow; points: number; reasons: string[]; headline: string } | null

/** Points per signal (Angel, Dec 16: "try the mix"). Higher total = needs more help. */
export const HELP_POINTS = { perScorePointUnder75: 1, perDropPercent: 1, dropCap: 50, stopped: 15, perOrangeItem: 5 } as const

/**
 * "Needs the most help": SEO score under the plugin's 75 + visitor drop + what's waiting in Needs you (site stopped,
 * keywords to import, pages without meta…). Connected clients only, like the other highlights. Nobody scores > 0 → null.
 */
export function mostHelp(rows: HubRow[], itemsOf: (r: HubRow) => HelpItem[]): HelpPick {
  const P = HELP_POINTS
  let best: HelpPick = null
  for (const row of rows.filter((r) => r.connected)) {
    const parts: { pts: number; reason: string; headline: string }[] = []
    const score = row.site?.score
    if (score !== null && score !== undefined && score < 75) parts.push({ pts: (75 - score) * P.perScorePointUnder75, reason: `SEO score ${score}`, headline: String(score) })
    if (row.growth !== null && row.growth < 0) parts.push({ pts: Math.min(P.dropCap, -row.growth * P.perDropPercent), reason: `visitors ▼${-row.growth}%`, headline: `▼${-row.growth}%` })
    const items = itemsOf(row)
    if (items.some((i) => i.tone === 'red')) parts.push({ pts: P.stopped, reason: 'site stopped checking in', headline: 'Stopped' })
    const orange = items.filter((i) => i.tone === 'orange')
    if (orange.length) parts.push({ pts: orange.length * P.perOrangeItem, reason: orange.length === 1 ? orange[0].title.toLowerCase() : `${orange.length} things to fix`, headline: `${orange.length} to fix` })
    const points = parts.reduce((s, p) => s + p.pts, 0)
    if (points <= 0) continue
    parts.sort((a, b) => b.pts - a.pts)
    if (!best || points > best.points || (points === best.points && row.client.name.localeCompare(best.row.client.name) < 0))
      best = { row, points, reasons: parts.map((p) => p.reason), headline: parts[0].headline }
  }
  return best
}
