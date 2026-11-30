// Vibe SEO ↔ SEO Hub: receives each site's signed check-in (POST /api/vibe/checkin) and holds its key. Read-only: the
// site only talks to us, nothing is sent back to change it. The signature is the lock (no login cookie):
//   X-Vibe-Site       the site's home URL → site id (siteIdFor, the same md5 the plugin makes)
//   X-Vibe-Time       unix seconds, within 10 minutes
//   X-Vibe-Signature  sha256=<hex HMAC-SHA256 of "<time>." + the raw body, keyed with that site's own SEO Hub key>
// Every refusal is the same 401 after the same work, so nobody can find out which sites exist. Nothing from the body, no
// key and no client is ever logged or sent back.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { db, must } from '../clients/supabase.js'
import { siteIdFor } from '../utils/siteId.js'
import { decryptSiteKey, encryptSiteKey, newSiteKey, VibeConfigError } from '../utils/vibeKey.js'
import { cleanCheckin } from './vibeCheckin.js'
import { clientRow } from './clientService.js'

export class VibeInputError extends Error {}

export const MAX_BODY = 1_000_000
const WINDOW_S = 600
const NOTE_EVERY_MS = 60_000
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

type SiteRow = { client_id: string; site_id: string; key_cipher: string | null; key_version: number }
type Refusal = 'wrong_key' | 'bad_time' | 'bad_body'

/** "A check-in was refused": at most once a minute, time + reason only. Runs for unknown sites too (0 rows). */
async function noteRefusal(siteId: string, reason: Refusal) {
  const now = new Date()
  await db().from('seo_sites').update({ refused_at: now.toISOString(), refused_reason: reason }).eq('site_id', siteId).or(`refused_at.is.null,refused_at.lt.${new Date(now.getTime() - NOTE_EVERY_MS).toISOString()}`)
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
    db().from('seo_sites').select('client_id, site_id, key_cipher, key_version').eq('site_id', siteId).maybeSingle(),
    db().from('seo_clients').select('id, site_url').eq('site_id', siteId).maybeSingle(),
  ])
  const site = must(siteR, 'Loading the site') as SiteRow | null
  const client = must(clientR, 'Loading the client') as { id: string; site_url: string } | null
  // The key only counts for the site it was made for: a client whose URL changed needs a new one.
  const known = site && client && site.client_id === client.id && site.key_cipher ? site : null
  const key = known ? decryptSiteKey(known.key_cipher!, { clientId: known.client_id, siteId: known.site_id, version: known.key_version }) : null
  if (known && key === null) console.error('[vibe] a stored key can’t be opened (VIBE_KEY_SECRET changed?)')

  const want = createHmac('sha256', key ?? DUMMY_KEY).update(`${time}.`).update(raw).digest()
  const same = timingSafeEqual(want, Buffer.from(signature, 'hex'))
  if (!same || !known || !client || key === null) {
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

  const clean = cleanCheckin(sent as Record<string, unknown>, client.site_url)
  const result = must(
    await db().rpc('seo_apply_checkin', {
      p_client: known.client_id,
      p_key_version: known.key_version,
      p_time: Number(time),
      p_body_sha: createHash('sha256').update(raw).digest('hex'),
      p_site: clean.site,
      p_pages: clean.pages,
      p_cut: clean.cut,
    }),
    'Saving the check-in',
  ) as string
  if (result === 'saved' || result === 'duplicate') return reply({ ok: true })
  if (result === 'older') return reply({ error: 'older' }, 409)
  return refused() // the key was changed or removed while this one was on its way
}

// ---- The site's key (used by Connect site) --------------------------------------------------------------------

async function client(siteId: string) {
  const c = await clientRow(siteId)
  if (!c) throw new VibeInputError('That client doesn’t exist.')
  return c
}

/** Makes (or replaces) the client's key. The key is returned this once and only its encrypted form is kept. */
export async function makeSiteKey(siteId: string): Promise<{ key: string; last4: string }> {
  const c = await client(siteId)
  const old = must(await db().from('seo_sites').select('client_id, site_id, key_cipher, key_version').eq('client_id', c.id).maybeSingle(), 'Loading the site') as SiteRow | null
  const key = newSiteKey()
  const ver = (old?.key_version ?? 0) + 1
  const row = { site_id: c.site_id, key_cipher: encryptSiteKey(key, { clientId: c.id, siteId: c.site_id, version: ver }), key_last4: key.slice(-4), key_version: ver, key_made_at: new Date().toISOString(), refused_at: null, refused_reason: null }
  // Two people at once: only one key is saved, the other is told to look again (their key would never work).
  const res = old ? await db().from('seo_sites').update(row).eq('client_id', c.id).eq('key_version', old.key_version).select('client_id') : await db().from('seo_sites').insert({ client_id: c.id, ...row }).select('client_id')
  if (res.error && res.error.code === '23505') throw new VibeInputError('A key was just made for this site. Reload the page.')
  if (!(must(res, 'Saving the key') as unknown[]).length) throw new VibeInputError('A key was just made for this site. Reload the page.')
  return { key, last4: row.key_last4 }
}

/** Removes the key (check-ins stop working right away). What was received stays. */
export async function removeSiteKey(siteId: string): Promise<void> {
  const c = await client(siteId)
  must(await db().from('seo_sites').update({ key_cipher: null, key_last4: null }).eq('client_id', c.id), 'Removing the key')
}
