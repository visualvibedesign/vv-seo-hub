// Hub Review queue: every open suggestion / draft across clients (also the sidebar count).
// After any save the count is marked out of date (main.tsx), so it is fresh when the hub shows it.
import { useQuery } from '@tanstack/react-query'
import { getReviewQueue } from '../lib/api'

export function useReviewQueue() {
  return useQuery({ queryKey: ['review-queue'], queryFn: getReviewQueue, staleTime: 30_000, select: (d) => d.items })
}
