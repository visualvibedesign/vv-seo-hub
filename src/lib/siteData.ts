// What a site sent (Vibe SEO check-ins) next to the plan (seo_pages). Read-only: nothing here changes the plan.
// A live text is null when there's none, and '' when it was left out because it looked like an address ("hidden").
// Anything we don't know stays unknown ("—"): it's never counted as missing, as 0 or as a difference.
import type { LivePage, SiteData, SitePage } from '../types/seo.js'

/** The stored value of a text that looked like an address. */
export const HIDDEN = ''
export const TITLE_LEN = [50, 60] as const
export const META_LEN = [150, 160] as const

const decode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** host + path, no www, no trailing slash, lower case: how a live page is matched to a planned one. */
export function urlKey(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    return `${u.host.replace(/^www\./i, '')}${decode(u.pathname).replace(/\/+$/, '')}${u.search}`.toLowerCase().slice(0, 500)
  } catch {
    return null
  }
}

/**
 * A planned URL ("/about/" or a full one) on the site being looked at. The plan is written for the live site: on the
 * staging site it's the same path there (the host, and a folder the live site may be in, are swapped).
 */
function planUrl(url: string | null, siteUrl: string, liveUrl: string): string | null {
  if (!url?.trim()) return null
  try {
    const u = new URL(url.trim(), liveUrl)
    if (siteUrl === liveUrl) return u.href
    const live = new URL(liveUrl)
    const base = live.pathname.replace(/\/+$/, '')
    const bare = (h: string) => h.toLowerCase().replace(/^www\./, '')
    if (bare(u.host) !== bare(live.host) || (base && u.pathname !== base && !u.pathname.startsWith(`${base}/`))) return null
    return new URL(siteUrl.replace(/\/+$/, '') + (u.pathname.slice(base.length) || '/') + u.search).href
  } catch {
    return null
  }
}

const planKey = (url: string | null, siteUrl: string, liveUrl: string) => {
  const u = planUrl(url, siteUrl, liveUrl)
  return u ? urlKey(u) : null
}

/** "/about/" from a full URL. */
export function pathOfUrl(url: string): string {
  try {
    const u = new URL(url)
    return decode(u.pathname) + u.search || '/'
  } catch {
    return url
  }
}

/** "Full Brow Bundle" → "full-brow-bundle", the way WordPress makes a slug from a title. */
const slugOf = (s: string) =>
  plainText(s)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/** Last part of a live page's path: "/services/full-brow-bundle/" → "full-brow-bundle" ("" for the home page). */
const lastSegment = (url: string) => {
  try {
    const parts = decodeURIComponent(new URL(url).pathname).split('/').filter(Boolean)
    return (parts[parts.length - 1] ?? '').toLowerCase()
  } catch {
    return ''
  }
}

/**
 * Each planned page with its live page, and what's left over. By URL first (its current URL, then the URL it's moving
 * to). A planned page with no URL at all is then matched by name (Angel, Dec 16: planned pages without a URL showed
 * twice): its name as a slug = the live page's last path part, else its name = the live page's title. Only when exactly
 * one live page fits, and never one already matched.
 */
export function matchPages(plan: SitePage[], live: LivePage[], siteUrl: string, liveUrl = siteUrl): { byPlan: Map<string, LivePage>; byLive: Map<number, SitePage>; unplanned: LivePage[] } {
  const byKey = new Map(live.map((l) => [l.urlKey, l]))
  const byPlan = new Map<string, LivePage>()
  const byLive = new Map<number, SitePage>()
  const link = (p: SitePage, hit: LivePage) => {
    byPlan.set(p.id, hit)
    if (!byLive.has(hit.id)) byLive.set(hit.id, p)
  }
  for (const p of plan) {
    const hit = [p.url, p.urlTarget].map((u) => planKey(u, siteUrl, liveUrl)).map((k) => (k ? byKey.get(k) : undefined)).find(Boolean)
    if (hit) link(p, hit)
  }
  const free = () => live.filter((l) => !byLive.has(l.id))
  const only = (list: LivePage[]) => (list.length === 1 ? list[0] : undefined)
  for (const p of plan) {
    if (byPlan.has(p.id) || p.url?.trim() || p.urlTarget?.trim() || !p.name?.trim()) continue
    const slug = slugOf(p.name)
    const name = norm(p.name).toLowerCase()
    const left = free()
    const hit = (slug ? only(left.filter((l) => lastSegment(l.url) === slug)) : undefined) ?? only(left.filter((l) => l.title != null && norm(l.title).toLowerCase() === name))
    if (hit) link(p, hit)
  }
  return { byPlan, byLive, unplanned: free() }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' }
const code = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')

/** WordPress titles can hold HTML codes ("&amp;", "&#8211;"): shown as the character they stand for. */
export function plainText(s: string): string {
  return s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (m, d, x, n) => (d ? code(Number(d)) : x ? code(parseInt(x, 16)) : (ENTITIES[String(n).toLowerCase()] ?? m)))
}

