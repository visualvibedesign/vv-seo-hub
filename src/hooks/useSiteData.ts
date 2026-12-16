// What the sites sent (Vibe SEO check-ins). Read-only.
import { useQuery } from '@tanstack/react-query'
import { getHubOverview, getSiteData, getSiteOverview } from '../lib/api'
import type { HubRange, SiteKind } from '../types/seo'

export function useSiteData(siteId: string, kind: SiteKind) {
  return useQuery({ queryKey: ['site-data', siteId, kind], queryFn: () => getSiteData(siteId, kind), staleTime: 30_000 })
}

export function useSiteOverview() {
  return useQuery({ queryKey: ['site-overview'], queryFn: getSiteOverview, staleTime: 30_000, select: (d) => new Map(d.sites.map((s) => [s.siteId, s])) })
}

/** Hub Overview: Search Console, Semrush, GBP and the 6-week line for the date toggle's range. */
export function useHubOverview(range: HubRange) {
  return useQuery({ queryKey: ['hub-overview', range], queryFn: () => getHubOverview(range), staleTime: 60_000, placeholderData: (prev) => prev })
}
