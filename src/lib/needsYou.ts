// "Needs you": what each client needs from the team next, from real counts only (never guessed).
// Used by All clients (first item) and the hub Overview (all items, every active client).
import type { ClientSummary, SiteOverviewRow } from '../types/seo'
import { agencyDateTime } from './agencyTime'

export type NeedsYouItem = {
  /** Sort order: lower = more urgent. */
  rank: number
  tone: 'orange' | 'red' | 'purple'
  title: string
  /** Where it is ("Keywords › Database"). */
  where: string
  /** Client path to open (relative to /clients/{site id}). */
  path: string
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** `site` = what its check-ins say (undefined: never connected, or not loaded). */
export function needsYouItems(c: ClientSummary, site?: SiteOverviewRow): NeedsYouItem[] {
  if (c.status === 'archived') return []
  const n = c.counts
  const out: NeedsYouItem[] = []
  if (site?.stopped && site.lastCheckinAt) out.push({ rank: 0, tone: 'red', title: 'Site stopped checking in', where: `Site connection · last ${agencyDateTime(site.lastCheckinAt)}`, path: 'site' })
  if (n.keywords === 0) out.push({ rank: 1, tone: 'orange', title: 'Import keywords', where: 'Strategy › Import', path: 'strategy/keywords/import' })
  if (n.needsRole > 0)
    out.push({ rank: 2, tone: 'orange', title: `${plural(n.needsRole, 'keyword needs', 'keywords need')} a role`, where: 'Strategy › Database', path: 'strategy/keywords/database' })
  if (n.keywords > 0 && n.tracked === 0) out.push({ rank: 3, tone: 'purple', title: 'Pick keywords to track', where: 'Strategy › Database', path: 'strategy/keywords/database' })
  if (n.accountsPending > 0) out.push({ rank: 4, tone: 'purple', title: `${plural(n.accountsPending, 'account', 'accounts')} pending`, where: 'Settings › Accounts', path: 'settings' })
  return out
}
