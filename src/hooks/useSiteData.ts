// What the sites sent (Vibe SEO check-ins). Read-only.
import { useQuery } from '@tanstack/react-query'
import { getSiteData, getSiteOverview } from '../lib/api'
import type { SiteKind } from '../types/seo'

export function useSiteData(siteId: string, kind: SiteKind) {
  return useQuery({ queryKey: ['site-data', siteId, kind], queryFn: () => getSiteData(siteId, kind), staleTime: 30_000 })
}

export function useSiteOverview() {
  return useQuery({ queryKey: ['site-overview'], queryFn: getSiteOverview, staleTime: 30_000, select: (d) => new Map(d.sites.map((s) => [s.siteId, s])) })
}
