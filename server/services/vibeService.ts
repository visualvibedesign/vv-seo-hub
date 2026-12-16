// Vibe SEO ↔ SEO Hub: receives each site's signed check-in (POST /api/vibe/checkin) and holds its key. Read-only: the
// site only talks to us, nothing is sent back to change it. The signature is the lock (no login cookie):
//   X-Vibe-Site       the site's home URL → site id (siteIdFor, the same md5 the plugin makes): a client's live site or
//                     its staging site (migration 0026), each with its own key. An address that is both is refused.
//   X-Vibe-Time       unix seconds, within 10 minutes
//   X-Vibe-Signature  sha256=<hex HMAC-SHA256 of "<time>." + the raw body, keyed with that site's own SEO Hub key>
// Every refusal is the same 401 after the same work, so nobody can find out which sites exist. Nothing from the body, no
// key and no client is ever logged or sent back.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { db, must } from '../clients/supabase.js'
import { siteIdFor } from '../utils/siteId.js'
import { decryptSiteKey, encryptSiteKey, keySecretReady, newSiteKey, VibeConfigError } from '../utils/vibeKey.js'
import { cleanCheckin } from './vibeCheckin.js'
import { clientRow } from './clientService.js'
import { connectionState } from '../../src/lib/siteConnection.js'
import { agencyDay } from '../../src/lib/agencyTime.js'
import { weekStart } from '../../src/lib/hubOverview.js'
import type { SiteConnection, SiteKind } from '../../src/types/seo.js'

export class VibeInputError extends Error {}

export const MAX_BODY = 1_000_000
const WINDOW_S = 600
const NOTE_EVERY_MS = 60_000
const LOG_ROWS = 14
const DUMMY_KEY = randomBytes(32).toString('base64url')

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const refused = () => reply({ error: 'refused' }, 401)

/** The raw bytes, or null when there are more than MAX_BODY (stops reading there). */
async function rawBody(request: Request): Promise<Buffer | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return null
  if (!request.body) return Buffer.alloc(0)
  const parts: Uint8Array[] = []
  let size = 0
  const reader = request.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return Buffer.concat(parts)
    size += value.byteLength
    if (size > MAX_BODY) {
      await reader.cancel().catch(() => {})
      return null
    }
    parts.push(value)
  }
}

type SiteRow = { id: string; kind: SiteKind; client_id: string; site_id: string; site_url: string | null; key_cipher: string | null; key_version: number }
const SITE_COLS = 'id, kind, client_id, site_id, site_url, key_cipher, key_version'
type Refusal = 'wrong_key' | 'bad_time' | 'bad_body'

/** "A check-in was refused": at most once a minute, time + reason only. Runs for unknown sites too (0 rows). */
async function noteRefusal(siteId: string, reason: Refusal) {
  const now = new Date()
  await db().from('seo_sites').update({ refused_at: now.toISOString(), refused_reason: reason }).eq('site_id', siteId).is('removed_at', null).or(`refused_at.is.null,refused_at.lt.${new Date(now.getTime() - NOTE_EVERY_MS).toISOString()}`)
}

/** POST /api/vibe/checkin. Never throws: a problem on our side is a plain 500. */
export async function receiveCheckin(request: Request): Promise<Response> {
  try {
    return await receive(request)
  } catch (err) {
    // The kind of problem only: a database message could quote what was sent.
    console.error(`[vibe] check-in failed: ${err instanceof VibeConfigError ? 'VIBE_KEY_SECRET is not set up' : err instanceof Error ? err.name : 'error'}`)
    return reply({ error: 'server' }, 500)
  }
}

