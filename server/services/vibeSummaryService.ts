// Vibe SEO tab · Claude reads everything a client has in SEO Hub (setup, keywords, matrix, clusters, pages, briefs,
// GBP check + care, links, Google numbers, rankings, baseline, reports, site check, Sam's steps) and writes a summary:
// what's in the data, where the strategy stands, and the next moves. Read-only: it never changes client data.
//
// - The data is loaded with the same state readers the screens use, then compacted (no ids, timestamps, empty values;
//   long lists cut) and stripped of anything private: no address, email, phone, account links or free-form notes.
// - Claude gets the numbers exactly as stored and is told never to invent facts. Every number in its answer is checked
//   against the data it got; any that isn't there is listed as a warning on the tab.
// - Saved as seo_autofill kind 'vibe_summary' (migration 0027), item_count 0 so it never shows in the Review queue.
//   A new run supersedes the last one. Every call is logged (seo_ai_log).
import { z } from 'zod'
import { AI_MODELS, AI_TASKS, costUsd } from '../../src/lib/aiModels.js'
import { VIBE_PAGE_KEYS, VIBE_PAGES, type VibeSummary, type VibeSummaryEstimate, type VibeSummaryState } from '../../src/lib/vibeSummary.js'
import { db, must } from '../clients/supabase.js'
import { callStructured, countInputTokens } from './aiService.js'
import { clientDetail, clientRow } from './clientService.js'
import { listKeywords } from './keywordService.js'
import { getMatrix } from './matrixService.js'
import { listClusters } from './clusterService.js'
import { pagesState } from './pagesService.js'
import { gbpCheckState } from './gbpCheckService.js'
import { gbpCareState } from './gbpCareService.js'
import { linksState } from './linksService.js'
import { baselineState } from './baselineService.js'
import { reportsState } from './reportService.js'
import { rankingsOverview } from './rankService.js'
import { metricsOverview } from './metricsService.js'
import { localState } from './localService.js'
import { getGuide } from './guideService.js'
import { siteData } from './siteDataService.js'

export class VibeSummaryInputError extends Error {}

const TASK = 'vibe_summary'
const KIND = 'vibe_summary'
const STEP = 0
const PROMPT_MAX = 90_000 // characters of data (~25K tokens): enough for a full client, bounded cost

async function client(siteId: string) {
  const c = await clientRow(siteId)
  if (!c) throw new VibeSummaryInputError('That client doesn’t exist.')
  return c
}

// ---- Compacting ---------------------------------------------------------------------------------------------------

/** Keys never sent: private (address, contact, logins, links to accounts), free-form notes, ids and bookkeeping. */
// Case-sensitive on purpose: "Id$" / "At$" must not catch keys like "grid", "paid" or "format".
const DROP_KEY = /(^id$|[a-z]Id$|_id$|^ids$|[a-z]Ids$|[Aa]ddress|[Ee]mail|[Pp]hone|[Pp]assword|[Tt]oken|[Ss]ecret|[Aa]piKey|^note$|^notes$|[a-z]At$|_at$|^raw|[Pp]ayload|^image|[Bb]ase64|[Hh]ash)/
const KEEP_KEY = /^addressShown$/

/** Removes ids, timestamps, private fields and empty values; cuts long lists and long text. */
function compact(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined || v === '') return undefined
  if (typeof v === 'string') return v.length > 240 ? `${v.slice(0, 240)}…` : v
  // Long decimals (Search Console position 8.3524…, CTR 0.01378…) rounded before sending, so Claude can quote them exactly.
  if (typeof v === 'number') return Number.isInteger(v) ? v : Number(v.toFixed(Math.abs(v) >= 1 ? 2 : 4))
  if (typeof v === 'boolean') return v
  if (depth > 6) return undefined
  if (Array.isArray(v)) {
    const out = v.slice(0, 30).map((x) => compact(x, depth + 1)).filter((x) => x !== undefined)
    if (!out.length) return undefined
    if (v.length > 30) out.push(`… ${v.length - 30} more`)
    return out
  }
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (DROP_KEY.test(k) && !KEEP_KEY.test(k)) continue
      const c = compact(x, depth + 1)
      if (c !== undefined) out[k] = c
    }
    return Object.keys(out).length ? out : undefined
  }
  return undefined
}

