// Client › Pages: the lists (views) and their plain rules. Search Console numbers as stored, nothing guessed.
import type { MetricRange, PageInfo, PageTraffic, PageTrafficRow } from '../types/seo'

export type PageView = 'top' | 'low' | 'missed' | 'near' | 'drops' | 'gains'
/** A row of a list: the page, and its Google numbers (null = Google didn't show it at all in this range). */
export type PageListRow = { info: PageInfo; g: PageTrafficRow | null }

/** "Missed chances": seen a lot, clicked little. Seen = 50 times per 28 days (scaled to the range), CTR under 2%. */
export const MISSED_CTR = 0.02
const MISSED_MIN: Record<MetricRange, number> = { '28d': 50, '3m': 150, '12m': 500 }
/** "Almost page 1": average position 8–20 (bottom of page 1, or page 2), seen at least 10 times. */
export const NEAR = { from: 8, to: 20, minImpressions: 10 }

export const ctrOf = (r: { clicks: number; impressions: number }) => (r.impressions ? r.clicks / r.impressions : null)
export const changeOf = (r: PageTrafficRow) => (r.prevClicks === null ? null : r.clicks - r.prevClicks)
export const isMissed = (r: PageTrafficRow, range: MetricRange) => r.impressions >= MISSED_MIN[range] && (ctrOf(r) ?? 1) < MISSED_CTR
export const isNear = (r: PageTrafficRow) => r.position !== null && r.position >= NEAR.from && r.position <= NEAR.to && r.impressions >= NEAR.minImpressions

export const VIEWS: { key: PageView; label: string; title: string; sub: (d: PageTraffic) => string }[] = [
  { key: 'top', label: 'Top pages', title: 'Most visited pages', sub: () => 'Visits from Google search, most clicks first. The bar = the page’s share of all Google clicks.' },
  { key: 'low', label: 'Low pages', title: 'Least visited pages', sub: () => 'Live pages Google didn’t show at all first, then the fewest clicks. These are the ones to improve.' },
  { key: 'missed', label: 'Missed chances', title: 'Seen a lot, clicked little', sub: (d) => `Seen ${MISSED_MIN[d.range]}+ times, under ${MISSED_CTR * 100}% clicked. A better SEO title and meta description can turn these views into visits.` },
  { key: 'near', label: 'Almost page 1', title: 'Almost on page 1', sub: () => `Average position ${NEAR.from}–${NEAR.to}. A small push (content, internal links) can move these onto page 1, where most clicks happen.` },
  { key: 'drops', label: 'Biggest drops', title: 'Lost the most clicks', sub: () => 'Compared with the period before, the biggest losses first.' },
  { key: 'gains', label: 'Biggest gains', title: 'Gained the most clicks', sub: () => 'Compared with the period before, the biggest wins first.' },
]

/** The rows of one list. */
export function listRows(d: PageTraffic, view: PageView): PageListRow[] {
  const g = (r: PageTrafficRow): PageListRow => ({ info: r, g: r })
  const byImpr = (a: PageTrafficRow, b: PageTrafficRow) => b.impressions - a.impressions
  switch (view) {
    case 'top':
      return d.pages.map(g)
    case 'low':
      return [...d.unseen.map((info) => ({ info, g: null })), ...[...d.pages].sort((a, b) => a.clicks - b.clicks || a.impressions - b.impressions).map(g)]
    case 'missed':
      return d.pages.filter((r) => isMissed(r, d.range)).sort(byImpr).map(g)
    case 'near':
      return d.pages.filter(isNear).sort(byImpr).map(g)
    case 'drops':
      return d.pages.filter((r) => (changeOf(r) ?? 0) < 0).sort((a, b) => changeOf(a)! - changeOf(b)!).map(g)
    case 'gains':
      return d.pages.filter((r) => (changeOf(r) ?? 0) > 0).sort((a, b) => changeOf(b)! - changeOf(a)!).map(g)
  }
}
