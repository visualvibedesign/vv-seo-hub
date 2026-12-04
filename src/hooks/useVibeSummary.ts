// Vibe SEO tab: the saved summary, the cost estimate (only when asked) and a new run.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { estimateVibeSummary, getVibeSummary, runVibeSummary } from '../lib/api'

export function useVibeSummary(siteId: string) {
  return useQuery({ queryKey: ['vibe-summary', siteId], queryFn: () => getVibeSummary(siteId), staleTime: 5 * 60_000 })
}

export function useVibeSummaryEstimate(siteId: string, asked: boolean) {
  return useQuery({ queryKey: ['vibe-summary-estimate', siteId], queryFn: () => estimateVibeSummary(siteId), enabled: asked, staleTime: 0, gcTime: 0, retry: false })
}

export function useRunVibeSummary(siteId: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: () => runVibeSummary(siteId), onSuccess: (s) => qc.setQueryData(['vibe-summary', siteId], s) })
}
