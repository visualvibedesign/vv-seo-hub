// Client › Pages (/clients/{site id}/page-traffic): Search Console visits per page, best and weakest. Reads only.
//   Numbers: the page lists the Google pull stores in seo_metric_top (every page Google showed, up to 1,000, for the
//   range and the period before it). Names: the WordPress title the site sent (seo_site_pages), else the page's name in
//   the plan (seo_pages), else made from the URL. Known live pages Google didn't show at all are listed as "unseen".
//   Per page, when known: the plan's keyword (seo_page_keywords), Semrush "wrong page" flags (rankService), and from the
//   Vibe SEO check-in its SEO score, 30-day views and form leads. Missing = null, never 0.
//   pageDetail: one page's clicks over the range + its top searches, asked from Google live (nothing stored).
import type { KeywordRole, MetricRange, PageDetail, PageInfo, PageNameFrom, PageTraffic, PageTrafficRow } from '../../src/types/seo.js'
import { db, must, pagedRows } from '../clients/supabase.js'
import { clientRow } from './clientService.js'
import { GoogleInputError } from './googleService.js'
import { gscQuery, linkFor, RANGE_DAYS } from './metricsService.js'
import { rankingsOverview } from './rankService.js'
import { leadsOf } from './siteDataService.js'
import { plainText, urlKey } from '../../src/lib/siteData.js'