/** One loader: its compacted data, or a short reason it isn't there (never fails the whole summary). */
async function part(name: string, load: () => Promise<unknown>): Promise<string> {
  try {
    const data = compact(await load())
    return `## ${name}\n${data === undefined ? '(empty)' : JSON.stringify(data)}`
  } catch (err) {
    const why = err instanceof Error ? err.message.slice(0, 160) : 'not available'
    return `## ${name}\n(not available: ${why})`
  }
}

// ---- The data ------------------------------------------------------------------------------------------------------

type Kw = Awaited<ReturnType<typeof listKeywords>>[number]

/** Keywords as counts + the ones that matter (primaries, biggest volumes), not hundreds of rows. */
function keywordDigest(kws: Kw[], services: Map<string, string>) {
  const count = (f: (k: Kw) => string | null) => {
    const m: Record<string, number> = {}
    for (const k of kws) {
      const key = f(k) ?? 'none'
      m[key] = (m[key] ?? 0) + 1
    }
    return m
  }
  const row = (k: Kw) => ({ keyword: k.keyword, role: k.role, service: k.serviceId ? services.get(k.serviceId) : undefined, kpVolume: k.kpVolume, semrushVolume: k.semrushVolume, kd: k.kd, intent: k.intent, tracked: k.track || undefined })
  return {
    total: kws.length,
    byStatus: count((k) => k.status),
    byRole: count((k) => k.role),
    byService: count((k) => (k.serviceId ? (services.get(k.serviceId) ?? 'unknown') : null)),
    tracked: kws.filter((k) => k.track).length,
    kpVolumeMissing: kws.filter((k) => !k.kpVolume).length,
    primaryRoleNotPlaced: kws.filter((k) => k.role === 'primary' && !k.isPrimarySomewhere).map((k) => k.keyword),
    primaries: kws.filter((k) => k.isPrimarySomewhere).slice(0, 40).map(row),
    biggestBySemrush: [...kws].filter((k) => k.semrushVolume !== null).sort((a, b) => (b.semrushVolume ?? 0) - (a.semrushVolume ?? 0)).slice(0, 25).map(row),
  }
}

/** Everything SEO Hub holds for the client, compacted, as the text Claude reads (also used by the Vibe SEO chat). */
export async function dataPrompt(siteId: string): Promise<string> {
  const c = await client(siteId)
  const d = await clientDetail(c)
  const services = new Map(d.categories.flatMap((cat) => cat.services.map((s) => [s.id, `${cat.code} ${s.name}`] as [string, string])))
  const setup = {
    name: d.name,
    site: d.siteUrl,
    city: d.city,
    state: d.state,
    status: d.status,
    industry: d.industry,
    idealClient: d.idealClient,
    usp: d.usp,
    success12mo: d.success12mo,
    categories: d.categories,
    areas: d.areas,
    accounts: d.accounts.map((a) => ({ kind: a.kind, status: a.status, nextAction: a.nextAction })),
    outOfScopeWords: d.outOfScopeWords,
    counts: d.counts,
  }
  const parts = await Promise.all([
    part('Client setup', async () => setup),
    part("Sam's 10-day steps (step 0 = Day 1)", () => getGuide(siteId)),
    part('Keywords', async () => keywordDigest(await listKeywords(siteId), services)),
    part('3×3 matrix', () => getMatrix(siteId)),
    part('Clusters (page suggestions)', () => listClusters(siteId)),
    part('Pages: sitemap, hotspots, plan, briefs', () => pagesState(siteId)),
    part('GBP check (map pack, factors, business details)', () => gbpCheckState(siteId)),
    part('GBP care (products, reviews, posts)', () => gbpCareState(siteId)),
    part('Links', () => linksState(siteId)),
    part('Search Console + GA4, last 28 days', () => metricsOverview(siteId, '28d')),
    part('Rankings (Semrush Position Tracking CSV)', () => rankingsOverview(siteId)),
    part('GBP numbers + map grid', () => localState(siteId)),
    part('Baseline', () => baselineState(siteId)),
    part('Monthly reports', () => reportsState(siteId)),
    part('Site check (from the Vibe SEO plugin check-in)', () => siteData(siteId)),
  ])
  let text = parts.join('\n\n')
  if (text.length > PROMPT_MAX) text = `${text.slice(0, PROMPT_MAX)}\n(… cut here to keep the request small)`
  return `Today is ${new Date().toISOString().slice(0, 10)}.\n\n${text}`
}

