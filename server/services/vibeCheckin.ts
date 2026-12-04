// Vibe SEO check-in body → what SEO Hub keeps. An allow-list: anything not named here is dropped (staff names, ClickUp,
// admin links, QA details, form entries, Search Console…). Text that looks like a street address is left out.
// Missing or odd values become null, never 0 and never a guess. Nothing here reads or writes the database.
import { looksLikeAddress } from '../../src/lib/importRules.js'
import { HIDDEN, urlKey } from '../../src/lib/siteData.js'

export const MAX_PAGES = 400
const INT_MAX = 2_000_000_000

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Plain text: no control characters or broken emoji halves, single spaces, at most `max` characters. */
function plain(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/[\p{Cc}\p{Cf}\p{Surrogate}\p{Noncharacter_Code_Point}]+/gu, ' ').replace(/\s+/g, ' ').trim()
  return t ? [...t].slice(0, max).join('').trim() : null
}

function addressIn(t: string): boolean {
  // Punctuation and URL dashes don't hide one: "45 Oak Avenue, Town" and "/45-oak-avenue/" both count.
  return [t, ...t.split(/[,;|·•–—:()[\]/\\]+/), t.replace(/[^\p{L}\p{N}.']+/gu, ' ')].some((p) => looksLikeAddress(p))
}

const text = (v: unknown, max: number): string | null => {
  const t = plain(v, max)
  return t && !addressIn(t) ? t : null
}

const int = (v: unknown, max = INT_MAX): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null)
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)
/** A percent as the plugin sends it (1 decimal), 0 to `max`; anything else null. */
const pct = (v: unknown, max = 10_000): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v * 10) / 10 : null)
const version = (v: unknown): string | null => (typeof v === 'string' && /^[0-9A-Za-z.+-]{1,20}$/.test(v) ? v : null)

/** Unix seconds → ISO, only for a sensible date (2000 up to tomorrow). */
function when(v: unknown): string | null {
  const n = int(v, 4_000_000_000)
  return n !== null && n > 946_684_800 && n < Date.now() / 1000 + 86_400 ? new Date(n * 1000).toISOString() : null
}

/** [this week, last week]; null when the first number isn't there. */
function pair(v: unknown, max?: number): [number, number | null] | null {
  const a = list(v)
  const now = int(a[0], max)
  return now === null ? null : [now, int(a[1], max)]
}

const decode = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

const hostOf = (url: string) => {
  try {
    return new URL(url).host.toLowerCase().replace(/^www\./, '')
  } catch {
    return null
  }
}

export type CheckinPage = {
  wp_id: number
  url: string
  url_key: string
  post_type: string
  title: string | null
  seo_title: string | null
  meta: string | null
  keyphrase: string | null
  score: number | null
  plugin_score: number | null
  missing_alt: number | null
  orphan: boolean | null
  links_in: number | null
  indexed: boolean | null
  last_edited: string | null
  address_hidden: boolean
  /** Page views, last 30 days and the 30 before (Vibe SEO 1.4.0+, same days as `days30`). null = not sent (counter off), never 0. */
  views30: number | null
  views30_before: number | null
}

function page(v: unknown, host: string | null): CheckinPage | null {
  if (!isObj(v) || v.status !== 'publish') return null // published only
  const wp = int(v.id, Number.MAX_SAFE_INTEGER)
  const url = typeof v.url === 'string' && v.url.length <= 500 ? v.url.trim() : ''
  const key = urlKey(url)
  if (!wp || !key || hostOf(url) !== host) return null // only this site's own pages
  if (url.includes('@') || addressIn(decode(url).replace(/[-_+]+/g, ' '))) return null
  const raw = { title: plain(v.title, 300), seo_title: plain(v.seo_title, 300), meta: plain(v.meta, 600), keyphrase: plain(v.keyphrase, 200) }
  // Left out, and stored as empty text so a screen can say "hidden" (null = the site has none).
  const hide = (t: string | null) => (t && addressIn(t) ? HIDDEN : t)
  const views = 'views30' in v ? pair(v.views30) : null
  return {
    wp_id: wp,
    url,
    url_key: key,
    post_type: typeof v.type === 'string' && /^[a-z0-9_-]{1,40}$/.test(v.type) ? v.type : 'page',
    title: hide(raw.title),
    seo_title: hide(raw.seo_title),
    meta: hide(raw.meta),
    keyphrase: hide(raw.keyphrase),
    score: int(v.score, 100),
    plugin_score: int(v.plugin_score, 100),
    missing_alt: int(v.missing_alt),
    orphan: bool(v.orphan),
    links_in: int(v.links_in),
    indexed: bool(v.indexed),
    last_edited: when(v.modified),
    address_hidden: Object.values(raw).some((t) => t !== null && addressIn(t)),
    views30: views?.[0] ?? null,
    views30_before: views?.[1] ?? null,
  }
}