const DAY = 86_400_000
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`)
const len = (a: string, b: string) => Math.round((dayMs(b) - dayMs(a)) / DAY) + 1
const addDays = (d: string, n: number) => new Date(dayMs(d) + n * DAY).toISOString().slice(0, 10)
const keyOf = (url: string) => urlKey(url) ?? url

export const pageRangeOf = (v: unknown): MetricRange => (v === '3m' || v === '12m' ? v : '28d')

/** "/services/web-design/" → "Web Design"; "/" → "Home". Only when neither the site nor the plan has a name. */
export function nameFromUrl(url: string): string {
  let parts: string[]
  try {
    parts = decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean)
  } catch {
    return url
  }
  const last = parts[parts.length - 1]
  if (!last) return 'Home'
  const words = last.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_]+/g, ' ').trim()
  return words ? words.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : url
}

type TopRow = { period_from: string; period_to: string; label: string; clicks: number; impressions: number; position: number | string | null }

export async function pageTraffic(siteId: string, range: MetricRange): Promise<PageTraffic> {
  const c = await clientRow(siteId)
  if (!c) throw new GoogleInputError('That client doesn’t exist.')
  const { link } = await linkFor(siteId)
  const n = RANGE_DAYS[range]
  const out: PageTraffic = { range, linked: !!link?.gsc_property, from: null, to: null, complete: false, pages: [], unseen: [], lastSyncAt: link?.last_sync_at ?? null, site: { connected: false, leadsDays: null }, ranks: false }
  if (!link?.gsc_property) return out

  const top: TopRow[] = []
  for await (const r of pagedRows<TopRow>(
    (a, b) => db().from('seo_metric_top').select('period_from, period_to, label, clicks, impressions, position').eq('client_id', c.id).eq('dimension', 'page').order('period_to').order('label').range(a, b),
    'Loading the pages',
  ))
    if (len(r.period_from, r.period_to) === n) top.push(r)
  const to = top.reduce((m, r) => (r.period_to > m ? r.period_to : m), '')
  if (!to) return out
  const from = addDays(to, -(n - 1))
  const now = top.filter((r) => r.period_to === to)
  const before = top.filter((r) => r.period_to === addDays(from, -1))
  // A page missing from the stored "before" list had no clicks then; no "before" list at all = no comparison.
  const prev = before.length ? new Map(before.map((r) => [keyOf(r.label), r.clicks])) : null

  const [known, ranks] = await Promise.all([knownPages(c.id, c.site_url), rankingsOverview(siteId).catch(() => null)])
  out.site = known.site
  out.ranks = !!ranks?.rows.length
  // Wrong page: Google ranks the landing URL for a keyword the plan gave to another page (Semrush, latest import).
  const wrong = new Map<string, PageInfo['wrongFor']>()
  for (const r of ranks?.rows ?? []) {
    if (!r.swappedWith || !r.landingUrl) continue
    const k = keyOf(r.landingUrl)
    wrong.set(k, [...(wrong.get(k) ?? []), { keyword: r.keyword, plannedPage: r.swappedWith.name }])
  }
  const infoOf = (url: string): PageInfo => {
    const k = keyOf(url)
    const p = known.pages.get(k)
    return {
      url,
      name: p?.name ?? nameFromUrl(url),
      nameFrom: p?.nameFrom ?? 'url',
      keyword: p?.keyword ?? null,
      moreKeywords: p?.moreKeywords ?? 0,
      wrongFor: wrong.get(k) ?? [],
      score: p?.score ?? null,
      views30: p?.views30 ?? null,
      views30Before: p?.views30Before ?? null,
      leads: known.leads ? (known.leads.get(k) ?? 0) : null,
    }
  }

  out.from = from
  out.to = to
  out.pages = now
    .map((r): PageTrafficRow => ({ ...infoOf(r.label), clicks: r.clicks, impressions: r.impressions, position: r.position === null ? null : Number(r.position), prevClicks: prev ? (prev.get(keyOf(r.label)) ?? 0) : null }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
  // Pulls before Dec 16 kept only the top 25 pages (and no "before" list): a page missing there may just be 26th.
  out.complete = !!prev
  if (!out.complete) return out
  const shown = new Set(now.map((r) => keyOf(r.label)))
  out.unseen = [...known.pages.entries()]
    .filter(([k, v]) => !shown.has(k) && v.live)
    .map(([, v]) => infoOf(v.url))
    .sort((a, b) => a.name.localeCompare(b.name))
  return out
}

type Known = {
  url: string
  name: string
  nameFrom: PageNameFrom
  live: boolean
  keyword: PageInfo['keyword']
  moreKeywords: number
  score: number | null
  views30: number | null
  views30Before: number | null
}

const ROLE_ORDER: Record<string, number> = { primary: 0, secondary: 1, faq: 2, near_me: 3 }

/**
 * Every page SEO Hub knows, by url key: the plan's pages (name, keywords) and the live site's pages (WordPress title,
 * SEO score, 30-day views). Plus form leads per page from the last check-in (null = the site doesn't send them).
 */
async function knownPages(clientId: string, siteUrl: string): Promise<{ pages: Map<string, Known>; leads: Map<string, number> | null; site: PageTraffic['site'] }> {
  const pages = new Map<string, Known>()
  const plan = must(await db().from('seo_pages').select('id, name, url, status').eq('client_id', clientId).not('url', 'is', null), 'Loading the plan') as { id: string; name: string; url: string; status: string }[]
  // The plan's keywords per page: the first one shown (primary first), the rest counted.
  const kws = new Map<string, { text: string; role: KeywordRole; sort: number }[]>()
  const ids = plan.map((p) => p.id)
  for (let i = 0; i < ids.length; i += 200) {
    const part = must(await db().from('seo_page_keywords').select('page_id, role, sort, seo_keywords(keyword)').in('page_id', ids.slice(i, i + 200)), 'Loading the page keywords') as unknown as { page_id: string; role: KeywordRole; sort: number; seo_keywords: { keyword: string } | null }[]
    for (const k of part) if (k.seo_keywords) kws.set(k.page_id, [...(kws.get(k.page_id) ?? []), { text: k.seo_keywords.keyword, role: k.role, sort: k.sort }])
  }
  // The plan first, so the site's own title wins when both have the page.
  for (const p of plan) {
    let full: string
    try {
      full = new URL(p.url.trim(), siteUrl).href
    } catch {
      continue
    }
    const k = urlKey(full)
    if (!k || !p.name.trim()) continue
    const list = (kws.get(p.id) ?? []).sort((a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.sort - b.sort)
    pages.set(k, { url: full, name: p.name.trim(), nameFrom: 'plan', live: p.status === 'live', keyword: list[0] ? { text: list[0].text, role: list[0].role } : null, moreKeywords: Math.max(0, list.length - 1), score: null, views30: null, views30Before: null })
  }

  const site = must(await db().from('seo_sites').select('id, last_checkin_at, weekly').eq('client_id', clientId).eq('kind', 'live').is('removed_at', null).maybeSingle(), 'Loading the site') as { id: string; last_checkin_at: string | null; weekly: unknown } | null
  if (!site?.last_checkin_at) return { pages, leads: null, site: { connected: false, leadsDays: null } }
  for await (const p of pagedRows<{ url: string; title: string | null; post_type: string; score: number | null; views30: number | null; views30_before: number | null }>(
    (a, b) => db().from('seo_site_pages').select('url, title, post_type, score, views30, views30_before').eq('site', site.id).is('gone_on', null).order('wp_id').range(a, b),
    'Loading the site pages',
  )) {
    const k = urlKey(p.url)
    if (!k || p.post_type === 'attachment') continue
    const title = p.title ? plainText(p.title).trim() : ''
    const had = pages.get(k)
    // The site sent it, so it's live (published) whatever the plan says.
    pages.set(k, {
      url: p.url,
      name: title || had?.name || nameFromUrl(p.url),
      nameFrom: title ? 'site' : (had?.nameFrom ?? 'url'),
      live: true,
      keyword: had?.keyword ?? null,
      moreKeywords: had?.moreKeywords ?? 0,
      score: p.score,
      views30: p.views30,
      views30Before: p.views30 === null ? null : p.views30_before,
    })
  }
  // Form leads by page (Fluent Forms, the site's own count): null when the site has no form plugin / sent none.
  const l = leadsOf(site.weekly as Parameters<typeof leadsOf>[0])
  let leads: Map<string, number> | null = null
  if (l && l.leads !== null) {
    leads = new Map()
    for (const p of l.pages) {
      if (!p.path || p.leads === null) continue
      let k: string | null
      try {
        k = urlKey(new URL(p.path, siteUrl).href)
      } catch {
        continue
      }
      if (k) leads.set(k, (leads.get(k) ?? 0) + p.leads)
    }
  }
  return { pages, leads, site: { connected: true, leadsDays: leads ? (l?.days ?? 30) : null } }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** One page, live from Search Console: clicks + impressions per day (per week for 12 months) and its top 10 searches. */
export async function pageDetail(siteId: string, url: unknown, from: unknown, to: unknown): Promise<PageDetail> {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url) || url.length > 500) throw new GoogleInputError('That page address isn’t valid.')
  if (typeof from !== 'string' || typeof to !== 'string' || !DATE.test(from) || !DATE.test(to) || from > to || len(from, to) > 366) throw new GoogleInputError('Pick a range again.')
  const { link } = await linkFor(siteId)
  if (!link?.gsc_property) throw new GoogleInputError('Link Search Console first.')
  const filter = { dimensionFilterGroups: [{ filters: [{ dimension: 'page', operator: 'equals', expression: url }] }] }
  const [days, queries] = await Promise.all([
    gscQuery(link.gsc_property, { startDate: from, endDate: to, dimensions: ['date'], rowLimit: 500, ...filter }),
    gscQuery(link.gsc_property, { startDate: from, endDate: to, dimensions: ['query'], rowLimit: 10, ...filter }),
  ])
  const byDay = new Map(days.map((r) => [r.keys?.[0] ?? '', r]))
  // A day Google doesn't return inside the pulled range had nothing for this page: 0, not a gap.
  const series: PageDetail['series'] = []
  const weekly = len(from, to) > 120
  for (let start = from; start <= to; start = addDays(start, weekly ? 7 : 1)) {
    const end = weekly ? (addDays(start, 6) < to ? addDays(start, 6) : to) : start
    let clicks = 0
    let impressions = 0
    let posSum = 0
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const r = byDay.get(d)
      if (!r) continue
      clicks += r.clicks
      impressions += r.impressions
      posSum += r.position * r.impressions
    }
    series.push({ day: start, clicks, impressions, ctr: impressions ? clicks / impressions : null, position: impressions ? posSum / impressions : null })
  }
  return {
    url,
    from,
    to,
    series,
    queries: queries.map((r) => ({ query: r.keys?.[0] ?? '', clicks: Math.round(r.clicks), impressions: Math.round(r.impressions), ctr: r.ctr, position: r.position })).filter((q) => q.query),
  }
}
