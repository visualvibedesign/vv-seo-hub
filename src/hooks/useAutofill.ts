// Auto-fill suggestions for one client (TanStack Query).
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { decideAutofill, estimateAi, getAutofill, retireStaleAutofill, runAi, runAutofillRules } from '../lib/api'
import type { AiTask } from '../lib/aiModels'
import type { AutofillDecision } from '../types/seo'

export function useAutofill(siteId: string) {
  return useQuery({ queryKey: ['autofill', siteId], queryFn: () => getAutofill(siteId), select: (d) => d.rows })
}

export function useRunRules(siteId: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: () => runAutofillRules(siteId), onSuccess: (data) => qc.setQueryData(['autofill', siteId], data) })
}

/** Estimate first (free), then run on click. */
export function useEstimateAi(siteId: string) {
  return useMutation({ mutationFn: ({ task, input }: { task: AiTask; input?: string }) => estimateAi(siteId, task, input).then((r) => r.estimate) })
}

export function useRunAi(siteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ task, input }: { task: AiTask; input?: string }) => runAi(siteId, task, input),
    onSuccess: (data) => {
      qc.setQueryData(['autofill', siteId], data)
      // Day 1 approvals change the client (services, areas, words): refreshed on decide; nothing changes on a run.
    },
  })
}

type DecideVars = { autofillId: string; decisions: AutofillDecision[] }
type Job = DecideVars & { resolve: (rows: Awaited<ReturnType<typeof decideAutofill>>) => void; reject: (e: unknown) => void }
const pendingKey = (autofillId: string, keywordId: string) => `${autofillId}:${keywordId}`

/**
 * Decisions go through a queue: every click is kept (never dropped), and requests still run one at a time, so two
 * saves never race on the same list (Phase 1 run, Found #3). Queued picks on the same list are sent together.
 * `isSaving(list, keyword)` = that pick is queued or saving (its row shows "Saving…", other rows stay clickable).
 */
export function useDecide(siteId: string) {
  const qc = useQueryClient()
  const queue = useRef<Job[]>([])
  const running = useRef(false)
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  const m = useMutation({
    mutationFn: ({ autofillId, decisions }: DecideVars) => decideAutofill(siteId, autofillId, decisions),
    onSuccess: (data) => {
      qc.setQueryData(['autofill', siteId], data)
      // Approved rows changed keywords: refresh what shows them.
      for (const key of [['keywords', siteId], ['matrix', siteId], ['clusters', siteId], ['guide', siteId], ['client', siteId], ['clients']]) void qc.invalidateQueries({ queryKey: key })
    },
  })

  const pump = async () => {
    if (running.current) return
    running.current = true
    try {
      while (queue.current.length) {
        const id = queue.current[0]!.autofillId
        const batch = queue.current.filter((j) => j.autofillId === id)
        queue.current = queue.current.filter((j) => j.autofillId !== id)
        // First decision per keyword wins (a double click never sends two).
        const seen = new Set<string>()
        const decisions = batch.flatMap((j) => j.decisions).filter((d) => (seen.has(d.keywordId) ? false : (seen.add(d.keywordId), true)))
        try {
          const rows = await m.mutateAsync({ autofillId: id, decisions })
          batch.forEach((j) => j.resolve(rows))
        } catch (e) {
          batch.forEach((j) => j.reject(e))
        } finally {
          setPending((p) => {
            const n = new Set(p)
            decisions.forEach((d) => n.delete(pendingKey(id, d.keywordId)))
            return n
          })
        }
      }
    } finally {
      running.current = false
    }
  }

  const mutateAsync = (vars: DecideVars) =>
    new Promise<Awaited<ReturnType<typeof decideAutofill>>>((resolve, reject) => {
      queue.current.push({ ...vars, resolve, reject })
      setPending((p) => new Set([...p, ...vars.decisions.map((d) => pendingKey(vars.autofillId, d.keywordId))]))
      void pump()
    })
  // Fire and forget: a failure shows through `error` (the mutation's), not as an unhandled rejection.
  const mutate = (vars: DecideVars) => void mutateAsync(vars).catch(() => {})
  const isSaving = (autofillId: string, keywordId: string) => pending.has(pendingKey(autofillId, keywordId))
  return { error: m.error, mutate, mutateAsync, isSaving, isPending: m.isPending || pending.size > 0 }
}

/** Retire open lists that point to removed keywords (the server counts again first). */
export function useRetireStale(siteId: string) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: () => retireStaleAutofill(siteId), onSuccess: (data) => qc.setQueryData(['autofill', siteId], data) })
}