const SUMMARY = ['pages', 'missing_desc', 'missing_kw', 'missing_alt', 'long_title', 'no_image', 'dup_kw', 'orphans', 'stale', 'checklist_done', 'checklist_total'] as const

function summary(v: unknown) {
  if (!isObj(v)) return null
  return { score: int(v.score, 100), ...Object.fromEntries(SUMMARY.map((k) => [k, int(v[k])])) }
}

/** A site path ("/about/"), never a full address with a person's data in the query. */
const path = (v: unknown) => {
  const t = plain(v, 200)?.split(/[?#]/)[0] ?? null
  return t && t.startsWith('/') && !addressIn(decode(t).replace(/[-_+]+/g, ' ')) ? t : null
}

/** The site's own visit counter for one period: totals (this period, the one before), top pages, sources. */
function traffic(v: Obj) {
  return {
    from: when(v.from),
    to: when(v.to),
    visitors: pair(v.visitors),
    views: pair(v.views),
    top: list(v.top).slice(0, 5).map(list).map((t) => ({ title: text(t[0], 120), views: int(t[1]), path: path(t[2]) })).filter((t) => t.views !== null && (t.title || t.path)),
    sources: (isObj(v.sources) ? Object.entries(v.sources) : []).slice(0, 4).map(([k, n]) => ({ name: text(k, 60), visits: int(n) })).filter((s) => s.name && !s.name.includes('@') && s.visits !== null),
  }
}

/**
 * Vibe SEO 1.4.0+ `weekly.days30`: today + the 30 days before it (31 calendar days, same days as the Vibe Admin
 * "Last 30 days" box) vs the 31 days right before, no shared day. Same shape as the week's traffic.
 * Taken only with both dates, about 30 days apart (from = now − 30 days, to = now), so the old `weekly.month`
 * (last calendar month, for the WordPress monthly report, no dates) or a broken block never shows as 30 days.
 * null = not sent (Vibe SEO 1.3.x and older): the card shows the week only.
 */
function last30(v: unknown) {
  if (!isObj(v)) return null
  const t = traffic(v)
  if (!t.from || !t.to || !(t.visitors || t.views)) return null
  const days = (Date.parse(t.to) - Date.parse(t.from)) / 86_400_000
  return days >= 29 && days <= 31 ? { ...t, ai: ai(v.ai) } : null
}

/** The assistants Vibe Admin's counter names. Anything else is dropped. */
const AI_NAMES = ['ChatGPT', 'Perplexity', 'Claude', 'Gemini'] as const

/** `days30.ai`: { name: [this 30 days, the 30 before] }. {} = sent, no AI visits; null = not sent (older plugin). */
function ai(v: unknown) {
  if (!isObj(v)) return null
  return Object.fromEntries(AI_NAMES.flatMap((n) => (n in v && pair(v[n]) ? [[n, pair(v[n])]] : [])))
}

/** A full web address inside a sentence → its path only (query and #part dropped), so no query data is kept. */
const urlsToPaths = (v: unknown): unknown =>
  typeof v === 'string'
    ? v.replace(/https?:\/\/[^\s"'“”‘’<>()]+/gi, (u) => {
        try {
          return new URL(u).pathname
        } catch {
          return ''
        }
      })
    : v

/** `weekly.wins`: up to 6 × [title, text, admin link]. The admin link is never kept; a win with an @ is dropped. */
function wins(v: unknown) {
  return list(v)
    .slice(0, 6)
    .map(list)
    .filter((w) => !w.slice(0, 2).some((t) => typeof t === 'string' && t.includes('@')))
    .map((w) => ({ title: text(urlsToPaths(w[0]), 160), text: text(urlsToPaths(w[1]), 400) }))
    .filter((w) => w.title)
}

/** `weekly.links`: up to 3 × [from page title, anchor, to page title]. A row with any part left out is dropped. */
function links(v: unknown) {
  return list(v)
    .slice(0, 3)
    .map(list)
    .map((l) => ({ from: text(l[0], 160), anchor: text(l[1], 120), to: text(l[2], 160) }))
    .filter((l) => l.from && l.anchor && l.to)
}

const ymd = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)

/** A Google search as typed: plain text, no address, no @. */
const search = (v: unknown) => {
  const t = text(v, 120)
  return t && !t.includes('@') ? t : null
}

/**
 * `weekly.gsc`: the site's Search Console through Site Kit, last full week (ending 3 days ago) vs the week before.
 * Counts as sent; positions and CTR keep 1 decimal. Searches through text(); low-CTR pages as paths only.
 */
function gsc(v: unknown) {
  if (!isObj(v)) return null
  const r = list(v.range)
  const p = list(v.pos)
  const out = {
    from: ymd(r[0]),
    to: ymd(r[1]),
    clicks: pair(v.clicks),
    impr: pair(v.impr),
    pos: pct(p[0], 1000) === null ? null : [pct(p[0], 1000), pct(p[1], 1000)],
    queries: list(v.queries)
      .slice(0, 5)
      .map(list)
      .map((q) => ({ search: search(q[0]), clicks: int(q[1]), impr: int(q[2]), pos: pct(q[3], 1000) }))
      .filter((q) => q.search),
    striking: list(v.striking)
      .slice(0, 3)
      .map(list)
      .map((q) => ({ search: search(q[0]), pos: pct(q[1], 1000), impr: int(q[2]) }))
      .filter((q) => q.search),
    lowctr: list(v.lowctr)
      .slice(0, 2)
      .map(list)
      .map((q) => ({ path: path(q[0]), ctr: pct(q[1], 100), impr: int(q[2]) }))
      .filter((q) => q.path),
  }
  return out.clicks || out.impr ? out : null
}

/**
 * `weekly.clarity` (only when the site has a Clarity token): days with data, sessions, top 4 issues as
 * [issue, page, sessions]. The page may come as a full address: only its path is kept. Clarity's own error text is
 * never kept, only that there is one.
 */
function clarity(v: unknown) {
  if (!isObj(v)) return null
  return {
    days: int(v.days, 366),
    sessions: int(v.sessions),
    top: list(v.top)
      .slice(0, 4)
      .map(list)
      .map((t) => ({ issue: text(t[0], 60), path: path(urlsToPaths(t[1])), sessions: int(t[2]) }))
      .filter((t) => t.issue && t.path && t.sessions !== null),
    problem: typeof v.error === 'string' && v.error.trim() !== '',
  }
}

const TIP_LEVELS = ['bad', 'warn', 'info', 'good'] as const

/**
 * `weekly.cro` (Vibe SEO 1.2.0+): which pages bring leads, last 30 days. Leads = Fluent Forms entries only (null =
 * Fluent Forms isn't active, never 0). Clarity's own error text is never kept: only that there is one.
 */
function cro(v: unknown) {
  if (!isObj(v)) return null
  return {
    days: int(v.days, 366),
    clarity: bool(v.clarity),
    clarity_problem: typeof v.cl_error === 'string' && v.cl_error.trim() !== '',
    cl_days: int(v.cl_days, 366),
    sessions: int(v.sessions),
    leads: int(v.leads),
    unknown: int(v.unknown),
    conv: pct(v.conv),
    scroll: pct(v.scroll, 100),
    pages: list(v.pages)
      .slice(0, 12)
      .filter(isObj)
      .map((p) => ({
        path: path(p.path),
        title: text(p.title, 120),
        sess: int(p.sess),
        views: int(p.views),
        traf: int(p.traf),
        scroll: pct(p.scroll, 100),
        time: int(p.time, 86_400),
        rage: pct(p.rage, 100),
        dead: pct(p.dead, 100),
        quick: pct(p.quick, 100),
        errors: pct(p.errors, 100),
        leads: int(p.leads),
        conv: pct(p.conv),
      }))
      .filter((p) => p.path || p.title),
    tips: list(v.tips)
      .slice(0, 6)
      .map(list)
      .map((t) => ({
        level: TIP_LEVELS.find((l) => l === t[0]) ?? 'info',
        title: text(t[1], 160),
        text: text(t[2], 400),
        path: path(t[3]),
        weight: int(t[4], 1000),
      }))
      .filter((t) => t.title),
  }
}

function weekly(v: unknown) {
  if (!isObj(v)) return null
  const care = isObj(v.care_now) ? { done: int(v.care_now.done), total: int(v.care_now.total) } : null
  return {
    ...traffic(v),
    forms: pair(v.forms), // a count only
    score: pair(v.score, 100),
    redirects: int(v.redirects),
    care,
    month: last30(v.days30), // stored as `month` (no migration); never `v.month` = last calendar month
    cro: cro(v.cro),
    wins: Array.isArray(v.wins) ? wins(v.wins) : null,
    links: Array.isArray(v.links) ? links(v.links) : null,
    links_total: int(v.links_total),
    gsc: gsc(v.gsc),
    clarity: clarity(v.clarity),
    changed: list(v.changed).slice(0, 12).map(list).map((c) => ({ title: text(c[0], 120), kind: c[1] === 'new' ? 'new' : 'updated', path: path(c[2]), on: typeof c[3] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c[3]) ? c[3] : null })).filter((c) => c.title || c.path),
  }
}

