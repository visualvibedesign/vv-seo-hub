// Overview › Search · Claude reads the Search Console numbers for one range (the same ones on screen: totals vs the
// period before, top searches, top pages) and writes 3–6 short bullets: wins, drops, opportunities, things to check.
//
// - Only Search Console numbers are sent: no client name, address, contact or account details.
// - Every derived number (% change, position change, CTR as %) is worked out here, so Claude only copies numbers.
//   Any number in its answer that isn't in the data is listed as a warning on the card.
// - Saved as seo_autofill kind 'search_summary' (migration 0029), one per range (payload.range), item_count 0 so it
//   never shows in the Review queue. A new run supersedes the last one for that range. Every call is logged.
import { z } from 'zod'
import { AI_MODELS, AI_TASKS, costUsd } from '../../src/lib/aiModels.js'
import { SEARCH_BULLET_KINDS, type SearchSummary, type SearchSummaryEstimate, type SearchSummaryState } from '../../src/lib/searchSummary.js'
import type { MetricRange, MetricsOverview } from '../../src/types/seo.js'
import { db, must } from '../clients/supabase.js'
import { callStructured, countInputTokens } from './aiService.js'
import { clientRow } from './clientService.js'
import { metricsOverview } from './metricsService.js'
import { clean, unknownNumbersIn } from './vibeSummaryService.js'

export class SearchSummaryInputError extends Error {}

const TASK = 'search_summary'
const KIND = 'search_summary'
const STEP = 0
const RANGES: MetricRange[] = ['28d', '3m', '12m']
const RANGE_WORDS: Record<MetricRange, string> = { '28d': 'last 28 days', '3m': 'last 3 months', '12m': 'last 12 months' }

export function rangeOf(v: unknown): MetricRange {
  return RANGES.includes(v as MetricRange) ? (v as MetricRange) : '28d'
}

async function client(siteId: string) {
  const c = await clientRow(siteId)
  if (!c) throw new SearchSummaryInputError('That client doesn’t exist.')
  return c
}

// ---- The data ------------------------------------------------------------------------------------------------------

const r1 = (n: number) => Number(n.toFixed(1))
const pct = (n: number | null) => (n === null ? null : `${(n * 100).toFixed(1)}%`)
const path = (url: string) => url.replace(/^https?:\/\/[^/]+/, '') || '/'

function countChange(now: number | null, prev: number | null, comparable: boolean): string | null {
  if (!comparable || now === null || prev === null || prev === 0) return null
  const p = Math.round(((now - prev) / prev) * 100)
  return `${p > 0 ? '+' : ''}${p}%`
}

type Gsc = NonNullable<MetricsOverview['gsc']>
type Query = Gsc['queries'][number]

function queryRow(q: Query) {
  // Positive = moved up (better), like the ↑ on screen.
  const moved = q.prevPosition === null ? null : r1(q.prevPosition - q.position)
  return {
    query: q.label,
    clicks: q.clicks,
    impressions: q.impressions,
    ctr: pct(q.ctr),
    position: r1(q.position),
    positionBefore: q.prevPosition === null ? 'new (not in the previous period)' : r1(q.prevPosition),
    placesMoved: moved === null ? undefined : moved === 0 ? 'no change' : moved > 0 ? `up ${moved}` : `down ${Math.abs(moved)}`,
  }
}

/** The numbers Claude reads, as text: totals, the searches that matter (by clicks, by impressions, biggest moves), pages. */
function dataText(g: Gsc, range: MetricRange): string {
  const byClicks = [...g.queries].sort((a, b) => b.clicks - a.clicks).slice(0, 30)
  const byImpr = [...g.queries].sort((a, b) => b.impressions - a.impressions).slice(0, 20)
  const movers = g.queries
    .filter((q) => q.prevPosition !== null && q.impressions >= 10 && Math.abs(q.prevPosition - q.position) >= 1)
    .sort((a, b) => Math.abs(b.prevPosition! - b.position) - Math.abs(a.prevPosition! - a.position))
    .slice(0, 12)
  const data = {
    period: { range: RANGE_WORDS[range], from: g.from, to: g.to, previousFrom: g.prevFrom, previousTo: g.prevTo, comparedWithPrevious: g.comparable },
    totals: {
      clicks: g.now.clicks,
      clicksBefore: g.comparable ? g.prev.clicks : undefined,
      clicksChange: countChange(g.now.clicks, g.prev.clicks, g.comparable),
      impressions: g.now.impressions,
      impressionsBefore: g.comparable ? g.prev.impressions : undefined,
      impressionsChange: countChange(g.now.impressions, g.prev.impressions, g.comparable),
      ctr: pct(g.now.ctr),
      ctrBefore: g.comparable ? pct(g.prev.ctr) : undefined,
      averagePosition: g.now.position === null ? null : r1(g.now.position),
      averagePositionBefore: g.comparable && g.prev.position !== null ? r1(g.prev.position) : undefined,
    },
    searchesInList: g.queries.length,
    topSearchesByClicks: byClicks.map(queryRow),
    topSearchesByImpressions: byImpr.map(queryRow),
    biggestPositionMoves: movers.map(queryRow),
    topPages: g.pages.slice(0, 15).map((p) => ({ page: path(p.label), clicks: p.clicks, impressions: p.impressions })),
  }
  return `Today is ${new Date().toISOString().slice(0, 10)}.\n\n${JSON.stringify(data)}`
}

