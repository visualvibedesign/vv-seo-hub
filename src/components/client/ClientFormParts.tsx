// Client form pieces shared by the Add client wizard (AddClientPage) and Edit client (ClientFormPage):
// site id note, no-address note, the services editor (Home + S1–S3 + FAQ) and the areas editor.
// Logic (form state, checks, site id check) is in src/lib/clientForm.ts. No address field, on purpose.
import { duplicateServices, NAME_MAX, newKey, splitNames, type CategoryDraft, type FormState, type ServiceDraft, type SetField, type SiteState } from '../../lib/clientForm'
import { CATEGORY_CODES, CATEGORY_HINT, DEFAULT_FAQ_NAME } from '../../lib/clientSetup'
import { useEffect, useRef, useState } from 'react'
import { BTN_LIME, BTN_LINK, FIELD, LABEL } from '../../lib/ui'
import type { AreaStatus, CategoryCode } from '../../types/seo'
import { Spinner } from '../ui/Loading'
import Select from '../ui/Select'

/** Under the URL field: the site id (same as Vibe SEO and the agency hub), or why it's not OK. */
export function SiteIdNote({ site, idChanges }: { site: SiteState; idChanges?: boolean }) {
  return (
    <div className="flex flex-col gap-1 text-[13px] leading-snug" aria-live="polite">
      {site.busy && (
        <span className="flex items-center gap-2 text-vv-muted">
          <Spinner /> Working out the site id…
        </span>
      )}
      {!site.busy && site.check && (
        <span className="text-vv-body">
          Site id <code className="break-all font-mono text-[12px] text-vv-purple-ink">{site.check.siteId}</code> · the same id Vibe SEO and the agency hub use.
        </span>
      )}
      {!site.busy && site.check?.takenBy && (
        <span role="alert" className="font-semibold text-vv-red">
          {site.check.takenBy} already uses this site.
        </span>
      )}
      {!site.busy && site.error && <span className="font-semibold text-vv-red">{site.error}</span>}
      {!site.busy && !site.check && !site.error && <span className="text-vv-muted">The site id is worked out from this, the same id Vibe SEO and the agency hub use.</span>}
      {idChanges && (
        <span role="alert" className="font-semibold text-vv-orange-ink">
          Changing the site changes its site id, so this client’s links change too (and the plugin must send from the new URL).
        </span>
      )}
    </div>
  )
}

/** Dashed note: there's no address field on purpose. */
export function NoAddressNote() {
  return (
    <p className="m-0 rounded-2xl border-[1.5px] border-dashed border-vv-field-line bg-vv-lavender-50 px-4 py-3 text-[14px] text-vv-body">
      There’s no address field on purpose. Private addresses are never stored.
    </p>
  )
}

// ---- Services ---------------------------------------------------------------------------