// ---- Claude -------------------------------------------------------------------------------------------------------

const SYSTEM = `You are Vibe SEO, the strategy assistant inside SEO Hub, an agency's local SEO dashboard. The agency follows Sam's "10-Day Rank Yourself" process: Day 1 setup, Day 2–3 keywords (research, matrix, clusters), Day 4 GBP check, Day 5 pages (sitemap, hotspots, site plan), Day 6 page briefs, Day 7 GBP care, Days 8–9 links, then monthly reports against a baseline.

You get everything SEO Hub holds for ONE client, as JSON per section. Write a short, useful summary for the agency team (not for the client).

Rules:
- Use only the data given. Never invent facts, numbers, competitors, rankings or results. If a section is empty or "not available", say the data is missing; don't guess.
- Numbers: copy them exactly as they appear (keep ranges like "10–100" as text). Don't compute percentages or totals that aren't in the data.
- headline: 1–2 sentences on where this client stands right now.
- inData: one line per area (setup, keywords, matrix, clusters, pages, GBP, links, Google numbers, rankings, baseline, reports, site). status good = solid, partial = started with gaps, missing = nothing yet. text = what's there and what's missing, under 200 characters.
- strategy: one line per step of Sam's process, from the steps data: done, in_progress or not_started, plus what's stuck or next, under 200 characters.
- suggestions: 3–6 next moves, most important first. title = the action (short). why = the reason from the data, under 220 characters. page = where to do it, from this list only: ${VIBE_PAGE_KEYS.map((k) => `${k} (${VIBE_PAGES[k].label})`).join(', ')}.
- Plain words, short. No em or en dashes, no emoji, no hype.
- Never show raw field values or codes like to_check, not_started or in_progress: say "to check", "not started". Write dates like "Nov 14" (add the year only if it isn't this year).`

const Out = z.object({
  headline: z.string(),
  inData: z.array(z.object({ area: z.string(), status: z.enum(['good', 'partial', 'missing']), text: z.string() })),
  strategy: z.array(z.object({ step: z.string(), status: z.enum(['done', 'in_progress', 'not_started']), text: z.string() })),
  suggestions: z.array(z.object({ title: z.string(), why: z.string(), page: z.enum(VIBE_PAGE_KEYS) })),
})

export const clean = (s: string, max: number) => s.replace(/\s+/g, ' ').replace(/[—–]/g, ',').trim().slice(0, max)

/** Every number in Claude's text that doesn't appear in the data it was given (commas ignored). */
export function unknownNumbers(summary: VibeSummary, data: string): string[] {
  return unknownNumbersIn([summary.headline, ...summary.inData.map((x) => x.text), ...summary.strategy.map((x) => x.text), ...summary.suggestions.flatMap((x) => [x.title, x.why])].join(' '), data)
}

/** Every number in `answer` that doesn't appear in `data` (commas ignored). */
export function unknownNumbersIn(answer: string, data: string): string[] {
  const norm = (s: string) => s.replace(/(\d),(\d{3})/g, '$1$2')
  const haystack = norm(data)
  const text = norm(answer)
  const nums = new Set(text.match(/\d+(?:\.\d+)?/g) ?? [])
  // Single digits (steps, "3 pages") are too common to check meaningfully against JSON; check 2+ digits and decimals.
  return [...nums].filter((n) => (n.length > 1 || n.includes('.')) && !new RegExp(`(^|[^\\d.])${n.replace('.', '\\.')}($|[^\\d])`).test(haystack))
}