/** For comparing: the same words count as the same even if WordPress curled the quotes or lengthened a dash. */
const norm = (s: string) =>
  plainText(s)
    .normalize('NFC')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim()

/** "%%title%% %%sep%%" (Yoast) or "%title%" (Rank Math): a template, not the text Google gets. */
export const isTemplate = (s: string) => /%%?[a-z][a-z0-9_]{1,30}%%?/i.test(s)

const len = (s: string) => [...plainText(s)].length
export const textLength = len

export type FieldState = 'same' | 'differs' | 'unknown' | 'hidden' | 'noplan'
export type FieldCompare = { key: 'title' | 'meta' | 'keyphrase' | 'url'; label: string; live: string | null; plan: string | null; state: FieldState; /** There's a place for it and it's empty (not just "not sent") */ missing: boolean }

export const primaryOf = (p: SitePage) => p.keywords.find((k) => k.role === 'primary')?.keyword ?? null

/**
 * Live next to planned, field by field. With no SEO plugin on the site, an empty meta / keyphrase is unknown.
 * A page with no SEO title of its own uses the plugin's default, so an empty one is unknown too.
 */
export function comparePage(p: SitePage | null, l: LivePage, siteUrl: string, seoPlugin: string | null, liveUrl = siteUrl): FieldCompare[] {
  const field = (key: 'title' | 'meta' | 'keyphrase', label: string, live: string | null, plan: string | null, canMiss: boolean, fold = false): FieldCompare => {
    const missing = canMiss && live === null && Boolean(seoPlugin)
    const same = (a: string, b: string) => (fold ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b))
    let state: FieldState
    if (live === HIDDEN) state = 'hidden'
    else if (!plan?.trim()) state = 'noplan'
    else if (live !== null) state = isTemplate(live) ? 'unknown' : same(live, plan) ? 'same' : 'differs'
    else state = missing ? 'differs' : 'unknown'
    return { key, label, live, plan: plan?.trim() || null, state, missing }
  }
  const wanted = planUrl(p?.urlTarget || p?.url || null, siteUrl, liveUrl)
  const planned = wanted ? urlKey(wanted) : null
  return [
    field('title', 'SEO title', l.seoTitle, p?.seoTitle ?? null, false),
    field('meta', 'Meta description', l.meta, p?.metaDescription ?? null, true),
    field('keyphrase', 'Keyphrase', l.keyphrase, p ? primaryOf(p) : null, true, true),
    { key: 'url', label: 'URL', live: pathOfUrl(l.url), plan: planned && wanted ? pathOfUrl(wanted) : null, state: !planned ? 'noplan' : planned === l.urlKey ? 'same' : 'differs', missing: false },
  ]
}

export type PlanState = 'matches' | 'partly' | 'differs' | 'nothing' | 'unplanned' | 'notfound' | 'planned'

/** One word for a page: does the live page match its plan? 'partly' = what could be compared matches, but a planned field is
 * hidden or not sent. 'nothing' = nothing to compare yet. */
export function planState(fields: FieldCompare[], p: SitePage | null): PlanState {
  if (!p) return 'unplanned'
  if (fields.some((f) => f.state === 'differs')) return 'differs'
  if (!fields.some((f) => f.state === 'same' && f.key !== 'url')) return 'nothing'
  return fields.some((f) => f.plan && (f.state === 'hidden' || f.state === 'unknown')) ? 'partly' : 'matches'
}

export type Issue = { level: 'problem' | 'warning'; kind: 'meta' | 'keyphrase' | 'alt' | 'dup' | 'noindex' | 'orphan' | 'length' | 'differs'; text: string }

const range = (n: number, [lo, hi]: readonly [number, number]) => n >= lo && n <= hi