async function receive(request: Request): Promise<Response> {
  const home = request.headers.get('x-vibe-site') ?? ''
  const time = request.headers.get('x-vibe-time') ?? ''
  const signature = /^sha256=([0-9a-f]{64})$/.exec(request.headers.get('x-vibe-signature') ?? '')?.[1]
  const raw = await rawBody(request)
  if (raw === null) return reply({ error: 'too_big' }, 413)
  if (!signature || !/^\d{1,11}$/.test(time) || home.length > 300 || !/^https?:\/\/[^\s/]+/i.test(home)) return refused()

  const siteId = siteIdFor(home)
  const [siteR, clientR] = await Promise.all([
    db().from('seo_sites').select(SITE_COLS).eq('site_id', siteId).is('removed_at', null).maybeSingle(),
    db().from('seo_clients').select('id, site_url').eq('site_id', siteId).maybeSingle(),
  ])
  const site = must(siteR, 'Loading the site') as SiteRow | null
  const client = must(clientR, 'Loading the client') as { id: string; site_url: string } | null
  // The key only counts for the site it was made for: a client whose URL changed needs a new one. A staging site's
  // address can't also be a client's live address.
  const homeUrl = !site ? null : site.kind === 'staging' ? (client ? null : site.site_url) : site.client_id === client?.id ? client.site_url : null
  const known = site?.key_cipher && homeUrl ? site : null
  const key = known ? decryptSiteKey(known.key_cipher!, { clientId: known.client_id, siteId: known.site_id, version: known.key_version }) : null
  if (known && key === null) console.error('[vibe] a stored key can’t be opened (VIBE_KEY_SECRET changed?)')

  const want = createHmac('sha256', key ?? DUMMY_KEY).update(`${time}.`).update(raw).digest()
  const same = timingSafeEqual(want, Buffer.from(signature, 'hex'))
  if (!same || !known || !homeUrl || key === null) {
    await noteRefusal(siteId, 'wrong_key')
    return refused()
  }
  if (Math.abs(Date.now() / 1000 - Number(time)) > WINDOW_S) {
    await noteRefusal(siteId, 'bad_time')
    return refused()
  }

  // Only now is the body read. Invalid UTF-8 or JSON, or another site's id: refused, nothing saved.
  let body: unknown
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw))
  } catch {
    body = null
  }
  const sent = (body as { site?: unknown } | null)?.site
  if (typeof sent !== 'object' || sent === null || Array.isArray(sent) || (sent as { id?: unknown }).id !== siteId) {
    await noteRefusal(siteId, 'bad_body')
    return reply({ error: 'bad_body' }, 400)
  }

  const clean = cleanCheckin(sent as Record<string, unknown>, homeUrl)
  const result = must(
    await db().rpc('seo_apply_site_checkin', {
      p_site_row: known.id,
      p_key_version: known.key_version,
      p_time: Number(time),
      p_body_sha: createHash('sha256').update(raw).digest('hex'),
      p_site: clean.site,
      p_pages: clean.pages,
      p_cut: clean.cut,
    }),
    'Saving the check-in',
  ) as string
  if (result === 'saved' && known.kind === 'live') await saveVisitWeek(known, clean.site.weekly as CleanWeekly)
  if (result === 'saved' || result === 'duplicate') return reply({ ok: true })
  if (result === 'older') return reply({ error: 'older' }, 409)
  return refused() // the key was changed or removed while this one was on its way
}

type CleanWeekly = { from: string | null; to: string | null; visitors: [number, number | null] | null; views: [number, number | null] | null } | null

/**
 * The hub Overview's 6-week line (migration 0031): this check-in's 7-day visitors, filed under its calendar week (agency
 * time); a later check-in in the same week replaces it. Never stops a check-in: before 0031 has run, it only logs.
 */
async function saveVisitWeek(site: SiteRow, weekly: CleanWeekly) {
  if (!weekly?.visitors && !weekly?.views) return
  const at = weekly.to ?? new Date().toISOString()
  const { error } = await db()
    .from('seo_site_visit_weeks')
    .upsert(
      { site: site.id, client_id: site.client_id, week_start: weekStart(agencyDay(at)), period_from: weekly.from, period_to: weekly.to, visitors: weekly.visitors?.[0] ?? null, views: weekly.views?.[0] ?? null, received_at: new Date().toISOString() },
      { onConflict: 'site,week_start' },
    )
  if (error) console.error('[vibe] weekly visitors not saved:', error.code ?? 'error') // no body, no client
}

// ---- The site's key (used by Connect site) --------------------------------------------------------------------

async function client(siteId: string) {
  const c = await clientRow(siteId)
  if (!c) throw new VibeInputError('That client doesn’t exist.')
  return c
}

const NO_STAGING = 'This client has no staging site. Add it in Client setup first.'

/** The client's live site, or its staging site in use (a removed one doesn't count). */
const siteQuery = (clientId: string, kind: SiteKind, cols: string) => db().from('seo_sites').select(cols).eq('client_id', clientId).eq('kind', kind).is('removed_at', null).maybeSingle()

const CHANGED = 'The key was changed while this page was open. Reload the page.'

export type ConnectionRow = SiteRow & { key_last4: string | null; key_made_at: string | null; last_checkin_at: string | null; refused_at: string | null; refused_reason: Refusal | null; vvda_version: string | null; vseo_version: string | null; seo_plugin: string | null }
type LogRow = { id: string; received_at: string; pages_seen: number | null; pages_new: number; pages_changed: number; pages_gone: number; pages_cut: boolean }