function qa(v: unknown) {
  if (!isObj(v)) return null
  return { scanned_at: when(v.time), pages: int(v.pages), open: int(v.bad), to_check: int(v.warn), checked_off: int(v.done) }
}

export type CleanCheckin = { site: Obj; pages: CheckinPage[] | null; cut: boolean }

/** `site` = the body's "site" object; `homeUrl` = the site the key belongs to. */
export function cleanCheckin(site: Obj, homeUrl: string): CleanCheckin {
  const host = hostOf(homeUrl)
  const sent = Array.isArray(site.pages) ? site.pages : null
  const byId = new Map<number, CheckinPage>()
  for (const p of (sent ?? []).slice(0, MAX_PAGES)) {
    const c = page(p, host)
    if (c && !byId.has(c.wp_id)) byId.set(c.wp_id, c)
  }
  const pages = [...byId.values()]
  // A list where nothing could be read isn't "the site has no pages": leave the stored pages alone.
  const usable = sent !== null && (pages.length > 0 || sent.length === 0)
  const total = int(site.pages_total)
  return {
    site: {
      vvda: version(site.vvda),
      vseo: version(site.vseo),
      seo_plugin: text(site.seo_plugin, 60),
      summary: summary(site.seo),
      weekly: weekly(site.weekly),
      qa: qa(site.qa),
      dups: Array.isArray(site.dups) ? site.dups.slice(0, 100).filter(isObj).map((d) => ({ keyphrase: text(d.keyphrase, 200), ids: list(d.ids).map((x) => int(x, Number.MAX_SAFE_INTEGER)).filter((x) => x !== null && x > 0).slice(0, 50) })).filter((d) => d.keyphrase && d.ids.length > 1) : null,
    },
    pages: usable ? pages : null,
    cut: sent !== null && (sent.length > MAX_PAGES || site.pages_cut === true || (total !== null && total > sent.length)),
  }
}