/** What to fix on one live page, most important first. */
export function pageIssues(l: LivePage, p: SitePage | null, fields: FieldCompare[], dups: NonNullable<SiteData['dups']>): Issue[] {
  const out: Issue[] = []
  const get = (k: FieldCompare['key']) => fields.find((f) => f.key === k)!
  if (get('meta').missing) out.push({ level: 'problem', kind: 'meta', text: p?.metaDescription ? 'Meta description is missing: add the planned one.' : 'Meta description is missing.' })
  for (const d of dups.filter((x) => x.ids.includes(l.id))) out.push({ level: 'problem', kind: 'dup', text: `Same keyphrase as ${d.ids.length - 1} other page${d.ids.length === 2 ? '' : 's'}: “${d.keyphrase}”.` })
  if (l.indexed === false) out.push({ level: p ? 'problem' : 'warning', kind: 'noindex', text: 'Set to noindex on the page: Google is told not to show it.' })
  if (get('keyphrase').missing) out.push({ level: 'warning', kind: 'keyphrase', text: 'No keyphrase set.' })
  if (l.missingAlt !== null && l.missingAlt > 0) out.push({ level: 'warning', kind: 'alt', text: `${l.missingAlt} image${l.missingAlt === 1 ? '' : 's'} without alt text (last QA scan).` })
  if (l.orphan === true) out.push({ level: 'warning', kind: 'orphan', text: 'Orphan page: no other page or menu links to it.' })
  if (l.seoTitle && !isTemplate(l.seoTitle) && !range(len(l.seoTitle), TITLE_LEN)) out.push({ level: 'warning', kind: 'length', text: `SEO title is ${len(l.seoTitle)} characters: aim for 50–60.` })
  if (l.meta && !isTemplate(l.meta) && !range(len(l.meta), META_LEN)) out.push({ level: 'warning', kind: 'length', text: `Meta is ${len(l.meta)} characters: aim for 150–160 with a call to action.` })
  for (const f of fields.filter((x) => x.state === 'differs' && !(x.key === 'meta' && x.missing) && !(x.key === 'keyphrase' && x.missing))) out.push({ level: 'warning', kind: 'differs', text: f.key === 'url' ? `URL isn’t the planned one yet (${f.plan}).` : `${f.label} isn’t the planned one.` })
  return out
}

/** Problems + warnings over every live page, checked against the plan: the Site check tiles and the baseline's count. */
export function issueCounts(d: Pick<SiteData, 'pages' | 'seoPlugin' | 'dups'>, plan: SitePage[], siteUrl: string, liveUrl = siteUrl): { problem: number; warning: number } {
  const { byLive } = matchPages(plan, d.pages, siteUrl, liveUrl)
  const n = { problem: 0, warning: 0 }
  for (const l of d.pages) {
    const p = byLive.get(l.id) ?? null
    for (const i of pageIssues(l, p, comparePage(p, l, siteUrl, d.seoPlugin, liveUrl), d.dups ?? [])) n[i.level]++
  }
  return n
}

/** SEO score bands = the Vibe SEO plugin's own (Angel, Dec 16: "based on the SEO score in the Vibe SEO"; plugin
 *  score_class(): 75+ is-good, 50–74 is-ok, under 50 is-bad/is-low). Same words and colors everywhere in the app. */
export type ScoreBand = { label: 'Good' | 'OK' | 'Low'; tone: string }
export const scoreBand = (n: number): ScoreBand =>
  n >= 75 ? { label: 'Good', tone: 'bg-vv-st-done text-vv-st-done-ink' } : n >= 50 ? { label: 'OK', tone: 'bg-vv-orange-100 text-vv-orange-ink' } : { label: 'Low', tone: 'bg-vv-red-100 text-vv-red' }
export const scoreTone = (n: number): string => scoreBand(n).tone
export const SCORE_BANDS_TEXT = 'Same as the Vibe SEO plugin: 75 and up Good (green), 50–74 OK (orange), under 50 Low (red).'

// ---- Page views per page (Vibe SEO 1.4.0+ `pages[].views30`, migration 0028) ---------------------------------------
// The site's own counter, last 30 days vs the 30 before. null = not sent (counter off): never "no visits".

/** Losing visits: at least 20 views in the 30 days before, and down 30% or more. */
export const LOSING_MIN = 20
export function losingVisits(l: LivePage): boolean {
  return l.views30 !== null && l.views30Before !== null && l.views30Before >= LOSING_MIN && l.views30 <= l.views30Before * 0.7
}

/** The counter has views in the 30 days before (`days30.views[1] > 0`). If not, it's too new to say a page gets none. */
export function counterOldEnough(d: Pick<SiteData, 'visitsMonth'>): boolean {
  return (d.visitsMonth?.views?.before ?? 0) > 0
}

/** No visits in 30 days: a published page not set to noindex with 0 views, only once the counter is old enough. */
export function noVisits(l: LivePage, counterOk: boolean): boolean {
  return counterOk && l.views30 === 0 && l.indexed !== false
}
