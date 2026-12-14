import { useState, type DragEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../lib/api'
import { ACTION_LABEL, ACTION_TONE } from '../../lib/pages'
import { PILL } from '../../lib/ui'
import type { PagesState, PageType, SitePage } from '../../types/seo'
import { Spinner } from '../ui/Loading'
import Select from '../ui/Select'
import type { PlanMoves } from './usePlanMoves'

// Site plan › Map (Angel, Dec 15: "boxes, just like the Vibe SEO plugin"). Home on top, a line down, then one column
// per main page with its sub-pages stacked under it, on a dotted canvas that scrolls sideways. The lines are CSS only
// (a top border over the row, a short line above each column, a left border on each sub-page list), like the plugin.
// Drag a box onto another box = "Move under" that page (the same save as the menu; no order is stored, so there's no
// reordering). Drop on Home or "Main page" = top level. A page can't go inside its own sub-pages.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

/** Left edge colour per page type (plugin: a 4px type bar). Tokens, so dark mode works. */
const TYPE_EDGE: Record<PageType | 'none', string> = {
  home: 'border-l-vv-purple',
  service: 'border-l-vv-pink-ink',
  location: 'border-l-vv-green-ink',
  supporting: 'border-l-vv-muted',
  none: 'border-l-vv-field-line',
}
const TYPE_SHORT: Record<PageType, string> = { home: 'Home', service: 'Service', location: 'Location', supporting: 'Supporting' }

/** The column order the structure puts first (pages keep their own order inside a group). */
function typeOrder(s: PagesState): PageType[] {
  if (s.structure === 'location_first') return ['location', 'service', 'supporting']
  return ['service', 'location', 'supporting']
}

/** Title, meta, H1, URL: how many of the 4 hotspots are filled. */
const hotspots = (p: SitePage) => [p.seoTitle, p.metaDescription, p.h1, p.urlTarget ?? p.url].filter((x) => (x ?? '').trim()).length

const path = (p: SitePage) => {
  const u = p.urlTarget ?? p.url
  if (!u) return null
  try {
    return new URL(u, 'https://x.invalid').pathname
  } catch {
    return u
  }
}

export default function SitePlanMap({ siteId, s, moves }: { siteId: string; s: PagesState; moves: PlanMoves }) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const ids = new Set(s.pages.map((p) => p.id))
  const childrenOf = (id: string) => s.pages.filter((p) => p.parentId === id)
  const { home, inside } = moves
  // Main pages: no parent (or a parent that's gone), or directly under Home. Typed ones by the structure's order.
  const main = s.pages.filter((p) => p.type !== 'home' && (!p.parentId || !ids.has(p.parentId) || p.parentId === home?.id))
  const order = typeOrder(s)
  const columns = order.flatMap((t) => main.filter((p) => p.type === t))
  const untyped = main.filter((p) => !p.type)
  const blocked = dragId ? inside(dragId) : new Set<string>()
  const dragged = dragId ? s.pages.find((p) => p.id === dragId) : null
  const move = (pageId: string, parentId: string | null) => moves.move(pageId, parentId, () => setOpen(null))

  // HTML drag and drop. `target` = the page to move under, or null = top level ("main page").
  const dropProps = (target: string | null, key: string) => ({
    onDragOver: (e: DragEvent) => {
      if (!dragId || (target && blocked.has(target))) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (overId !== key) setOverId(key)
    },
    onDragLeave: () => setOverId((o) => (o === key ? null : o)),
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      const id = dragId
      setDragId(null)
      setOverId(null)
      if (id && !(target && blocked.has(target))) move(id, target)
    },
  })
  const dragProps = (p: SitePage) =>
    p.type === 'home'
      ? {}
      : {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.effectAllowed = 'move'
            e.dataTransfer.setData('text/plain', p.id)
            setDragId(p.id)
            setOpen(null)
          },
          onDragEnd: () => {
            setDragId(null)
            setOverId(null)
          },
        }

  const box = (p: SitePage, top = false) => {
    const kw = p.keywords.find((k) => k.role === 'primary')?.keyword
    const hs = hotspots(p)
    const at = path(p)
    const isHome = p.type === 'home'
    const no = !!dragId && blocked.has(p.id) && dragId !== p.id
    const over = overId === p.id
    return (
      <div key={p.id} className="flex flex-col gap-2">
        <div
          {...dragProps(p)}
          {...(isHome ? dropProps(null, p.id) : dropProps(p.id, p.id))}
          className={`group relative flex flex-col gap-1.5 rounded-[14px] border border-l-4 border-solid bg-vv-surface px-3 py-2.5 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-[box-shadow,transform,opacity] ${TYPE_EDGE[p.type ?? 'none']} ${p.action === 'new' ? 'border-dashed' : ''} ${over ? 'border-vv-purple bg-vv-lavender-50' : 'border-vv-line'} ${dragId === p.id ? 'opacity-35' : ''} ${no ? 'opacity-40' : ''} ${isHome ? '' : 'cursor-grab hover:-translate-y-px hover:shadow-[0_4px_14px_rgba(16,24,40,0.1)] active:cursor-grabbing'}`}
        >
          <button
            type="button"
            onClick={() => setOpen((o) => (o === p.id ? null : p.id))}
            aria-expanded={open === p.id}
            className="flex cursor-[inherit] flex-col gap-1 border-0 bg-transparent p-0 text-left font-body text-vv-ink"
            title={isHome ? undefined : 'Drag onto another page to move it under that page, or click for options'}
          >
            <span className={`flex items-baseline gap-1.5 font-semibold leading-snug ${top ? 'text-[15px]' : 'text-[14px]'}`}>
              <span className="text-vv-body">{p.code ?? '·'}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{p.name}</span>
              {isHome && <span className={`${PILL} ml-auto !px-2 !py-0 !text-[10.5px] bg-vv-ink text-vv-surface`}>Home</span>}
            </span>
            {at && <span className="break-all font-mono text-[11px] text-vv-muted">{at}</span>}
          </button>
          <span className="flex flex-wrap gap-1">
            {p.type && !isHome && <span className={`${PILL} !px-2 !py-0 !text-[11px] bg-vv-st-todo text-vv-st-todo-ink`}>{TYPE_SHORT[p.type]}</span>}
            {p.action && <span className={`${PILL} !px-2 !py-0 !text-[11px] ${ACTION_TONE[p.action]}`}>{ACTION_LABEL[p.action]}</span>}
            {p.swappedUrl && (
              <span className={`${PILL} !px-2 !py-0 !text-[11px] bg-vv-orange-100 text-vv-orange-ink`} title={`Google ranks ${p.swappedUrl} for this page’s keyword`}>
                ⚠ Swapped
              </span>
            )}
          </span>
          {kw && <span className="truncate font-mono text-[11px] text-vv-purple-deep" title={kw}>{kw}</span>}
          <span className="flex items-center gap-2" title={`Hotspots: ${hs} of 4 filled (title, meta, H1, URL)`}>
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-vv-lavender-50">
              <span className={`block h-full rounded-full ${hs === 4 ? 'bg-vv-green' : 'bg-vv-purple'}`} style={{ width: `${(hs / 4) * 100}%` }} />
            </span>
            <span className="text-[10.5px] text-vv-muted tabular-nums">{hs}/4</span>
          </span>
          {open === p.id && (
            <div className="flex flex-col gap-2 border-0 border-t border-solid border-vv-line pt-2">
              {!isHome && (
                <Select
                  label={`Move ${p.name} under`}
                  className="w-full rounded-full border border-solid border-vv-field-line bg-vv-surface px-3 py-1 font-body text-[13px] font-bold text-vv-ink"
                  value={p.parentId && p.parentId !== home?.id ? p.parentId : ''}
                  disabled={moves.pending}
                  onChange={(v) => move(p.id, v || null)}
                  options={[{ value: '', label: 'Main page (top level)' }, ...s.pages.filter((x) => !inside(p.id).has(x.id) && x.type !== 'home').map((x) => ({ value: x.id, label: `Under ${x.code ?? ''} ${x.name}` }))]}
                />
              )}
              <Link to={`/clients/${siteId}/strategy/pages`} className="text-[12px] font-semibold text-vv-purple-deep">
                Edit hotspots ›
              </Link>
            </div>
          )}
        </div>
        {childrenOf(p.id).length > 0 && !isHome && <div className="ml-3 flex flex-col gap-2 border-0 border-l-2 border-solid border-vv-lavender pl-2.5">{childrenOf(p.id).map((k) => box(k))}</div>}
      </div>
    )
  }

  const COL = "relative flex w-[244px] flex-none flex-col gap-2 before:absolute before:-top-4 before:left-1/2 before:h-4 before:w-0.5 before:bg-vv-lavender before:content-['']"

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-[22px] border border-solid border-vv-line bg-vv-surface bg-[radial-gradient(circle,var(--vv-field-line)_1px,transparent_1.3px)] bg-[length:20px_20px]">
        <div className="box-border w-max min-w-full px-6 pb-8 pt-6">
          {home && (
            <>
              <div className="w-[260px]">{box(home, true)}</div>
              <div className="ml-[129px] h-5 w-0.5 bg-vv-lavender" />
            </>
          )}
          <div className={`flex items-start gap-4 pt-4 ${home ? 'border-0 border-t-2 border-solid border-vv-lavender' : ''}`}>
            {columns.map((p) => (
              <div key={p.id} className={COL}>
                {box(p, true)}
              </div>
            ))}
            {/* While dragging a sub-page: drop here to make it a main page. */}
            {dragged && dragged.parentId && dragged.parentId !== home?.id && (
              <div
                {...dropProps(null, '__top')}
                className={`flex min-h-[86px] w-[200px] flex-none items-center justify-center rounded-[14px] border-2 border-dashed px-3 text-center text-[13px] font-semibold ${overId === '__top' ? 'border-vv-purple bg-vv-lavender-50 text-vv-purple-deep' : 'border-vv-field-line text-vv-body'}`}
              >
                Drop here for a main page
              </div>
            )}
            {untyped.length > 0 && (
              <div className="flex w-[244px] flex-none flex-col gap-2 rounded-[16px] border-[1.5px] border-dashed border-vv-field-line p-2.5">
                <span className="flex items-baseline justify-between text-[13px] font-bold text-vv-orange-ink">
                  No type yet <span className="font-normal text-vv-muted">{untyped.length}</span>
                </span>
                <span className="text-[12px] text-vv-body">Set a type on Sitemap + hotspots to give these a column.</span>
                {untyped.map((p) => box(p, true))}
              </div>
            )}
          </div>
          {s.pages.length === 0 && <p className="m-0 text-[14px] text-vv-body">No pages yet. Pages come from the keyword clusters or “+ Add page”.</p>}
        </div>
      </div>
      <p className="m-0 flex flex-wrap items-center gap-x-2 text-[12px] text-vv-body">
        {moves.pending ? (
          <>
            <Spinner /> Moving…
          </>
        ) : (
          'Drag a page onto another to move it under it · click a page for options · edge colour = type: '
        )}
        {!moves.pending && (
          <>
            <Legend edge="bg-vv-pink-ink" label="Service" />
            <Legend edge="bg-vv-green-ink" label="Location" />
            <Legend edge="bg-vv-muted" label="Supporting" />
          </>
        )}
      </p>
      {moves.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(moves.error, 'Couldn’t move the page.')}</p>}
    </div>
  )
}

function Legend({ edge, label }: { edge: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span aria-hidden="true" className={`inline-block h-3 w-1 rounded-sm ${edge}`} />
      {label}
    </span>
  )
}
