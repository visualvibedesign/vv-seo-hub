import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * Copied from Visual Vibe HQ (src/components/ui/Select.tsx), keep the two in step.
 * Dropdown in the house style (Angel, 2026-11-20): replaces the browser's own <select>, whose open
 * list is drawn by the system (grey box, blue highlight) and can't be styled. The closed button
 * keeps each page's own look (pass `className`); the open list is a white card with lavender
 * borders, rounded rows, a lavender highlight and a check on the picked item, in light and dark.
 *
 * - Keyboard like a select: ↑ ↓ Home End move, Enter / Space pick, Esc / Tab close, letters jump.
 * - The list is fixed to the screen and drawn on the page body (or the open popup), so cards with
 *   overflow or animated parents don't clip or shift it.
 *   It opens upward when there's no room below, never runs off the sides on phones, and closes
 *   when the page scrolls or resizes.
 * - ARIA combobox + listbox, so screen readers (and tests: getByRole('combobox', { name })) see it.
 * - SEO Hub additions (Dec 4, 2026; not in HQ yet): `disabled`, `autoFocus`, `title`, and per option
 *   `disabled` (skipped by keys and clicks) and `group` (a small heading over each run of the same group,
 *   like the browser's <optgroup>).
 */
export type SelectOption<T extends string = string> = { value: T; label: string; disabled?: boolean; group?: string }

const GAP = 6
const EDGE = 12
const MAX_H = 360

export default function Select<T extends string>(props: {
  value: T
  onChange: (v: T) => void
  options: SelectOption<T>[]
  /** Accessible name; also used when there's no visible label. */
  label: string
  /** Shown when `value` matches no option (e.g. "Pick a client…"). */
  placeholder?: string
  /** The closed button's look: size, radius, border, background, font. */
  className?: string
  /** Extra classes for the wrapper (width, flex). */
  wrapClassName?: string
  /** Shown before the text on the button (e.g. a filter icon). */
  icon?: React.ReactNode
  /** Button text instead of the picked option's label (e.g. "Filter" while nothing is picked). */
  buttonText?: string
  /** Can't be opened (e.g. while saving). */
  disabled?: boolean
  /** Focus the button when it first shows. */
  autoFocus?: boolean
  /** Hover text on the button. */
  title?: string
}) {
  const { value, onChange, options, label, placeholder, className = '', wrapClassName = '', icon, buttonText, disabled = false, autoFocus = false, title } = props
  const id = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxH: number } | null>(null)
  const [host, setHost] = useState<HTMLElement | null>(null)
  const typed = useRef({ text: '', at: 0 })

  const picked = options.findIndex((o) => o.value === value)
  const usable = (i: number) => !!options[i] && !options[i].disabled
  /** The nearest usable row from i, going in dir (1 down, -1 up); i itself if usable. */
  const nearest = (i: number, dir: 1 | -1) => {
    for (let j = i; j >= 0 && j < options.length; j += dir) if (usable(j)) return j
    return -1
  }

  useEffect(() => {
    if (autoFocus) btn.current?.focus()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount
  const shown = picked >= 0 ? options[picked].label : (placeholder ?? '')

  const place = () => {
    const el = btn.current
    if (!el) return
    // On laptops the whole app is zoomed (index.css, html { zoom: 0.875 }): the button's box comes
    // back in screen pixels but the list is placed in zoomed pixels, so convert.
    const z = Number(getComputedStyle(document.documentElement).zoom) || 1
    const r = el.getBoundingClientRect()
    const b = { left: r.left / z, right: r.right / z, top: r.top / z, bottom: r.bottom / z, width: r.width / z }
    const vw = window.innerWidth / z
    const vh = window.innerHeight / z
    const width = Math.min(Math.max(b.width, 200), vw - EDGE * 2)
    // Lined up with the button's left edge, or its right edge when that would run off the screen.
    const left = b.left + width <= vw - EDGE ? Math.max(b.left, EDGE) : Math.max(Math.min(b.right, vw - EDGE) - width, EDGE)
    const below = vh - b.bottom - GAP - EDGE
    const above = b.top - GAP - EDGE
    const up = below < Math.min(MAX_H, 200) && above > below
    setPos(up ? { left, width, bottom: vh - b.top + GAP, maxH: Math.min(MAX_H, above) } : { left, width, top: b.bottom + GAP, maxH: Math.min(MAX_H, below) })
    // On the page body, so a clipped or moved parent can't hide or shift it; inside an open popup
    // (<dialog>) so it shows above that popup.
    setHost(el.closest('dialog') ?? document.body)
  }

  const show = (at = picked >= 0 ? picked : Math.max(nearest(0, 1), 0)) => {
    if (disabled) return
    place()
    setActive(at)
    setOpen(true)
  }
  const hide = (focus = true) => {
    setOpen(false)
    if (focus) btn.current?.focus()
  }
  const choose = (i: number) => {
    const o = options[i]
    if (!o || o.disabled) return
    if (o.value !== value) onChange(o.value)
    hide()
  }

  // Close on a click outside, a scroll anywhere (except inside the list) or a resize.
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      const t = e.target as Node
      if (!btn.current?.contains(t) && !list.current?.contains(t)) hide(false)
    }
    const scroll = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) hide(false)
    }
    const resize = () => hide(false)
    document.addEventListener('pointerdown', outside, true)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', resize)
    }
  }, [open])

  // Keep the highlighted row in view.
  useLayoutEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const onKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1
    const move = (i: number, dir: 1 | -1) => {
      e.preventDefault()
      if (!open) return show()
      const j = nearest(Math.max(0, Math.min(last, i)), dir)
      if (j >= 0) setActive(j)
    }
    if (disabled) return
    switch (e.key) {
      case 'ArrowDown':
        return move(active + 1, 1)
      case 'ArrowUp':
        return move(active - 1, -1)
      case 'Home':
        return move(0, 1)
      case 'End':
        return move(last, -1)
      case 'Enter':
      case ' ':
        e.preventDefault()
        return open ? choose(active) : show()
      case 'Escape':
        if (open) {
          e.preventDefault()
          e.stopPropagation() // don't also close a dialog around it
          hide()
        }
        return
      case 'Tab':
        if (open) hide(false)
        return
    }
    // Type a letter or two to jump to the first match.
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const now = Date.now()
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now }
      const i = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text))
      if (i >= 0) {
        if (open) setActive(i)
        else onChange(options[i].value)
      }
    }
  }

  return (
    <span className={`relative inline-flex min-w-0 ${wrapClassName}`}>
      <button
        ref={btn}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        title={title}
        onClick={(e) => {
          e.preventDefault() // inside a <label>, don't let it fire a second click
          if (open) hide()
          else show()
        }}
        onKeyDown={onKey}
        className={`flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon}
          <span className={`min-w-0 truncate ${picked < 0 && !buttonText ? 'text-vv-muted' : ''}`}>{buttonText ?? shown}</span>
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`flex-none text-vv-purple-deep transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && pos && host && createPortal(
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
          className="fixed z-[60] m-0 box-border flex list-none flex-col gap-0.5 overflow-y-auto rounded-[20px] border border-solid border-vv-line bg-vv-surface p-1.5 text-left font-body text-vv-ink shadow-[0_20px_40px_-18px_rgba(42,28,110,0.35)]"
        >
          {options.flatMap((o, i) => {
            const sel = i === picked
            const head = o.group && o.group !== options[i - 1]?.group
            return [
              ...(head
                ? [
                    <li key={`group-${i}`} role="presentation" className="px-3 pb-0.5 pt-2 text-[11px] font-bold uppercase tracking-[0.06em] text-vv-muted first:pt-1">
                      {o.group}
                    </li>,
                  ]
                : []),
              <li
                key={o.value}
                id={`${id}-${i}`}
                data-i={i}
                role="option"
                aria-selected={sel}
                aria-disabled={o.disabled || undefined}
                onMouseEnter={() => !o.disabled && setActive(i)}
                onMouseDown={(e) => e.preventDefault()} // keep focus on the button
                onClick={(e) => {
                  e.preventDefault() // inside a <label>, don't re-open through it
                  e.stopPropagation()
                  choose(i)
                }}
                className={`flex min-h-10 items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm phone:min-h-11 ${o.disabled ? 'cursor-not-allowed font-semibold text-vv-muted opacity-60' : `cursor-pointer ${
                  sel ? 'bg-vv-lavender-100 font-bold text-vv-purple-ink dark:bg-vv-lavender-200' : i === active ? 'bg-vv-lavender-50 font-semibold' : 'font-semibold'
                }`} ${sel && i === active ? 'ring-1 ring-inset ring-vv-field-line' : ''}`}
              >
                <span className="min-w-0 break-words">{o.label}</span>
                {sel && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none text-vv-purple-deep">
                    <path d="M5 12.5 10 17l9-10" />
                  </svg>
                )}
              </li>,
            ]
          })}
        </ul>,
        host,
      )}
    </span>
  )
}
