// Phase 4c · Links (Days 8–9). Every save returns the whole state, so the cache is just replaced.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getLinks, linksWrite } from '../lib/api'
import type { LinksState, PastePlan } from '../types/seo'

export function useLinks(siteId: string) {
  return useQuery({ queryKey: ['links', siteId], queryFn: () => getLinks(siteId), staleTime: 60_000 })
}

export function useLinksWrite(siteId: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: ({ op, ...input }: { op: string } & Record<string, unknown>) => linksWrite(siteId, op, input), onSuccess: (s) => qc.setQueryData(['links', siteId], s) })
}

/** A pasted list: without apply it only returns the plan; with apply it saves and returns the new state too. */
export function useLinksPaste<T>(siteId: string, op: 'citations-paste' | 'gap-paste') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { text: string; apply: boolean }) => linksWrite<PastePlan<T> & { state?: LinksState }>(siteId, op, v),
    onSuccess: (r) => {
      if (r.state) qc.setQueryData(['links', siteId], r.state)
    },
  })
}