/** What the status is worked out from. `siteId` = the client's site id now. */
export function connectionFacts(s: ConnectionRow | null, siteId: string) {
  const ready = keySecretReady()
  return {
    ready,
    hasKey: Boolean(s?.key_cipher),
    moved: Boolean(s && s.site_id !== siteId),
    opens: !(ready && s?.key_cipher) || decryptSiteKey(s.key_cipher, { clientId: s.client_id, siteId: s.site_id, version: s.key_version }) !== null,
    version: s?.key_version ?? 0,
    keyMadeAt: s?.key_made_at ?? null,
    lastCheckinAt: s?.last_checkin_at ?? null,
    refusedAt: s?.refused_at ?? null,
    refusedReason: s?.refused_reason ?? null,
  }
}

/** The client's connection for Connect site: never the key or its encrypted form, only its last 4 characters. */
export async function getSiteConnection(siteId: string, kind: SiteKind = 'live'): Promise<SiteConnection> {
  const c = await client(siteId)
  const s = must(await siteQuery(c.id, kind, `${SITE_COLS}, key_last4, key_made_at, last_checkin_at, refused_at, refused_reason, vvda_version, vseo_version, seo_plugin`), 'Loading the connection') as unknown as ConnectionRow | null
  if (kind === 'staging' && !s) throw new VibeInputError(NO_STAGING)
  const log = s
    ? (must(await db().from('seo_site_checkins').select('id, received_at, pages_seen, pages_new, pages_changed, pages_gone, pages_cut').eq('site', s.id).order('received_at', { ascending: false }).order('sent_at', { ascending: false }).limit(LOG_ROWS), 'Loading the check-in log') as LogRow[])
    : []
  const facts = connectionFacts(s, kind === 'live' ? c.site_id : s!.site_id)
  return {
    kind,
    siteUrl: kind === 'live' ? c.site_url : s!.site_url!,
    ...facts,
    state: connectionState(facts, Date.now()),
    last4: s?.key_last4 ?? null,
    vibeSeo: s?.vseo_version ?? null,
    vibeAdmin: s?.vvda_version ?? null,
    seoPlugin: s?.seo_plugin ?? null,
    log: log.map((l) => ({ id: l.id, at: l.received_at, seen: l.pages_seen, added: l.pages_new, changed: l.pages_changed, gone: l.pages_gone, cut: l.pages_cut })),
  }
}

/**
 * Makes (or replaces) the client's key. The key is returned this once and only its encrypted form is kept.
 * `seen` = the key version the page showed: if someone changed the key since, nothing is replaced.
 */
export async function makeSiteKey(siteId: string, seen?: number, kind: SiteKind = 'live'): Promise<{ key: string; last4: string }> {
  const c = await client(siteId)
  const old = must(await siteQuery(c.id, kind, SITE_COLS), 'Loading the site') as unknown as SiteRow | null
  if (kind === 'staging' && !old) throw new VibeInputError(NO_STAGING)
  const address = kind === 'live' ? c.site_id : old!.site_id
  const key = newSiteKey()
  if (seen !== undefined && seen !== (old?.key_version ?? 0)) throw new VibeInputError(CHANGED)
  const ver = (old?.key_version ?? 0) + 1
  const row = { site_id: address, key_cipher: encryptSiteKey(key, { clientId: c.id, siteId: address, version: ver }), key_last4: key.slice(-4), key_version: ver, key_made_at: 'now', refused_at: null, refused_reason: null }
  // key_made_at 'now' = the database's clock, the same one that stamps last_checkin_at.
  // Two people at once: only one key is saved, the other is told to look again (their key would never work).
  const res = old ? await db().from('seo_sites').update(row).eq('id', old.id).eq('key_version', old.key_version).is('removed_at', null).select('client_id') : await db().from('seo_sites').insert({ client_id: c.id, ...row }).select('client_id')
  if (res.error && res.error.code === '23505') throw new VibeInputError('A key was just made for this site. Reload the page.')
  if (!(must(res, 'Saving the key') as unknown[]).length) throw new VibeInputError('A key was just made for this site. Reload the page.')
  return { key, last4: row.key_last4 }
}

/** Removes the key (check-ins stop working right away). What was received stays. */
export async function removeSiteKey(siteId: string, seen?: number, kind: SiteKind = 'live'): Promise<void> {
  const c = await client(siteId)
  let q = db().from('seo_sites').update({ key_cipher: null, key_last4: null, refused_at: null, refused_reason: null }).eq('client_id', c.id).eq('kind', kind).is('removed_at', null)
  if (seen !== undefined) q = q.eq('key_version', seen)
  const done = must(await q.select('client_id'), 'Removing the key') as unknown[]
  if (seen !== undefined && !done.length) throw new VibeInputError(CHANGED)
}
