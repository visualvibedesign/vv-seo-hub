// Phase 2a: the client's Google setup (email to add, saved link, properties the service account can see).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getGoogleSetup, getMetricsOverview, getPageDetail, getPageTraffic, syncMetrics } from '../lib/api'
import type { MetricRange } from '../types/seo'

export function useGoogleSetup(siteId: string) {
  return useQuery({ queryKey: ['google', siteId], queryFn: () => getGoogleSetup(siteId), staleTime: 60_000 })
}

/** Search Console + GA4 numbers for the Overview (from the last pull). */
export function useMetricsOverview(siteId: string, range: MetricRange, enabled: boolean) {
  return useQuery({ queryKey: ['metrics', siteId, range], queryFn: () => getMetricsOverview(siteId, range), enabled, staleTime: 5 * 60_000 })
}

/** Client › Pages: visits per page. Under ['metrics', siteId] so "Update numbers" refreshes it too. */
export function usePageTraffic(siteId: string, range: MetricRange) {
  return useQuery({ queryKey: ['metrics', siteId, 'pages', range], queryFn: () => getPageTraffic(siteId, range), staleTime: 5 * 60_000 })
}

/** Client › Pages details popup: one page, live from Google. Only while the popup is open. */
export function usePageDetail(siteId: string, url: string | null, from: string | null, to: string | null) {
  return useQuery({
    queryKey: ['metrics', siteId, 'page-detail', url, from, to],
    queryFn: () => getPageDetail(siteId, url!, from!, to!),
    enabled: !!url && !!from && !!to,
    staleTime: 10 * 60_000,
  })
}

/** "Update numbers": pull now, then refresh every range and the link status. */
export function useSyncMetrics(siteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => syncMetrics(siteId),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['metrics', siteId] })
      void qc.invalidateQueries({ queryKey: ['google', siteId] })
    },
  })
}
