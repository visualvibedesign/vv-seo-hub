// Client color: the small square next to a client's name. Picked on Client setup and saved in THIS browser only
// (localStorage, like Recent clients; no database). A client with no pick gets an automatic color from its site id.
import { useSyncExternalStore } from 'react'

/** Colors offered on Client setup. */
export const CLIENT_COLORS: { hex: string; label: string }[] = [
  { hex: '#7C5CE6', label: 'Purple' },
  { hex: '#4B33B5', label: 'Dark purple' },
  { hex: '#C9B8F2', label: 'Lavender' },
  { hex: '#E58BB5', label: 'Pink' },
  { hex: '#F2895B', label: 'Orange' },
  { hex: '#BAD657', label: 'Green' },
  { hex: '#4FB3A9', label: 'Teal' },
  { hex: '#8FA8E8', label: 'Blue' },
  { hex: '#AFAFAF', label: 'Gray' },
]

/** Automatic colors, in their original order (changing it would recolor every client without a pick). */
const AUTO = ['#7C5CE6', '#8FA8E8', '#F2895B', '#C9B8F2', '#AFAFAF', '#4FB3A9', '#BAD657', '#E58BB5']

const KEY = 'seo-hub:client-colors'
const EVENT = 'seo-hub:client-colors'
const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9A-Fa-f]{6}$/.test(s)

let cache: { raw: string | null; map: Record<string, string> } = { raw: null, map: {} }
function picks(): Record<string, string> {
  let raw: string | null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return cache.map
  }
  if (raw === cache.raw) return cache.map // same object while unchanged (useSyncExternalStore needs that)
  let map: Record<string, string> = {}
  try {
    const parsed = JSON.parse(raw ?? '{}') as Record<string, unknown>
    map = Object.fromEntries(Object.entries(parsed).filter((e): e is [string, string] => isHex(e[1])))
  } catch {
    /* broken value: start fresh */
  }
  cache = { raw, map }
  return map
}

/** Saves (or with null clears) a client's color in this browser. */
export function setClientColor(siteId: string, hex: string | null) {
  const next = { ...picks() }
  if (hex && isHex(hex)) next[siteId] = hex.toUpperCase()
  else delete next[siteId]
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    return
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => e.key === KEY && cb() // other tabs
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener('storage', onStorage)
  }
}

/** All picked colors (site id → hex); re-renders when one changes. */
export function useClientColors(): Record<string, string> {
  return useSyncExternalStore(subscribe, picks, () => cache.map)
}

/** The automatic color from the site id (same client = same color everywhere). */
export function autoColor(siteId: string): string {
  let h = 0
  for (const ch of siteId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return AUTO[h % AUTO.length]
}

/** The picked color, else the automatic one. */
export const clientColor = (siteId: string, picked: Record<string, string>) => picked[siteId] ?? autoColor(siteId)