/** Home + S1–S3 + FAQ, each with its services. */
export function ServicesEditor({ f, setF }: { f: FormState; setF: (change: (s: FormState) => FormState) => void }) {
  const dupes = duplicateServices(f)
  const updateCategory = (code: CategoryCode, change: (c: CategoryDraft) => CategoryDraft) =>
    setF((s) => ({ ...s, categories: s.categories.map((c) => (c.code === code ? change(c) : c)) }))
  const moveService = (key: string, from: CategoryCode, to: CategoryCode) =>
    setF((s) => {
      const svc = s.categories.find((c) => c.code === from)?.services.find((x) => x.key === key)
      if (!svc || from === to) return s
      return {
        ...s,
        categories: s.categories.map((c) =>
          c.code === from ? { ...c, services: c.services.filter((x) => x.key !== key) } : c.code === to ? { ...c, services: [...c.services, svc] } : c,
        ),
      }
    })

  // Drag a chip to another category (Angel, Dec 15), mouse or finger: pointer events, like the Site plan list.
  const [drag, setDrag] = useState<{ key: string; from: CategoryCode; name: string; x: number; y: number } | null>(null)
  const [over, setOver] = useState<CategoryCode | null>(null)
  const overRef = useRef<CategoryCode | null>(null)
  useEffect(() => {
    if (!drag) return
    const { key, from } = drag
    const prevSelect = document.body.style.userSelect
    document.body.style.userSelect = 'none'
    const set = (c: CategoryCode | null) => {
      overRef.current = c
      setOver(c)
    }
    const onMove = (e: PointerEvent) => {
      setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY } : d))
      const code = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-cat]')?.dataset.cat as CategoryCode | undefined
      set(code && code !== from ? code : null)
      if (e.clientY < 70) window.scrollBy(0, -12)
      else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 12)
    }
    const end = (drop: boolean) => {
      const to = overRef.current
      set(null)
      setDrag(null)
      if (drop && to) moveService(key, from, to)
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
  }, [drag?.key])

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 items-start gap-4 [@media(max-width:1199px)]:grid-cols-1">
        {f.categories.map((cat) => (
          <CategoryEditor
            key={cat.code}
            cat={cat}
            dupes={dupes}
            dropping={!!drag && drag.from !== cat.code}
            over={over === cat.code}
            onName={(name) => updateCategory(cat.code, (c) => ({ ...c, name }))}
            onServices={(services) => updateCategory(cat.code, (c) => ({ ...c, services }))}
            onPending={(pending) => updateCategory(cat.code, (c) => ({ ...c, pending }))}
            onMove={(key, to) => moveService(key, cat.code, to)}
            onDragStart={(s, e) => setDrag({ key: s.key, from: cat.code, name: s.name, x: e.clientX, y: e.clientY })}
          />
        ))}
      </div>
      <p className="m-0 text-xs text-vv-muted">Drag a service by ⋮⋮ to another category to move it · click a service to rename it.</p>
      {drag && (
        <div aria-hidden="true" className="pointer-events-none fixed z-50 flex flex-col rounded-[14px] border border-solid border-vv-purple bg-vv-surface px-3 py-2 text-[13px] shadow-[0_8px_24px_rgba(16,24,40,0.18)]" style={{ left: drag.x + 14, top: drag.y + 14 }}>
          <strong className="text-vv-ink">{drag.name || 'Service'}</strong>
          <span className={over ? 'text-vv-purple-deep' : 'text-vv-muted'}>{over ? `Move to ${over}` : 'Drop on another category'}</span>
        </div>
      )}
    </div>
  )
}

/** A category "name" that's really a list of services (commas, or very long). */
const looksLikeList = (name: string) => name.includes(',') || name.includes('\n') || name.length > 60

