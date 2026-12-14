import { useEffect, useRef, useState } from 'react'
import { usePageParent } from '../../hooks/usePages'
import type { PagesState } from '../../types/seo'

// Site plan moves, shared by the Map and the List (Angel, Dec 15): move a page under another (or to the top level),
// with undo / redo for this visit (a reload starts fresh; every move is already saved). Undo puts the page back under
// exactly the parent it had; a new move clears Redo. Ctrl/⌘+Z = undo, Ctrl/⌘+Shift+Z or Ctrl+Y = redo, not while
// typing in a field. The server refuses loops too (pagesService.setParent).

/** One move: the page went from one parent to another (null = top level), and maybe a new page order (drag up / down). */
type Step = { pageId: string; from: string | null; to: string | null; fromOrder?: string[]; toOrder?: string[] }

/** Where among the pages: right before or right after another page (drag onto a row's top / bottom edge). */
export type PlanPlace = { beforeId: string } | { afterId: string }

export type PlanMoves = ReturnType<typeof usePlanMoves>

export function usePlanMoves(siteId: string, s: PagesState) {
  const parent = usePageParent(siteId)
  const [past, setPast] = useState<Step[]>([])
  const [future, setFuture] = useState<Step[]>([])
  const home = s.pages.find((p) => p.type === 'home') ?? null
  const nameOf = (id: string) => s.pages.find((x) => x.id === id)?.name ?? 'the page'

  /** This page and everything inside it: where it can't go. */
  const inside = (id: string) => {
    const out = new Set<string>([id])
    let grew = true
    while (grew) {
      grew = false
      for (const x of s.pages) {
        if (x.parentId && out.has(x.parentId) && !out.has(x.id)) {
          out.add(x.id)
          grew = true
        }
      }
    }
    return out
  }

  /**
   * Move `pageId` under `parentId` (null = top level). With `place`, also put it right before / after another page:
   * the whole new order is sent and saved (server: sort 1000, 1001…). Nothing happens if nothing would change.
   */
  const move = (pageId: string, parentId: string | null, onDone?: () => void, place?: PlanPlace) => {
    const p = s.pages.find((x) => x.id === pageId)
    if (!p || parentId === pageId || (parentId && inside(pageId).has(parentId))) return
    const now = s.pages.map((x) => x.id)
    let order: string[] | undefined
    if (place) {
      const target = 'beforeId' in place ? place.beforeId : place.afterId
      if (target !== pageId) {
        const rest = now.filter((id) => id !== pageId)
        const at = rest.indexOf(target)
        if (at >= 0) {
          rest.splice('beforeId' in place ? at : at + 1, 0, pageId)
          if (rest.join() !== now.join()) order = rest
        }
      }
    }
    // Directly under Home and the top level look the same on the Map: moving between them saves nothing there.
    const same = (p.parentId ?? null) === parentId || (parentId === null && p.parentId === home?.id)
    if (same && !order) return
    const step: Step = { pageId, from: p.parentId ?? null, to: same ? (p.parentId ?? null) : parentId, ...(order ? { fromOrder: now, toOrder: order } : {}) }
    parent.mutate(
      { pageId, parentId: step.to, order },
      {
        onSuccess: () => {
          onDone?.()
          setPast((x) => [...x.slice(-49), step])
          setFuture([])
        },
      },
    )
  }

  const undo = () => {
    const step = past[past.length - 1]
    if (!step || parent.isPending) return
    parent.mutate(
      { pageId: step.pageId, parentId: step.from, order: step.fromOrder },
      {
        onSuccess: () => {
          setPast((x) => x.slice(0, -1))
          setFuture((x) => [...x, step])
        },
      },
    )
  }
  const redo = () => {
    const step = future[future.length - 1]
    if (!step || parent.isPending) return
    parent.mutate(
      { pageId: step.pageId, parentId: step.to, order: step.toOrder },
      {
        onSuccess: () => {
          setFuture((x) => x.slice(0, -1))
          setPast((x) => [...x, step])
        },
      },
    )
  }

  // The listener is added once; the ref always holds this render's undo / redo (updated after render, not during).
  const keys = useRef({ undo, redo })
  useEffect(() => {
    keys.current = { undo, redo }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (!(e.ctrlKey || e.metaKey) || t?.closest('input, textarea, select, [contenteditable="true"]')) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault()
        keys.current.undo()
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault()
        keys.current.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const lastUndo = past[past.length - 1]
  const lastRedo = future[future.length - 1]
  return {
    home,
    inside,
    move,
    undo,
    redo,
    pending: parent.isPending,
    error: parent.error,
    undoTitle: lastUndo ? `Undo: move ${nameOf(lastUndo.pageId)} back (Ctrl+Z)` : null,
    redoTitle: lastRedo ? `Redo: move ${nameOf(lastRedo.pageId)} again (Ctrl+Shift+Z)` : null,
    lastMoved: lastUndo ? nameOf(lastUndo.pageId) : null,
  }
}
