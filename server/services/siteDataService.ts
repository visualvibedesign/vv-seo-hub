// What the sites sent (Vibe SEO check-ins, migration 0025), for the Overview, Sitemap and Site check. Reads only.
// A client whose URL changed after its key was made shows nothing: those numbers belong to the old address.
import { connectionState, stoppedCheckingIn } from '../../src/lib/siteConnection.js'
import type { LivePage, SiteData, SiteKind, SiteOverviewRow, SiteClarity, SiteKitGsc, SiteLeads, SiteVisits, SiteWeek } from '../../src/types/seo.js'
import { db, must, pagedRows } from '../clients/supabase.js'
import { clientRow } from './clientService.js'
import { connectionFacts, VibeInputError, type ConnectionRow } from './vibeService.js'

const COLS = 'id, kind, client_id, site_id, site_url, key_cipher, key_last4, key_version, key_made_at, last_checkin_at, refused_at, refused_reason, vvda_version, vseo_version, seo_plugin, summary, weekly'

type Summary = Record<string, number | null> | null
type Weekly = Record<string, unknown> | null
type DataRow = ConnectionRow & { summary: Summary; weekly: Weekly }

const GONE_SHOWN = 50

const num = (v: unknown): number | null => (typeof v === 'number' ? v : null)
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [])

/** [this week, last week] as stored by the check-in → { now, before }. */
function pairOf(v: unknown): { now: number; before: number | null } | null {
  return Array.isArray(v) && num(v[0]) !== null ? { now: v[0] as number, before: num(v[1]) } : null
}

/** A stored traffic block (`weekly`, or its `month`; already cleaned on check-in) → one period of the Website visits card. null = no traffic in it. */
function visitsOf(w: unknown): SiteVisits | null {
  if (!w || typeof w !== 'object' || Array.isArray(w)) return null
  return period(w as Record<string, unknown>)
}

/** The stored 30-day block (from Vibe SEO's `weekly.days30`). One without both dates is an older stored block (last
 *  calendar month) and is left out, so the card shows the week only until the next check-in replaces it. */
function last30Of(w: unknown): SiteVisits | null {
  const v = visitsOf(w)
  return v?.from && v.to ? v : null
}

