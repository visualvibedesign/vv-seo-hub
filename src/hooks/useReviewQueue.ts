// Hub Review queue: every open suggestion / draft across clients (also the sidebar count).
import { useQuery } from '@tanstack/react-query'
import { getReviewQueue } from '../lib/api'

export function useReviewQueue() {
  return useQuery({ queryKey: ['review-queue'], queryFn: getReviewQueue, staleTime: 30_000, select: (d) => d.items })
}