type Saved = { summary: VibeSummary; unknownNumbers: string[] }

async function latest(clientId: string): Promise<VibeSummaryState> {
  const row = (must(await db().from('seo_autofill').select('payload, created_at, ai_log_id').eq('client_id', clientId).eq('kind', KIND).eq('status', 'ready').order('created_at', { ascending: false }).limit(1), 'Loading the summary') as { payload: Saved; created_at: string; ai_log_id: string | null }[])[0]
  if (!row) return { summary: null, createdAt: null, unknownNumbers: [], costUsd: null }
  let cost: number | null = null
  if (row.ai_log_id) {
    const log = must(await db().from('seo_ai_log').select('cost_usd').eq('id', row.ai_log_id).maybeSingle(), 'Loading the summary') as { cost_usd: number | string } | null
    cost = log ? Number(log.cost_usd) : null
  }
  return { summary: row.payload.summary, createdAt: row.created_at, unknownNumbers: row.payload.unknownNumbers ?? [], costUsd: cost }
}

/** The last saved summary (or none yet). */
export async function vibeSummaryState(siteId: string): Promise<VibeSummaryState> {
  return latest((await client(siteId)).id)
}

/** Read-only: exactly what a run would send. For checks; never calls Claude. */
export async function vibeSummaryPrompt(siteId: string): Promise<{ system: string; user: string }> {
  return { system: SYSTEM, user: await dataPrompt(siteId) }
}

/** Cost before a run (free token count). */
export async function estimateVibeSummary(siteId: string): Promise<VibeSummaryEstimate> {
  const t = AI_TASKS[TASK]
  const inputTokens = (await countInputTokens(t.model, SYSTEM, await dataPrompt(siteId))) + 300 // + the output schema
  return { model: AI_MODELS[t.model].label, inputTokens, outputTokens: t.outBase, costUsd: costUsd(t.model, inputTokens, t.outBase) }
}

/** Claude writes the summary (logged), cleaned + numbers-checked. Nothing saved: runVibeSummary saves it. */
export async function draftVibeSummary(siteId: string): Promise<Saved & { logId: string | null }> {
  const c = await client(siteId)
  const user = await dataPrompt(siteId)
  const { data, logId } = await callStructured({ task: TASK, clientId: c.id, model: AI_TASKS[TASK].model, system: SYSTEM, user, schema: Out, maxTokens: 8000, effort: 'medium' })
  const summary: VibeSummary = {
    headline: clean(data.headline, 400),
    inData: data.inData.slice(0, 16).map((x) => ({ area: clean(x.area, 60), status: x.status, text: clean(x.text, 260) })).filter((x) => x.area && x.text),
    strategy: data.strategy.slice(0, 12).map((x) => ({ step: clean(x.step, 60), status: x.status, text: clean(x.text, 260) })).filter((x) => x.step),
    suggestions: data.suggestions.slice(0, 6).map((x) => ({ title: clean(x.title, 120), why: clean(x.why, 300), page: x.page })).filter((x) => x.title),
  }
  if (!summary.headline && !summary.inData.length) throw new VibeSummaryInputError('Claude returned an empty summary. Nothing was saved; try again.')
  return { summary, unknownNumbers: unknownNumbers(summary, user), logId }
}

/** Claude writes the summary; saved (the last one superseded) and returned. Never changes client data. */
export async function runVibeSummary(siteId: string): Promise<VibeSummaryState> {
  const c = await client(siteId)
  const { logId, ...saved } = await draftVibeSummary(siteId)
  must(await db().from('seo_autofill').update({ status: 'superseded' }).eq('client_id', c.id).eq('kind', KIND).eq('status', 'ready'), 'Saving the summary')
  must(await db().from('seo_autofill').insert({ client_id: c.id, step: STEP, kind: KIND, source: 'claude', status: 'ready', summary: 'Vibe SEO summary', payload: saved, item_count: 0, ai_log_id: logId }), 'Saving the summary')
  return latest(c.id)
}
