// "Needs you": what each client needs from the team next, from real counts only (never guessed).
// - needsYouItems(): from the client list + the site overview row. Used by All clients (first item) and the hub
//   Overview (all items, every active client).
// - clientNeedsYou(): the same, plus what only the client's own pages load (site tips, Clarity, GBP months, Semrush
//   import, Claude drafts, monthly report). Used by the client's Needs you page.
// A source that isn't connected or was never used adds nothing: no warnings about data we don't have.
import type { AutofillRow, ClientSummary, LocalState, RankingsOverview, ReportsState, SiteData, SiteOverviewRow } from '../types/seo'
import { agencyDate, agencyDateTime, agencyDay } from './agencyTime'
import { stoppedCheckingIn } from './siteConnection'
import { GUIDE } from './guide'
import type { HubRow } from './hubOverview'
import type { HubRange } from '../types/seo'

export type NeedsYouItem = {
  /** Sort order: lower = more urgent. Gaps leave room for new checks. */
  rank: number
  tone: 'orange' | 'red' | 'purple'
  title: string
  /** Where it is and where the number comes from ("Site check · from the last check-in"). */
  where: string
  /** Client path to open (relative to /clients/{site id}); '' = the client Overview. */
  path: string
  /** Client Overview tab to open (path '' only). Only clientNeedsYou() makes these; the Needs you page opens that tab. */
  tab?: 'search' | 'traffic' | 'local' | 'progress'
  /** Where the fix is done: 'plugin' = on the site (WordPress › Vibe SEO / Yoast), seen through its check-ins; 'hub' = here. */
  fixIn: 'hub' | 'plugin'
}

/** Semrush Position Tracking import older than this = stale. */
export const SEMRUSH_STALE_DAYS = 30

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const DAY_MS = 86_400_000

/** Pages missing meta / keyphrase, as the site's SEO plugin counts them. */
function siteCheckItem(noMeta: number | null, noKeyphrase: number | null): NeedsYouItem | null {
  const parts = [noMeta ? plural(noMeta, 'page', 'pages') + ' without a meta description' : '', noKeyphrase ? plural(noKeyphrase, 'page', 'pages') + ' without a keyphrase' : ''].filter(Boolean)
  if (!parts.length) return null
  // After "Import keywords" / "needs a role" (40/41): All clients shows only the first item, and a missing keyword
  // import matters more than missing meta.
  return { rank: 45, tone: 'orange', title: parts.join(', '), where: 'Site check · from the last check-in', path: 'site-check', fixIn: 'plugin' }
}

const stoppedItem = (at: string): NeedsYouItem => ({ rank: 0, tone: 'red', title: 'Site stopped checking in', where: `Site connection · last ${agencyDateTime(at)}`, path: 'site', fixIn: 'plugin' })

/** From the client's own counts (keywords, roles, tracked, accounts). */
function countItems(c: ClientSummary): NeedsYouItem[] {
  const n = c.counts
  const out: NeedsYouItem[] = []
  if (n.keywords === 0) out.push({ rank: 40, tone: 'orange', title: 'Import keywords', where: 'Strategy › Import', path: 'strategy/keywords/import', fixIn: 'hub' })
  if (n.needsRole > 0)
    // Opens the Database already filtered the way the number is counted (Needs role, Rejected left out), so they match.
    out.push({ rank: 41, tone: 'orange', title: `${plural(n.needsRole, 'keyword needs', 'keywords need')} a role`, where: 'Strategy › Database', path: 'strategy/keywords/database?role=none&status=keep,later', fixIn: 'hub' })
  if (n.keywords > 0 && n.tracked === 0) out.push({ rank: 70, tone: 'purple', title: 'Pick keywords to track', where: 'Strategy › Database', path: 'strategy/keywords/database', fixIn: 'hub' })
  if (n.accountsPending > 0) out.push({ rank: 80, tone: 'purple', title: `${plural(n.accountsPending, 'account', 'accounts')} pending`, where: 'Settings › Accounts', path: 'settings', fixIn: 'hub' })
  return out
}

/** `site` = what its check-ins say (undefined: never connected, or not loaded). */
export function needsYouItems(c: ClientSummary, site?: SiteOverviewRow): NeedsYouItem[] {
  if (c.status === 'archived') return []
  const out: NeedsYouItem[] = []
  if (site?.stopped && site.lastCheckinAt) out.push(stoppedItem(site.lastCheckinAt))
  const meta = site && site.state !== 'disconnected' ? siteCheckItem(site.noMeta, site.noKeyphrase) : null
  if (meta) out.push(meta)
  out.push(...countItems(c))
  return out.sort((a, b) => a.rank - b.rank)
}

/** Last month in the agency's time zone (same calendar as the reports): its 1st (YYYY-MM-DD) and its name. */
function lastMonth(now: Date): { first: string; name: string } {
  const [y, m] = agencyDay(now.toISOString()).split('-').map(Number) as [number, number]
  const d = new Date(Date.UTC(y, m - 2, 1))
  return { first: d.toISOString().slice(0, 10), name: d.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }) }
}

