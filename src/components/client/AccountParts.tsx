import { useEffect, useId, useRef, useState } from 'react'
import { accountLinkProblem } from '../../lib/clientSetup'
import { BTN_GHOST, BTN_LINK, FIELD } from '../../lib/ui'

// Account list as a quick-access place (Overview + Add client wizard): "Open" goes to the client's own saved link,
// else the tool's main page. Links only, never usernames or passwords.

/** Opens in a new tab. No URL → a quiet "No link yet". */
export function OpenButton({ url, label }: { url: string | null; label: string }) {
  if (!url) return <span className="inline-flex min-h-9 items-center px-1 text-[12px] text-vv-muted">No link yet</span>
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${label} in a new tab`} className={`${BTN_GHOST} !min-h-9 !px-3.5 !text-[13px]`}>
      Open
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </svg>
    </a>
  )
}

/** "⋯" button → a small house-style menu (same look as ui/Select's list). Keyboard: ↑ ↓ move, Enter picks, Esc closes. */
export function RowMenu({ label, items }: { label: string; items: { key: string; text: string; onPick: () => void }[] }) {
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const close = (focus = true) => {
    setOpen(false)
    if (focus) btn.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  const pick = (i: number) => {
    close(false)
    items[i]?.onPick()
  }
  return (
    <span ref={wrap} className="relative inline-flex">
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => {
          setActive(0)
          setOpen((o) => !o)
        }}
        onKeyDown={(e) => {
          if (!open) {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive(0)
              setOpen(true)
            }
            return
          }
          if (e.key === 'Escape' || e.key === 'Tab') close(e.key === 'Escape')
          else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length)
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            pick(active)
          }
        }}
        className="inline-flex h-9 w-9 flex-none cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-vv-body hover:bg-vv-lavender-50 aria-expanded:bg-vv-lavender-100"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </button>
      {open && (
        <ul
          id={`${id}-menu`}
          role="menu"
          aria-label={label}
          className="absolute right-0 top-full z-[60] m-0 mt-1.5 box-border flex w-max min-w-[190px] list-none flex-col gap-0.5 rounded-[20px] border border-solid border-vv-line bg-vv-surface p-1.5 text-left font-body text-vv-ink shadow-[0_20px_40px_-18px_rgba(42,28,110,0.35)]"
        >
          {items.map((it, i) => (
            <li
              key={it.key}
              role="menuitem"
              id={`${id}-${i}`}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
              className={`flex min-h-10 cursor-pointer items-center rounded-xl px-3 py-2 text-sm font-semibold phone:min-h-11 ${i === active ? 'bg-vv-lavender-50' : ''}`}
            >
              {it.text}
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}

/** Paste field for the client's own link to a tool (opened from the row's ⋯ menu). Saves on Enter or Save; '' removes it (back to the main page). */
export function LinkEditor({ value, label, onSave, onClose, busy }: { value: string; label: string; onSave: (link: string) => void; onClose: () => void; busy?: boolean }) {
  const [draft, setDraft] = useState(value)
  const problem = accountLinkProblem(draft)
  const save = () => {
    if (problem) return
    if (draft.trim() !== value) onSave(draft.trim())
    onClose()
  }
  const setOpen = (o: boolean) => !o && onClose()
  return (
    <div className="flex w-full flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label={`This client’s ${label} link`}
          autoFocus
          className={`${FIELD} min-h-9 min-w-0 flex-1 py-1.5 text-[13px]`}
          value={draft}
          placeholder={`https://… this client’s page in ${label}`}
          inputMode="url"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              save()
            }
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        <button type="button" className={`${BTN_GHOST} min-h-9 px-3.5 text-[13px]`} disabled={!!problem || busy} onClick={save}>
          Save
        </button>
        <button type="button" className={`${BTN_LINK} text-[12px]`} onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
      {problem ? (
        <span className="text-[12px] font-semibold text-vv-red">{problem}</span>
      ) : (
        <span className="text-[12px] text-vv-muted">Leave empty to use the tool’s main page. Links only, never usernames or passwords.</span>
      )}
    </div>
  )
}
