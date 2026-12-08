// Overview › Search: the saved bullets for a range, the cost estimate (only when asked) and a new run.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { estimateSearchSummary, getSearchSummary, runSearchSummary } from '../lib/api'
import type { MetricRange } from '../types/seo'

export function useSearchSummary(siteId: string, range: MetricRange, enabled: boolean) {
  return useQuery({ queryKey: ['search-summary', siteId, range], queryFn: () => getSearchSummary(siteId, range), enabled, staleTime: 5 * 60_000 })
}

export function useSearchSummaryEstimate(siteId: string, range: MetricRange, asked: boolean) {
  return useQuery({ queryKey: ['search-summary-estimate', siteId, range], queryFn: () => estimateSearchSummary(siteId, range), enabled: asked, staleTime: 0, gcTime: 0, retry: false })
}

export function useRunSearchSummary(siteId: string, range: MetricRange) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: () => runSearchSummary(siteId, range), onSuccess: (s) => qc.setQueryData(['search-summary', siteId, range], s) })
}