function CategoryEditor({
  cat,
  dupes,
  dropping,
  over,
  onName,
  onServices,
  onPending,
  onMove,
  onDragStart,
}: {
  cat: CategoryDraft
  dupes: Set<string>
  /** A service from another category is being dragged: this card can take it */
  dropping: boolean
  over: boolean
  onName: (name: string) => void
  onServices: (s: ServiceDraft[]) => void
  onPending: (text: string) => void
  onMove: (key: string, to: CategoryCode) => void
  onDragStart: (s: ServiceDraft, e: React.PointerEvent) => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  /** Add what's typed (or a pasted list): one per line or comma-separated, no repeats. */
  const add = (text: string) => {
    const names = splitNames(text, cat.services.map((s) => s.name))
    if (names.length) onServices([...cat.services, ...names.map((name) => ({ key: newKey(), name }))])
    onPending('')
  }
  // Typed the services into the name box? Offer to move them into the services list.
  const moveNameToServices = () => {
    const names = splitNames(cat.name, cat.services.map((s) => s.name))
    onServices([...cat.services, ...names.map((name) => ({ key: newKey(), name }))])
    onName('')
  }
  /** Leaving a renamed chip: an emptied one goes away. */
  const stopEditing = (key: string) => {
    setEditing(null)
    const s = cat.services.find((x) => x.key === key)
    if (s && !s.name.trim()) onServices(cat.services.filter((x) => x.key !== key))
  }
  const nameTooLong = cat.name.trim().length > NAME_MAX
  const label = cat.code === 'Home' ? 'Home category name' : cat.code === 'FAQ' ? 'Help pages category name' : `${cat.code} category name`
  const n = cat.services.length

  return (
    <div
      data-cat={cat.code}
      className={`flex min-w-0 flex-col gap-3 rounded-2xl border border-solid p-4 transition-colors ${over ? 'border-vv-purple bg-vv-lavender-50' : dropping ? 'border-dashed border-vv-field-line' : 'border-vv-line'}`}
    >
      {/* Code · name · count on one line; the hint shows under it only while the name is empty. */}
      <div className="flex items-center gap-3">
        <span className="w-12 flex-none font-display text-lg font-semibold text-vv-purple-deep">{cat.code}</span>
        <input
          aria-label={label}
          title={CATEGORY_HINT[cat.code]}
          className={`${FIELD} min-h-10 min-w-0 flex-1 py-2 font-semibold ${nameTooLong ? '!border-vv-error-line' : ''}`}
          value={cat.name}
          onChange={(e) => onName(e.target.value)}
          placeholder={cat.code === 'Home' ? 'The general term people search' : cat.code === 'FAQ' ? DEFAULT_FAQ_NAME : 'A short category name'}
          aria-invalid={nameTooLong}
        />
        <span className="flex-none text-xs text-vv-muted tabular-nums">
          {n} service{n === 1 ? '' : 's'}
        </span>
      </div>
      {!cat.name.trim() && <span className="-mt-1 pl-[60px] text-xs text-vv-muted phone:pl-0">{CATEGORY_HINT[cat.code]}</span>}
      {looksLikeList(cat.name) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] font-semibold text-vv-orange-ink">
          This looks like a list of services. The name is the category’s short name; services go in the list below.
          <button type="button" className={`${BTN_LINK} min-h-8 text-[13px] underline`} onClick={moveNameToServices}>
            Move them to {cat.code} services
          </button>
        </div>
      )}

      {n > 0 && (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {cat.services.map((s) => {
            const dupe = dupes.has(s.name.trim().toLowerCase())
            if (editing === s.key)
              return (
                <li
                  key={s.key}
                  className="flex w-full flex-wrap items-center gap-2 rounded-2xl bg-vv-lavender-50 p-2"
                  onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && stopEditing(s.key)}
                >
                  <input
                    autoFocus
                    aria-label={`Service name (${cat.code})`}
                    className={`${FIELD} min-h-9 min-w-[160px] flex-1 py-1.5 ${dupe ? '!border-vv-error-line' : ''}`}
                    value={s.name}
                    onChange={(e) => onServices(cat.services.map((x) => (x.key === s.key ? { ...x, name: e.target.value } : x)))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') {
                        e.preventDefault()
                        stopEditing(s.key)
                      }
                    }}
                  />
                  <Select<CategoryCode>
                    label={`Move ${s.name || 'service'} to`}
                    value={cat.code}
                    onChange={(to) => to !== cat.code && onMove(s.key, to)}
                    options={CATEGORY_CODES.map((c) => ({ value: c, label: c === cat.code ? c : `Move to ${c}` }))}
                    wrapClassName="w-[96px] flex-none"
                    className="min-h-9 w-full rounded-2xl border-[1.5px] border-solid border-vv-field-line bg-vv-field px-3 font-body text-sm font-semibold text-vv-ink"
                  />
                  <button type="button" className={`${BTN_LINK} min-h-9 text-[13px]`} onClick={() => stopEditing(s.key)}>
                    Done
                  </button>
                </li>
              )
            return (
              <li
                key={s.key}
                className={`flex max-w-full items-center rounded-full border border-solid bg-vv-lavender-50 text-[14px] ${dupe ? 'border-vv-error-line' : 'border-vv-line'}`}
                title={dupe ? 'Listed twice' : undefined}
              >
                <button
                  type="button"
                  aria-label={`Drag ${s.name} to another category`}
                  title="Drag to another category"
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return
                    e.preventDefault()
                    onDragStart(s, e)
                  }}
                  className="flex h-9 w-6 flex-none cursor-grab touch-none items-center justify-center rounded-l-full border-0 bg-transparent pl-1.5 text-[13px] leading-none text-vv-muted hover:text-vv-ink active:cursor-grabbing"
                >
                  ⋮⋮
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(s.key)}
                  title="Rename, or move to another category"
                  className={`min-h-9 min-w-0 cursor-text truncate border-0 bg-transparent px-1.5 font-body text-[14px] ${dupe ? 'text-vv-red' : 'text-vv-ink'}`}
                >
                  {s.name || <em className="text-vv-muted">unnamed</em>}
                </button>
                <button
                  type="button"
                  className="mr-1 inline-flex h-7 w-7 flex-none items-center justify-center rounded-full border-0 bg-transparent text-[12px] text-vv-muted hover:bg-vv-surface hover:text-vv-red"
                  aria-label={`Remove ${s.name || 'service'}`}
                  title={s.id ? 'Remove (keywords on it become “no service”)' : 'Remove'}
                  onClick={() => onServices(cat.services.filter((x) => x.key !== s.key))}
                >
                  ✕
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {cat.services.some((s) => dupes.has(s.name.trim().toLowerCase())) && <span className="text-xs font-semibold text-vv-red">A service in red is listed twice.</span>}

      {/* Add inline (Angel, Dec 15: was a popup): type + Enter, or paste a list. What's typed but not added yet is
          kept in `pending` and still added on save. */}
      {cat.code !== 'FAQ' && (
        <div className="flex items-center gap-2">
          <input
            aria-label={`Add ${cat.code} services`}
            className={`${FIELD} min-h-10 min-w-0 flex-1 py-2`}
            value={cat.pending}
            placeholder={n ? `+ Add more ${cat.code} services (Enter, or paste a list)` : cat.code === 'Home' ? '+ The main service, as people search it' : `+ Add ${cat.code} services (Enter, or paste a list)`}
            onChange={(e) => onPending(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add(cat.pending)
              }
            }}
            onPaste={(e) => {
              // A text box drops line breaks: a pasted list is split and added right away.
              const text = e.clipboardData.getData('text')
              if (/[\n,;]/.test(text)) {
                e.preventDefault()
                add(`${cat.pending}\n${text}`)
              }
            }}
          />
          {cat.pending.trim() && (
            <button type="button" className={`${BTN_LIME} !min-h-10 !px-4`} onClick={() => add(cat.pending)}>
              Add
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ---- Areas ------------------------------------------------------------------------------

/** A1 (main area, required) + A2/A3 (or N/A). */
export function AreasEditor({ f, set }: { f: FormState; set: SetField }) {
  return (
    <div className="flex flex-col gap-3">
      {f.areas.map((a) => (
        <div key={a.code} className="grid grid-cols-[48px_minmax(0,1fr)_120px_96px] items-center gap-3 phone:grid-cols-[30px_minmax(0,1fr)_70px_62px] phone:gap-2">
          <span className="font-display text-lg font-semibold text-vv-purple-deep phone:text-base">{a.code}</span>
          <label className={LABEL}>
            <span className="sr-only">{a.code} name</span>
            <input
              className={FIELD}
              value={a.name}
              disabled={a.status === 'n_a'}
              onChange={(e) => set('areas', f.areas.map((x) => (x.code === a.code ? { ...x, name: e.target.value } : x)))}
              placeholder={a.status === 'n_a' ? 'N/A' : a.code === 'A1' ? 'Main city or area' : 'City or area'}
            />
          </label>
          <label className={LABEL}>
            <span className="sr-only">{a.code} state</span>
            <input
              className={FIELD}
              value={a.state}
              disabled={a.status === 'n_a'}
              onChange={(e) => set('areas', f.areas.map((x) => (x.code === a.code ? { ...x, state: e.target.value } : x)))}
              placeholder="ST"
            />
          </label>
          {a.code === 'A1' ? (
            <span className="text-xs font-semibold text-vv-muted">Main area</span>
          ) : (
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-vv-purple"
                checked={a.status === 'n_a'}
                onChange={(e) =>
                  set('areas', f.areas.map((x) => (x.code === a.code ? { ...x, status: (e.target.checked ? 'n_a' : 'active') as AreaStatus } : x)))
                }
              />
              N/A
            </label>
          )}
        </div>
      ))}
    </div>
  )
}