function period(w: Record<string, unknown>): SiteVisits | null {
  if (!w) return null
  const visitors = pairOf(w.visitors)
  const views = pairOf(w.views)
  if (!visitors && !views) return null
  return {
    from: str(w.from),
    to: str(w.to),
    visitors,
    views,
    top: rows(w.top).flatMap((t) => (num(t.views) === null ? [] : [{ title: str(t.title), views: t.views as number, path: str(t.path) }])),
    sources: rows(w.sources).flatMap((s) => (str(s.name) && num(s.visits) !== null ? [{ name: s.name as string, visits: s.visits as number }] : [])),
    // 30 days only (Vibe SEO 1.4.0+): { name: [now, before] }, already cleaned on check-in. {} = none; missing = not sent.
    ai:
      w.ai && typeof w.ai === 'object' && !Array.isArray(w.ai)
        ? Object.entries(w.ai as Record<string, unknown>).flatMap(([name, p]) => {
            const v = pairOf(p)
            return v ? [{ name, ...v }] : []
          })
        : null,
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** The stored `weekly` block → the "This week" card. null = the last check-in didn't send `weekly` ("Include in the
 *  weekly SEO report" is off: each check-in replaces it). A part it didn't send stays null. */
function weekOf(w: Weekly): SiteWeek | null {
  if (!isObj(w)) return null
  const care = isObj(w.care) && num(w.care.done) !== null && num(w.care.total) !== null ? { done: w.care.done as number, total: w.care.total as number } : null
  return {
    score: pairOf(w.score),
    forms: pairOf(w.forms),
    redirects: num(w.redirects),
    care,
    changed: Array.isArray(w.changed)
      ? rows(w.changed).flatMap((c) => (str(c.title) || str(c.path) ? [{ title: str(c.title), kind: c.kind === 'new' ? ('new' as const) : ('updated' as const), path: str(c.path), on: str(c.on) }] : []))
      : null,
    wins: Array.isArray(w.wins) ? rows(w.wins).flatMap((x) => (str(x.title) ? [{ title: x.title as string, text: str(x.text) }] : [])) : null,
    links: Array.isArray(w.links) ? rows(w.links).flatMap((x) => (str(x.from) && str(x.anchor) && str(x.to) ? [{ from: x.from as string, anchor: x.anchor as string, to: x.to as string }] : [])) : null,
    linksTotal: num(w.links_total),
  }
}

/** A stored pair that may have decimals (positions): [now, before] → { now, before }. */
function decPair(v: unknown): { now: number; before: number | null } | null {
  return Array.isArray(v) && num(v[0]) !== null ? { now: v[0] as number, before: num(v[1]) } : null
}

/** The stored `weekly.gsc` (the site's Search Console through Site Kit, cleaned on check-in). null = not sent. */
function siteKitGscOf(w: Weekly): SiteKitGsc | null {
  const g = isObj(w) && isObj(w.gsc) ? w.gsc : null
  if (!g) return null
  return {
    from: str(g.from),
    to: str(g.to),
    clicks: pairOf(g.clicks),
    impressions: pairOf(g.impr),
    position: decPair(g.pos),
    queries: rows(g.queries).flatMap((q) => (str(q.search) ? [{ search: q.search as string, clicks: num(q.clicks), impressions: num(q.impr), position: num(q.pos) }] : [])),
    striking: rows(g.striking).flatMap((q) => (str(q.search) ? [{ search: q.search as string, position: num(q.pos), impressions: num(q.impr) }] : [])),
    lowCtr: rows(g.lowctr).flatMap((q) => (str(q.path) ? [{ path: q.path as string, ctr: num(q.ctr), impressions: num(q.impr) }] : [])),
  }
}

/** The stored `weekly.clarity` (cleaned on check-in). null = the site has no Clarity, or didn't send it. */
function clarityOf(w: Weekly): SiteClarity | null {
  const c = isObj(w) && isObj(w.clarity) ? w.clarity : null
  if (!c) return null
  return {
    days: num(c.days),
    sessions: num(c.sessions),
    top: rows(c.top).flatMap((t) => (str(t.issue) && str(t.path) && num(t.sessions) !== null ? [{ issue: t.issue as string, path: t.path as string, sessions: t.sessions as number }] : [])),
    problem: c.problem === true,
  }
}

const TIP_LEVELS = ['bad', 'warn', 'info', 'good'] as const

/** The stored `weekly.cro` (cleaned on check-in) → the Leads by page card. null = not in the last check-in. */
export function leadsOf(w: Weekly): SiteLeads | null {
  const c = isObj(w) && isObj(w.cro) ? w.cro : null
  if (!c) return null
  return {
    days: num(c.days),
    clarity: c.clarity === true,
    clarityProblem: c.clarity_problem === true,
    sessions: num(c.sessions),
    leads: num(c.leads),
    unknown: num(c.unknown),
    conv: num(c.conv),
    scroll: num(c.scroll),
    pages: rows(c.pages).map((p) => ({
      path: str(p.path),
      title: str(p.title),
      traffic: num(p.traf),
      sessions: num(p.sess),
      views: num(p.views),
      leads: num(p.leads),
      conv: num(p.conv),
      scroll: num(p.scroll),
      time: num(p.time),
      rage: num(p.rage),
      dead: num(p.dead),
      quick: num(p.quick),
      errors: num(p.errors),
    })),
    tips: rows(c.tips).flatMap((t) => (str(t.title) ? [{ level: TIP_LEVELS.find((l) => l === t.level) ?? 'info', title: t.title as string, text: str(t.text), path: str(t.path) }] : [])),
  }
}

/** The plugin says score 0 for a site with no pages to score: that's "no score", not 0. */
const scoreOf = (s: Summary) => (s && s.pages !== 0 ? num(s.score) : null)

/** One row per connected (or once connected) client for the hub Overview: live sites only, staging never counts. */
export async function siteOverview(): Promise<SiteOverviewRow[]> {
  const [rowsR, clientsR] = await Promise.all([db().from('seo_sites').select(COLS).eq('kind', 'live'), db().from('seo_clients').select('id, site_id')])
  const rows = (must(rowsR, 'Loading the sites') ?? []) as unknown as DataRow[]
  const sites = new Map((must(clientsR, 'Loading clients') as { id: string; site_id: string }[]).map((c) => [c.id, c.site_id]))
  return rows.flatMap((s) => {
    const siteId = sites.get(s.client_id)
    if (!siteId) return []
    const facts = connectionFacts(s, siteId)
    const now = Date.now()
    const state = connectionState(facts, now)
    const sum = facts.moved ? null : s.summary
    const v = facts.moved ? null : visitsOf(s.weekly)?.visitors
    const v30 = facts.moved ? null : last30Of(s.weekly?.month)?.visitors
    return [
      {
        siteId,
        state,
        lastCheckinAt: facts.lastCheckinAt,
        stopped: stoppedCheckingIn(facts, state, now),
        score: scoreOf(sum),
        pages: num(sum?.pages),
        noMeta: num(sum?.missing_desc),
        noKeyphrase: num(sum?.missing_kw),
        noAlt: num(sum?.missing_alt),
        visitors: v ?? null,
        visitors30: v30 ?? null,
        vibeSeo: s.vseo_version,
        vibeAdmin: s.vvda_version,
      },
    ]
  })
}

type PageRow = { wp_id: number; url: string; url_key: string; post_type: string; title: string | null; seo_title: string | null; meta: string | null; keyphrase: string | null; score: number | null; plugin_score: number | null; missing_alt: number | null; orphan: boolean | null; links_in: number | null; indexed: boolean | null; last_edited: string | null; views30: number | null; views30_before: number | null }

/** Everything the live (or staging) site last sent about its pages, plus its QA summary and duplicate keyphrases. */
export async function siteData(siteId: string, kind: SiteKind = 'live'): Promise<SiteData> {
  const c = await clientRow(siteId)
  if (!c) throw new VibeInputError('That client doesn’t exist.')
  const rowR = await db().from('seo_sites').select(`${COLS}, qa, dups`).eq('client_id', c.id).eq('kind', kind).is('removed_at', null).maybeSingle()
  const s = must(rowR, 'Loading the site') as unknown as (DataRow & { qa: SiteData['qa']; dups: SiteData['dups'] }) | null
  if (kind === 'staging' && !s) throw new VibeInputError('This client has no staging site.')
  const facts = connectionFacts(s, kind === 'live' ? c.site_id : s!.site_id)
  const empty: SiteData = { kind, state: connectionState(facts, Date.now()), lastCheckinAt: facts.lastCheckinAt, listAt: null, cut: false, seoPlugin: null, summary: null, qa: null, dups: null, pages: [], gone: [], goneCount: 0, visits: null, visitsMonth: null, week: null, leads: null, siteKitGsc: null, clarity: null }
  if (!s || facts.moved) return empty
  const [listR, goneR] = await Promise.all([
    db().from('seo_site_checkins').select('received_at, pages_cut').eq('site', s.id).not('pages_seen', 'is', null).order('received_at', { ascending: false }).order('sent_at', { ascending: false }).limit(1),
    db().from('seo_site_pages').select('url, title, gone_on', { count: 'exact' }).eq('site', s.id).not('gone_on', 'is', null).order('gone_on', { ascending: false }).limit(GONE_SHOWN),
  ])
  const list = (must(listR, 'Loading the check-ins') as { received_at: string; pages_cut: boolean }[])[0] ?? null
  const gone = (must(goneR, 'Loading the pages') ?? []) as { url: string; title: string | null; gone_on: string }[]
  const pages: LivePage[] = []
  if (list)
    for await (const p of pagedRows<PageRow>((from, to) => db().from('seo_site_pages').select('wp_id, url, url_key, post_type, title, seo_title, meta, keyphrase, score, plugin_score, missing_alt, orphan, links_in, indexed, last_edited, views30, views30_before').eq('site', s.id).is('gone_on', null).order('wp_id').range(from, to), 'Loading the pages'))
      pages.push({ id: p.wp_id, url: p.url, urlKey: p.url_key, type: p.post_type, title: p.title, seoTitle: p.seo_title, meta: p.meta, keyphrase: p.keyphrase, score: p.score, pluginScore: p.plugin_score, missingAlt: p.missing_alt, orphan: p.orphan, linksIn: p.links_in, indexed: p.indexed, lastEdited: p.last_edited, views30: p.views30, views30Before: p.views30 === null ? null : p.views30_before })
  const sum = s.summary
  return {
    ...empty,
    listAt: list?.received_at ?? null,
    cut: list?.pages_cut ?? false,
    seoPlugin: s.seo_plugin,
    summary: sum && {
      score: scoreOf(sum),
      pages: num(sum.pages),
      noMeta: num(sum.missing_desc),
      noKeyphrase: num(sum.missing_kw),
      noAlt: num(sum.missing_alt),
      orphans: num(sum.orphans),
      longTitle: num(sum.long_title),
      noImage: num(sum.no_image),
      dupKw: num(sum.dup_kw),
      stale: num(sum.stale),
      checklistDone: num(sum.checklist_done),
      checklistTotal: num(sum.checklist_total),
    },
    qa: s.qa,
    dups: s.dups,
    pages,
    gone: gone.map((g) => ({ url: g.url, title: g.title, at: g.gone_on })),
    goneCount: goneR.count ?? gone.length,
    visits: visitsOf(s.weekly),
    visitsMonth: last30Of(s.weekly?.month),
    week: weekOf(s.weekly),
    leads: leadsOf(s.weekly),
    siteKitGsc: siteKitGscOf(s.weekly),
    clarity: clarityOf(s.weekly),
  }
}
