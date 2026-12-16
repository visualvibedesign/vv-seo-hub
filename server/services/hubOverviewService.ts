// Hub Overview (/): the numbers that don't come from the Vibe SEO check-in, for every active client at once.
//   Search Console (seo_metric_daily) · Semrush Position Tracking (seo_rank_snapshots) · GBP typed periods
//   (seo_gbp_snapshots) · the 6-week visitors line (seo_site_visit_weeks, migration 0031; Google Analytics users until
//   4+ weeks are stored). Reads only. A source a client hasn't linked / used = null for that client, never 0.
import type { HubClientNumbers, HubKeywordMove, HubOverview, HubRange, HubTrend } from '../../src/types/seo.js'
import { db, must, pagedRows } from '../clients/supabase.js'
import { gscTotals } from './metricsService.js'
import { agencyDay } from '../../src/lib/agencyTime.js'
import { weekStart } from '../../src/lib/hubOverview.js'

const DAY = 86_400_000
const RANGE_DAYS: Record<HubRange, number> = { week: 7, '30d': 30 }
/** Weekly Vibe SEO history needed before the line switches from Google Analytics to it (Angel, Dec 16). */
const VIBE_WEEKS_NEEDED = 4
const TREND_WEEKS = 6
const MOVES_SHOWN = 6

const iso = (t: number) => new Date(t).toISOString().slice(0, 10)
const addDays = (d: string, n: number) => iso(Date.parse(`${d}T00:00:00Z`) + n * DAY)

export const hubRangeOf = (v: string | null): HubRange => (v === '30d' ? '30d' : 'week')

export async function hubOverview(range: HubRange): Promise<HubOverview> {
  const n = RANGE_DAYS[range]
  const clients = must(await db().from('seo_clients').select('id, site_id').eq('status', 'active'), 'Loading clients') as { id: string; site_id: string }[]
  const ids = clients.map((c) => c.id)
  if (!ids.length) return { range, clients: [], moves: [], movesDays: n, trend: null, bestPages: [] }
  const links = must(await db().from('seo_google_links').select('client_id, gsc_property, ga4_property').in('client_id', ids), 'Loading Google links') as { client_id: string; gsc_property: string | null; ga4_property: string | null }[]

  const [gsc, ranks, gbp, trend, pages] = await Promise.all([
    searchConsole(links.filter((l) => l.gsc_property).map((l) => l.client_id), n),
    rankings(ids, n),
    gbpActions(ids),
    visitorsTrend(ids, links.filter((l) => l.ga4_property).map((l) => l.client_id)),
    bestPages(ids),
  ])
  return {
    range,
    clients: clients.map((c) => ({ siteId: c.site_id, gsc: gsc.get(c.id) ?? null, ranks: ranks.now.get(c.id) ?? null, gbp: gbp.get(c.id) ?? null })),
    moves: ranks.moves.flatMap((m) => { const c = clients.find((x) => x.id === m.clientId); return c ? [{ ...m.move, siteId: c.site_id }] : [] }).slice(0, MOVES_SHOWN),
    movesDays: n,
    trend,
    bestPages: pages.flatMap((p) => { const c = clients.find((x) => x.id === p.client_id); return c ? [{ siteId: c.site_id, url: p.label, clicks: p.clicks, impressions: p.impressions, position: p.position === null ? null : Number(p.position), from: p.period_from, to: p.period_to }] : [] }),
  }
}

type Daily = { client_id: string; metric: string; day: string; value: string | number }