async function gscFor(siteId: string, range: MetricRange): Promise<Gsc> {
  const o = await metricsOverview(siteId, range)
  if (!o.linked.gsc) throw new SearchSummaryInputError('Search Console isn’t linked for this client.')
  if (!o.gsc || !o.gsc.queries.length) throw new SearchSummaryInputError('No Search Console numbers for this range yet. Update the numbers first.')
  return o.gsc
}

// ---- Claude -------------------------------------------------------------------------------------------------------

const SYSTEM = `You are the SEO analyst inside SEO Hub, an agency's local SEO dashboard. You get one client's Google Search Console numbers for one period, compared with the period just before. Write 3 to 6 short bullets for the agency team (not for the client) on what matters in these numbers.

Each bullet has a kind:
- win: something that went up or is working (more clicks, a search that moved up, a page doing well).
- drop: something that went down (fewer clicks, a search that fell several places).
- opportunity: a concrete chance to get more clicks, e.g. a search with many impressions but a low CTR, or a search sitting at position 5 to 20 that could reach the top 3. Say what to look at (title, meta description, the page, content).
- check: something odd worth looking into, e.g. a page URL with tracking parameters (?utm_...) in the list, a duplicate page, a sudden change.

Rules:
- Use only the data given. Never invent causes, competitors, rankings or numbers. If a reason is unknown, don't guess one.
- Copy numbers exactly as they appear in the data (positions, CTR %, % changes, places moved). Never compute new numbers.
- "placesMoved: up N" means the search moved up N places (better). "down N" means it fell.
- If comparedWithPrevious is false, don't talk about changes in totals.
- Most important first. Each bullet under 180 characters. Name the search or page it is about.
- Plain words. No em or en dashes, no emoji, no hype, no markdown.`

const Out = z.object({
  bullets: z.array(z.object({ kind: z.enum(SEARCH_BULLET_KINDS), text: z.string() })),
})

type Saved = { range: MetricRange; from: string; to: string; summary: SearchSummary; unknownNumbers: string[] }

async function latest(clientId: string, range: MetricRange): Promise<SearchSummaryState> {
  const row = (must(await db().from('seo_autofill').select('payload, created_at, ai_log_id').eq('client_id', clientId).eq('kind', KIND).eq('status', 'ready').eq('payload->>range', range).order('created_at', { ascending: false }).limit(1), 'Loading the search summary') as { payload: Saved; created_at: string; ai_log_id: string | null }[])[0]
  if (!row) return { range, summary: null, createdAt: null, from: null, to: null, unknownNumbers: [], costUsd: null }
  let cost: number | null = null
  if (row.ai_log_id) {
    const log = must(await db().from('seo_ai_log').select('cost_usd').eq('id', row.ai_log_id).maybeSingle(), 'Loading the search summary') as { cost_usd: number | string } | null
    cost = log ? Number(log.cost_usd) : null
  }
  return { range, summary: row.payload.summary, createdAt: row.created_at, from: row.payload.from ?? null, to: row.payload.to ?? null, unknownNumbers: row.payload.unknownNumbers ?? [], costUsd: cost }
}

/** The last saved summary for this range (or none yet). */
export async function searchSummaryState(siteId: string, range: MetricRange): Promise<SearchSummaryState> {
  return latest((await client(siteId)).id, range)
}

/** Cost before a run (free token count). */
export async function estimateSearchSummary(siteId: string, range: MetricRange): Promise<SearchSummaryEstimate> {
  const t = AI_TASKS[TASK]
  const inputTokens = (await countInputTokens(t.model, SYSTEM, dataText(await gscFor(siteId, range), range))) + 150 // + the output schema
  return { model: AI_MODELS[t.model].label, inputTokens, outputTokens: t.outBase, costUsd: costUsd(t.model, inputTokens, t.outBase) }
}

/** Claude writes the bullets (logged); saved (the last one for this range superseded) and returned. */
export async function runSearchSummary(siteId: string, range: MetricRange): Promise<SearchSummaryState> {
  const c = await client(siteId)
  const g = await gscFor(siteId, range)
  const user = dataText(g, range)
  const { data, logId } = await callStructured({ task: TASK, clientId: c.id, model: AI_TASKS[TASK].model, system: SYSTEM, user, schema: Out, maxTokens: 4000, effort: 'medium' })
  const summary: SearchSummary = { bullets: data.bullets.slice(0, 6).map((b) => ({ kind: b.kind, text: clean(b.text, 240) })).filter((b) => b.text) }
  if (!summary.bullets.length) throw new SearchSummaryInputError('Claude returned an empty summary. Nothing was saved; try again.')
  const saved: Saved = { range, from: g.from, to: g.to, summary, unknownNumbers: unknownNumbersIn(summary.bullets.map((b) => b.text).join(' '), user) }
  must(await db().from('seo_autofill').update({ status: 'superseded' }).eq('client_id', c.id).eq('kind', KIND).eq('status', 'ready').eq('payload->>range', range), 'Saving the search summary')
  must(await db().from('seo_autofill').insert({ client_id: c.id, step: STEP, kind: KIND, source: 'claude', status: 'ready', summary: 'Search summary', payload: saved, item_count: 0, ai_log_id: logId }), 'Saving the search summary')
  return latest(c.id, range)
}
