// Connect site. The key itself is never put in the query cache: it's returned once and kept by the page only.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { disconnectSite, getConnection, makeConnectionKey } from '../lib/api'

export function useConnection(siteId: string) {
  return useQuery({
    queryKey: ['connection', siteId],
    queryFn: () => getConnection(siteId),
    // Waiting for the first check-in: look often, so the page turns green by itself.
    refetchInterval: (q) => (q.state.data && ['waiting', 'refused'].includes(q.state.data.state) ? 10_000 : 60_000),
  })
}

export function useMakeKey(siteId: string) {
  const qc = useQueryClient()
  // gcTime 0: the answer (the key) doesn't stay in memory after the page is left.
  return useMutation({ gcTime: 0, mutationFn: (version: number) => makeConnectionKey(siteId, version), onSettled: () => qc.invalidateQueries({ queryKey: ['connection', siteId] }) })
}

export function useDisconnect(siteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (version: number) => disconnectSite(siteId, version),
    onSuccess: async (c) => {
      await qc.cancelQueries({ queryKey: ['connection', siteId] })
      qc.setQueryData(['connection', siteId], c)
    },
    onError: () => qc.invalidateQueries({ queryKey: ['connection', siteId] }),
  })
}