/** Clicks + position for the last n days Google has (per client) vs the n days before. */
async function searchConsole(clientIds: string[], n: number): Promise<Map<string, HubClientNumbers['gsc']>> {
  const out = new Map<string, HubClientNumbers['gsc']>()
  if (!clientIds.length) return out
  const since = iso(Date.now() - (2 * n + 14) * DAY) // Google runs 2–3 days behind
  const byClient = new Map<string, Map<string, Record<string, number>>>()
  for await (const r of pagedRows<Daily>(
    (a, b) => db().from('seo_metric_daily').select('client_id, metric, day, value').eq('source', 'gsc').in('client_id', clientIds).in('metric', ['clicks', 'impressions', 'position']).gte('day', since).order('client_id').order('day').order('metric').range(a, b),
    'Loading Search Console numbers',
  )) {
    const days = byClient.get(r.client_id) ?? new Map<string, Record<string, number>>()
    const d = days.get(r.day) ?? {}
    d[r.metric] = Number(r.value)
    days.set(r.day, d)
    byClient.set(r.client_id, days)
  }
  for (const [id, days] of byClient) {
    const to = [...days.keys()].sort().pop()
    if (!to) continue
    const from = addDays(to, -(n - 1))
    const now = gscTotals(days, from, to)
    const prev = gscTotals(days, addDays(from, -n), addDays(from, -1))
    if (now.clicks === null) continue
    out.set(id, {
      clicks: { now: now.clicks, before: prev.days ? prev.clicks : null },
      impressions: { now: now.impressions ?? 0, before: prev.days ? prev.impressions : null },
      position: { now: now.position, before: prev.days ? prev.position : null },
      to,
    })
  }
  return out
}

type Snap = { client_id: string; keyword: string; keyword_key: string; checked_on: string; position: number | null }

/** Latest saved Semrush date per client: top-10 count + the moves since the saved date n days earlier (else the one before). */
async function rankings(clientIds: string[], n: number) {
  const now = new Map<string, NonNullable<HubClientNumbers['ranks']>>()
  const moves: { clientId: string; move: Omit<HubKeywordMove, 'siteId'> }[] = []
  const since = iso(Date.now() - (n + 60) * DAY)
  const byClient = new Map<string, Snap[]>()
  for await (const r of pagedRows<Snap>(
    (a, b) => db().from('seo_rank_snapshots').select('client_id, keyword, keyword_key, checked_on, position').in('client_id', clientIds).gte('checked_on', since).order('client_id').order('checked_on').order('keyword_key').range(a, b),
    'Loading rankings',
  ))
    byClient.set(r.client_id, [...(byClient.get(r.client_id) ?? []), r])
  for (const [id, snaps] of byClient) {
    const dates = [...new Set(snaps.map((s) => s.checked_on))].sort()
    const latest = dates[dates.length - 1]
    const cut = addDays(latest, -n)
    const prev = dates.filter((d) => d <= cut).pop() ?? dates.filter((d) => d < latest).pop() ?? null
    const last = snaps.filter((s) => s.checked_on === latest)
    const top10 = (list: Snap[]) => list.filter((s) => s.position !== null && s.position >= 1 && s.position <= 10).length
    const before = prev ? snaps.filter((s) => s.checked_on === prev) : []
    now.set(id, { top10: top10(last), top10Before: prev ? top10(before) : null, tracked: last.length, on: latest })
    if (!prev) continue
    const was = new Map(before.map((s) => [s.keyword_key, s.position]))
    for (const s of last) {
      const before = was.get(s.keyword_key)
      // Only real moves between two positions: entering / leaving the top 100 has no number to compare.
      if (before === null || before === undefined || s.position === null || before === s.position) continue
      moves.push({ clientId: id, move: { keyword: s.keyword, from: before, to: s.position, change: before - s.position } })
    }
  }
  moves.sort((a, b) => Math.abs(b.move.change) - Math.abs(a.move.change) || (a.move.to ?? 999) - (b.move.to ?? 999))
  return { now, moves }
}

/** Calls + direction requests: the newest typed period vs the one before (as typed, any length). */
async function gbpActions(clientIds: string[]): Promise<Map<string, HubClientNumbers['gbp']>> {
  const rows = must(
    await db().from('seo_gbp_snapshots').select('client_id, period_from, period_to, calls, directions, website_clicks, views, reviews, rating').in('client_id', clientIds).order('period_to', { ascending: false }),
    'Loading GBP numbers',
  ) as { client_id: string; period_from: string; period_to: string; calls: number | null; directions: number | null; website_clicks: number | null; views: number | null; reviews: number | null; rating: number | string | null }[]
  const actions = (r: (typeof rows)[number]) => (r.calls === null && r.directions === null ? null : (r.calls ?? 0) + (r.directions ?? 0))
  const out = new Map<string, HubClientNumbers['gbp']>()
  for (const id of clientIds) {
    const mine = rows.filter((r) => r.client_id === id && actions(r) !== null)
    if (!mine[0]) continue
    const r = mine[0]
    out.set(id, {
      actions: { now: actions(r)!, before: mine[1] ? actions(mine[1]) : null },
      from: r.period_from,
      to: r.period_to,
      calls: r.calls,
      directions: r.directions,
      websiteClicks: r.website_clicks,
      views: r.views,
      reviews: r.reviews,
      rating: r.rating === null ? null : Number(r.rating),
    })
  }
  return out
}

