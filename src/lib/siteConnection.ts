// Connect site: what the connection's status is, and how it's said. Shared by the server and the page.
// Connected = a check-in signed with the current key in the last 48 hours. Anyone can send a bad check-in with a site's
// address, so a refused one never turns Connected off: it's only an extra line there.
import type { ConnectionState, SiteConnection, SiteData } from '../types/seo.js'

export const SILENT_MS = 48 * 3_600_000

type Facts = Pick<SiteConnection, 'ready' | 'hasKey' | 'moved' | 'opens' | 'version' | 'keyMadeAt' | 'lastCheckinAt' | 'refusedAt'>

export function connectionState(c: Facts, now: number): ConnectionState {
  if (!c.ready) return 'setup'
  if (!c.hasKey) return c.version > 0 ? 'disconnected' : 'no_key'
  if (c.moved) return 'moved'
  if (!c.opens) return 'locked'
  const last = c.lastCheckinAt ? Date.parse(c.lastCheckinAt) : null
  // A check-in from before this key was made doesn't count: that key is dead.
  if (last === null || last < Date.parse(c.keyMadeAt ?? '')) return c.refusedAt ? 'refused' : 'waiting'
  return now - last <= SILENT_MS ? 'connected' : 'silent'
}

const REFUSED: Record<NonNullable<SiteConnection['refusedReason']>, string> = {
  wrong_key: 'wrong key',
  bad_time: 'its time was more than 10 minutes off',
  bad_body: 'it couldn’t be read, or was for another site',
}

/** A refused check-in that came after the last good one (older ones are over with). */
export function openRefusal(c: Pick<SiteConnection, 'refusedAt' | 'refusedReason' | 'lastCheckinAt'>): { at: string; why: string } | null {
  if (!c.refusedAt || !c.refusedReason) return null
  if (c.lastCheckinAt && Date.parse(c.lastCheckinAt) > Date.parse(c.refusedAt)) return null
  return { at: c.refusedAt, why: REFUSED[c.refusedReason] }
}

const WHY: Record<ConnectionState, string> = {
  setup: 'SEO Hub isn’t set up for keys yet: VIBE_KEY_SECRET is missing or wrong on the server.',
  no_key: 'No key yet. Make one and paste it in WordPress.',
  disconnected: 'The key was removed here. What the site sent before is kept. Make a new key to connect again.',
  moved: 'The client’s site URL changed after the key was made. Make a new key for the new address.',
  locked: 'The stored key can’t be opened any more (VIBE_KEY_SECRET changed). Make a new key.',
  waiting: 'The key is made, but the site hasn’t checked in with it yet.',
  refused: 'The site’s check-in was refused, so it isn’t connected with this key yet.',
  silent: 'Nothing from the site in 48 hours. Check WordPress › Settings › Vibe SEO: its “Last sent” line says why.',
  connected: '',
}

/**
 * "Needs you": the site used to check in and hasn't for 48 hours. Not when the key was removed on purpose, and not when
 * SEO Hub itself isn't set up (that isn't the site's doing).
 */
export function stoppedCheckingIn(c: Pick<SiteConnection, 'lastCheckinAt'>, state: ConnectionState, now: number): boolean {
  if (!c.lastCheckinAt || state === 'connected' || state === 'disconnected' || state === 'no_key' || state === 'setup') return false
  return now - Date.parse(c.lastCheckinAt) > SILENT_MS
}

/** Connected, but there's no page list to show (or it's an old one): why. null = nothing to say. */
export function pageListNote(d: Pick<SiteData, 'state' | 'listAt' | 'seoPlugin'>): string | null {
  if (d.state !== 'connected') return null
  if (!d.seoPlugin) return d.listAt ? 'Connected, but the site has no SEO plugin on now (Yoast or Rank Math), so it stopped sending its pages. These are the last ones it sent.' : 'Connected, but the site has no SEO plugin on (Yoast or Rank Math), so it doesn’t send its pages.'
  return d.listAt ? null : 'Connected, but the site hasn’t sent its page list yet (Vibe SEO 1.3.0 sends it).'
}

/** Why it isn't connected, in plain words. */
export const whyNot = (state: ConnectionState): string => WHY[state]

/** "1 new · 2 changed" for the log. */
export function logText(l: SiteConnection['log'][number]): string {
  if (l.seen === null) return 'No page list sent'
  const parts = [l.added && `${l.added} new`, l.changed && `${l.changed} changed`, l.gone && `${l.gone} gone`].filter(Boolean)
  return (parts.length ? parts.join(' · ') : 'No page changes') + (l.cut ? ' · not the whole list' : '')
}