export interface ClientNeedsYouData {
  /** Live site data; undefined = not loaded or failed */
  site?: SiteData
  local?: LocalState
  rankings?: RankingsOverview
  autofill?: AutofillRow[]
  reports?: ReportsState
}

/** Everything one client needs from the team, most urgent first. `now` is passed in so the rules can be checked. */
export function clientNeedsYou(c: ClientSummary, d: ClientNeedsYouData, now: Date = new Date()): NeedsYouItem[] {
  if (c.status === 'archived') return []
  const out: NeedsYouItem[] = countItems(c)
  const s = d.site

  // The site: stopped, the plugin's "Fix" tips, Clarity's issues, missing meta / keyphrase.
  if (s && s.lastCheckinAt && stoppedCheckingIn(s, s.state, now.getTime())) out.push(stoppedItem(s.lastCheckinAt))
  if (s && s.state !== 'disconnected') {
    const bad = s.leads?.tips.filter((t) => t.level === 'bad') ?? []
    if (bad.length) out.push({ rank: 10, tone: 'red', title: bad.length === 1 ? bad[0]!.title : `${bad[0]!.title} (+${bad.length - 1} more to fix)`, where: 'Conversions · the site’s own tips', path: 'conversions', fixIn: 'plugin' })
    const issues = s.clarity?.top ?? []
    if (issues.length) {
      const t = issues[0]!
      out.push({ rank: 20, tone: 'orange', title: `${t.issue} on ${t.path}${issues.length > 1 ? ` (+${issues.length - 1} more)` : ''}`, where: 'Conversions · Clarity this week', path: 'conversions', fixIn: 'plugin' })
    }
    const meta = s.summary ? siteCheckItem(s.summary.noMeta, s.summary.noKeyphrase) : null
    if (meta) out.push(meta)
  }

  // GBP: only once a month has been typed; nothing covering last month = missing.
  const gbp = d.local?.gbp[0]
  const lm = lastMonth(now)
  if (gbp && gbp.periodTo < lm.first) {
    out.push({ rank: 50, tone: 'orange', title: `Type ${lm.name}’s GBP numbers`, where: `Overview › Local · last typed month ends ${agencyDate(gbp.periodTo)}`, path: '', tab: 'local', fixIn: 'hub' })
  }

  // Semrush: only once a CSV has been imported.
  const imp = d.rankings?.lastImport
  if (imp) {
    const days = Math.floor((now.getTime() - Date.parse(imp.at)) / DAY_MS)
    if (days > SEMRUSH_STALE_DAYS) out.push({ rank: 55, tone: 'orange', title: `Semrush rankings are ${days} days old`, where: 'Overview › Search · import a new Position Tracking CSV', path: '', tab: 'search', fixIn: 'hub' })
  }

  // Claude / rules drafts waiting for a decision.
  const ready = d.autofill?.filter((r) => r.status === 'ready').length ?? 0
  if (ready) out.push({ rank: 60, tone: 'purple', title: `${plural(ready, 'draft', 'drafts')} ready to review`, where: 'Strategy › Uploads + auto-fill', path: 'strategy/uploads', fixIn: 'hub' })

  // Last month's report: not created (from the baseline on), or created and not sent.
  const r = d.reports
  // The server's months (agency time, newest first): the first one that isn't this month = last month.
  const last = r?.months.find((m) => !m.current)
  if (r && last && r.hasBaseline && !last.beforeBaseline) {
    const made = r.reports.find((x) => x.month === last.month)
    if (!made) out.push({ rank: 65, tone: 'purple', title: `Create the ${last.title}`, where: 'Results › Monthly reports', path: 'results', fixIn: 'hub' })
    else if (made.status === 'draft') out.push({ rank: 65, tone: 'purple', title: `Send the ${made.title}`, where: 'Results › Monthly reports · still a draft', path: 'results', fixIn: 'hub' })
  }

  return out.sort((a, b) => a.rank - b.rank)
}

/**
 * Hub-only Needs you items (handoff: red = traffic drop, amber = task waiting, purple = day-stage task). The amber and
 * other ones come from needsYouItems(); these two only make sense on the hub.
 */
export function hubNeedsYou(r: HubRow, range: HubRange): NeedsYouItem[] {
  const out: NeedsYouItem[] = []
  if (r.growth !== null && r.growth < 0)
    out.push({ rank: 1, tone: 'red', title: `Traffic down ${Math.abs(r.growth)}%`, where: `${range === 'week' ? 'this week' : 'last 30 days'} · check Search Console`, path: '', fixIn: 'hub' })
  const s = GUIDE[r.client.guide.current]
  if (s) out.push({ rank: 90, tone: 'purple', title: s.title, where: s.day.replace(/ \+ monthly$/, ''), path: s.open.path, fixIn: 'hub' })
  return out
}