/** The stored Vibe SEO weeks once 4+ exist; until then Google Analytics users (daily users added up per 7 days). */
async function visitorsTrend(clientIds: string[], ga4Ids: string[]): Promise<HubTrend | null> {
  const thisWeek = weekStart(agencyDay(new Date().toISOString()))
  const r = await db()
    .from('seo_site_visit_weeks')
    .select('client_id, week_start, visitors')
    .in('client_id', clientIds)
    .gte('week_start', addDays(thisWeek, -7 * (TREND_WEEKS + 2)))
    .not('visitors', 'is', null)
  // Before migration 0031 has run the table isn't there: fall back to Google Analytics, don't fail the page.
  const stored = r.error ? [] : ((r.data ?? []) as { client_id: string; week_start: string; visitors: number }[])
  const weeks = [...new Set(stored.map((w) => w.week_start))].sort()
  if (weeks.length >= VIBE_WEEKS_NEEDED) {
    const shown = weeks.slice(-TREND_WEEKS)
    return {
      source: 'vibe',
      clients: new Set(stored.filter((w) => shown.includes(w.week_start)).map((w) => w.client_id)).size,
      weeks: shown.map((start) => ({ start, total: stored.filter((w) => w.week_start === start).reduce((s, w) => s + w.visitors, 0) })),
    }
  }
  if (!ga4Ids.length) return null
  const since = iso(Date.now() - (TREND_WEEKS * 7 + 10) * DAY)
  const users: Daily[] = []
  for await (const row of pagedRows<Daily>(
    (a, b) => db().from('seo_metric_daily').select('client_id, metric, day, value').eq('source', 'ga4').eq('metric', 'users').in('client_id', ga4Ids).gte('day', since).order('day').order('client_id').range(a, b),
    'Loading Google Analytics users',
  ))
    users.push(row)
  const end = users.map((u) => u.day).sort().pop()
  if (!end) return null
  const out: HubTrend['weeks'] = []
  for (let i = TREND_WEEKS - 1; i >= 0; i--) {
    const to = addDays(end, -7 * i)
    const from = addDays(to, -6)
    out.push({ start: from, total: users.filter((u) => u.day >= from && u.day <= to).reduce((s, u) => s + Number(u.value), 0) })
  }
  return { source: 'ga4', clients: new Set(users.map((u) => u.client_id)).size, weeks: out }
}

type TopPage = { client_id: string; label: string; clicks: number; impressions: number; position: number | string | null; period_from: string; period_to: string }

/** The 3 pages with the most clicks across all clients, from each client's stored 28-day Search Console page list. */
async function bestPages(clientIds: string[]): Promise<TopPage[]> {
  // The table holds 28-day, 3- and 12-month lists, each with the period before it, up to 1,000 pages each: read every
  // page with clicks, then keep each client's latest 28-day list only.
  const rows: TopPage[] = []
  for await (const r of pagedRows<TopPage>(
    (a, b) => db().from('seo_metric_top').select('client_id, label, clicks, impressions, position, period_from, period_to').eq('dimension', 'page').in('client_id', clientIds).gt('clicks', 0).order('client_id').order('period_to').order('label').range(a, b),
    'Loading top pages',
  ))
    if (Math.round((Date.parse(r.period_to) - Date.parse(r.period_from)) / DAY) === 27) rows.push(r)
  const latest = new Map<string, string>()
  for (const r of rows) if (r.period_to > (latest.get(r.client_id) ?? '')) latest.set(r.client_id, r.period_to)
  return rows
    .filter((r) => r.period_to === latest.get(r.client_id))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
    .slice(0, 3)
}
