import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../lib/api'
import { ACTION_LABEL, ACTION_TONE, STRUCTURE_LABEL } from '../../lib/pages'
import { CARD, PILL } from '../../lib/ui'
import type { PagesState, PageType, SitePage } from '../../types/seo'
import Select from '../ui/Select'
import type { PlanMoves } from './usePlanMoves'

// Site plan › List (design: docs/design/SitePlan.png). Drag a row by its ⋮⋮ handle, with a mouse or a finger
// (Angel, Dec 15: "draggable, not just clickable, on mobile too"). Pointer events, not the browser's drag and drop,
// because that one doesn't work on touch. Where it lands:
// - the middle of a row = under that page
// - the top or bottom edge of a row = right above / below that page, on its level (also how a page comes out of a
//   nest). The new order is saved (seo_pages.sort from 1000 up; see pagesService.MANUAL_SORT).
// "⋯" keeps the Move under… menu for the keyboard.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

type Zone = 'above' | 'into' | 'below'
type Target = { id: string; zone: Zone }

export default function SitePlanList({ siteId, s, moves, groups }: { siteId: string; s: PagesState; moves: PlanMoves; groups: { label: string; types: PageType[] }[] }) {
  const [menu, setMenu] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const targetRef = useRef<Target | null>(null)

  const ids = new Set(s.pages.map((p) => p.id))
  const byId = new Map(s.pages.map((p) => [p.id, p]))
  const childrenOf = (id: string) => s.pages.filter((p) => p.parentId === id)
  const top = s.pages.filter((p) => !p.parentId || !ids.has(p.parentId))
  const home = top.filter((p) => p.type === 'home')
  const used = new Set<string>(home.map((p) => p.id))
  const sections = groups.map((g) => {
    const list = top.filter((p) => !used.has(p.id) && p.type && g.types.includes(p.type))
    list.forEach((p) => used.add(p.id))
    return { ...g, list }
  })
  const unsorted = top.filter((p) => !used.has(p.id))
  const blocked = drag ? moves.inside(drag.id) : null

  /** Where a drop on `t` puts the page: under it, or beside it (its parent; null = top level). */
  const parentFor = (t: Target): string | null => {
    if (t.zone === 'into') return t.id
    const p = byId.get(t.id)?.parentId ?? null
    return p && ids.has(p) ? p : null
  }
  const what = (t: Target | null) => {
    if (!t) return 'Drop on a page'
    const name = byId.get(t.id)?.name ?? 'the page'
    return t.zone === 'into' ? `Under ${name}` : t.zone === 'above' ? `Above ${name}` : `Below ${name}`
  }

  // While dragging: follow the pointer, find the row under it (top / middle / bottom), scroll near the screen edges.
  useEffect(() => {
    if (!drag) return
    const dragId = drag.id
    const no = moves.inside(dragId)
    const prevSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    const set = (t: Target | null) => {
      targetRef.current = t
      setTarget(t)
    }
    const onMove = (e: PointerEvent) => {
      setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d))
      const row = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-plan-row]')
      const id = row?.dataset.planRow
      if (!row || !id || no.has(id)) return set(null)
      const r = row.getBoundingClientRect()
      const f = (e.clientY - r.top) / r.height
      set({ id, zone: f < 0.28 ? 'above' : f > 0.72 ? 'below' : 'into' })
      if (e.clientY < 70) window.scrollBy(0, -12)
      else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 12)
    }
    const end = (drop: boolean) => {
      const t = targetRef.current
      set(null)
      setDrag(null)
      if (drop && t) moves.move(dragId, parentFor(t), undefined, t.zone === 'above' ? { beforeId: t.id } : t.zone === 'below' ? { afterId: t.id } : undefined)
    }
    const onUp = () => end(true)
    const onCancel = () => end(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && end(false)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.userSelect = prevSelect
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey)
    }
    // Only when a drag starts or ends: the handlers read the latest target from the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag?.id])

  const row = (p: SitePage): React.ReactNode => {
    const kw = p.type === 'home' ? p.keywords.find((k) => k.role === 'primary')?.keyword : undefined
    const t = target?.id === p.id ? target.zone : null
    const dimmed = !!blocked?.has(p.id)
    return (
      <li key={p.id} className="flex flex-col gap-1.5">
        <div
          data-plan-row={p.id}
          className={`relative flex flex-wrap items-center gap-2 rounded-[16px] border border-solid py-2 pl-1.5 pr-4 text-[15px] ${t === 'into' ? 'border-vv-purple bg-vv-lavender-50' : p.type === 'home' ? 'border-vv-purple bg-vv-surface' : p.action === 'new' ? 'border-dashed border-vv-line bg-vv-surface' : 'border-vv-line bg-vv-surface'} ${dimmed ? 'opacity-40' : ''}`}
        >
          {t === 'above' && <span aria-hidden="true" className="absolute -top-1 left-2 right-2 h-[3px] rounded-full bg-vv-purple" />}
          {t === 'below' && <span aria-hidden="true" className="absolute -bottom-1 left-2 right-2 h-[3px] rounded-full bg-vv-purple" />}
          {p.type !== 'home' ? (
            <button
              type="button"
              aria-label={`Drag ${p.name}`}
              title="Drag: onto a page = under it · onto its top or bottom edge = right above or below it"
              onPointerDown={(e) => {
                if (moves.pending || (e.pointerType === 'mouse' && e.button !== 0)) return
                e.preventDefault()
                setMenu(null)
                setDrag({ id: p.id, x: e.clientX, y: e.clientY })
              }}
              className="flex h-8 w-7 flex-none cursor-grab touch-none items-center justify-center rounded-lg border-0 bg-transparent p-0 text-[16px] leading-none text-vv-muted hover:bg-vv-lavender-50 hover:text-vv-ink active:cursor-grabbing"
            >
              ⋮⋮
            </button>
          ) : (
            <span className="w-7 flex-none" />
          )}
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5">
            {p.code && <strong className="text-vv-ink">{p.code} ·</strong>}
            <span className={`text-vv-ink ${p.type === 'home' ? 'font-semibold' : ''}`}>{p.name}</span>
            {kw && <span className="text-vv-body">· {kw}</span>}
          </span>
          {p.action === 'new' && <span className={`${PILL} !py-0.5 ${ACTION_TONE.new}`}>{ACTION_LABEL.new}</span>}
          {p.type !== 'home' &&
            (menu === p.id ? (
              <span className="flex items-center gap-1.5">
                <Select
                  label={`Move ${p.name} under`}
                  autoFocus
                  className="rounded-full border border-solid border-vv-field-line bg-vv-surface px-3 py-1 font-body text-[13px] font-bold text-vv-ink"
                  wrapClassName="max-w-[220px]"
                  value={p.parentId ?? ''}
                  disabled={moves.pending}
                  onChange={(v) => moves.move(p.id, v || null, () => setMenu(null))}
                  options={[{ value: '', label: 'Top level' }, ...s.pages.filter((x) => !moves.inside(p.id).has(x.id)).map((x) => ({ value: x.id, label: `Under ${x.code ?? ''} ${x.name}` }))]}
                />
                <button type="button" className="border-0 bg-transparent p-0 font-body text-[12px] text-vv-body" onClick={() => setMenu(null)}>
                  Cancel
                </button>
              </span>
            ) : (
              <button type="button" aria-label={`Move ${p.name} under…`} title="Move under…" onClick={() => setMenu(p.id)} className="h-8 w-8 flex-none cursor-pointer rounded-lg border-0 bg-transparent p-0 text-[18px] leading-none text-vv-body hover:bg-vv-lavender-50 hover:text-vv-ink">
                ⋯
              </button>
            ))}
        </div>
        {childrenOf(p.id).length > 0 && <ul className="m-0 ml-3 flex list-none flex-col gap-1.5 border-0 border-l-2 border-solid border-vv-lavender py-0 pl-4 pr-0">{childrenOf(p.id).map(row)}</ul>}
      </li>
    )
  }

  const dragged = drag ? byId.get(drag.id) : null
  return (
    <section className={`${CARD} !gap-4`} aria-labelledby="sitemap-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="sitemap-title" className="m-0 font-display text-[24px] font-semibold">
          Sitemap
        </h2>
        <Link to={`/clients/${siteId}/strategy/pages`} className={`${PILL} bg-vv-lavender-100 text-vv-purple-ink no-underline`} title="Change it on Sitemap + hotspots">
          {STRUCTURE_LABEL[s.structure]}
        </Link>
      </div>
      {s.pages.length === 0 ? (
        <p className="m-0 text-[14px] text-vv-body">No pages yet. Pages come from the keyword clusters or “+ Add page”.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {home.map(row)}
          <li>
            <ul className="m-0 ml-3 flex list-none flex-col gap-3 border-0 border-l-2 border-solid border-vv-lavender py-1 pl-4 pr-0">
              {sections
                .filter((g) => g.list.length)
                .map((g) => (
                  <li key={g.label} className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-vv-body">{g.label}</span>
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">{g.list.map(row)}</ul>
                  </li>
                ))}
              {unsorted.length > 0 && (
                <li className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-vv-orange-ink">No type yet (set it on Sitemap + hotspots)</span>
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0">{unsorted.map(row)}</ul>
                </li>
              )}
            </ul>
          </li>
        </ul>
      )}
      <p className="m-0 text-[12px] text-vv-body">Drag ⋮⋮ onto a page to put it under that page, or onto a page’s top or bottom edge to put it right above or below it. Works with a finger too.</p>
      {moves.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(moves.error, 'Couldn’t move the page.')}</p>}
      <p className="m-0 text-[13px] text-vv-body">Body copy links: each service page links to its child and supporting pages (FAQ, first-timer), children link back to their parent, and every page has a route to contact. Don’t over-mention other areas on a page (cannibalization).</p>

      {/* What's being dragged and where it would go, next to the pointer. */}
      {drag && dragged && (
        <div aria-hidden="true" className="pointer-events-none fixed z-50 flex max-w-[280px] flex-col rounded-[14px] border border-solid border-vv-purple bg-vv-surface px-3 py-2 text-[13px] shadow-[0_8px_24px_rgba(16,24,40,0.18)]" style={{ left: drag.x + 14, top: drag.y + 14 }}>
          <strong className="truncate text-vv-ink">{dragged.name}</strong>
          <span className={target ? 'text-vv-purple-deep' : 'text-vv-muted'}>{what(target)}</span>
        </div>
      )}
    </section>
  )
}
