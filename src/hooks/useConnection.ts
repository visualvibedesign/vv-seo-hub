// Connect site. The key itself is never put in the query cache: it's returned once and kept by the page only.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { disconnectSite, getConnection, makeConnectionKey } from '../lib/api'
import type { SiteKind } from '../types/seo'

export function useConnection(siteId: string, kind: SiteKind) {
  return useQuery({
    queryKey: ['connection', siteId, kind],
    queryFn: () => getConnection(siteId, kind),
    // Waiting for the first check-in: look often, so the page turns green by itself.
    refetchInterval: (q) => (q.state.data && ['waiting', 'refused'].includes(q.state.data.state) ? 10_000 : 60_000),
  })
}

export function useMakeKey(siteId: string, kind: SiteKind) {
  const qc = useQueryClient()
  // gcTime 0: the answer (the key) doesn't stay in memory after the page is left.
  return useMutation({ gcTime: 0, mutationFn: (version: number) => makeConnectionKey(siteId, version, kind), onSettled: () => qc.invalidateQueries({ queryKey: ['connection', siteId, kind] }) })
}

export function useDisconnect(siteId: string, kind: SiteKind) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (version: number) => disconnectSite(siteId, version, kind),
    onSuccess: async (c) => {
      await qc.cancelQueries({ queryKey: ['connection', siteId, kind] })
      qc.setQueryData(['connection', siteId, kind], c)
    },
    onError: () => qc.invalidateQueries({ queryKey: ['connection', siteId, kind] }),
  })
}
