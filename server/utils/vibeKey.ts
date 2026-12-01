// The per-site SEO Hub key (Vibe SEO check-ins). Checking a signature needs the real key, so it is stored ENCRYPTED
// (AES-256-GCM), not hashed. Env: VIBE_KEY_SECRET = 32 random bytes in base64, server only. If that secret changes or
// is lost, every site needs a new key. Keys are never logged and never sent back after the one time they are shown.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export class VibeConfigError extends Error {}

function secret(): Buffer {
  const raw = (process.env.VIBE_KEY_SECRET ?? '').trim()
  const key = Buffer.from(raw, 'base64')
  if (key.length !== 32 || key.toString('base64') !== raw) throw new VibeConfigError('VIBE_KEY_SECRET is not set up (32 random bytes in base64).')
  return key
}

/** Is VIBE_KEY_SECRET set up? (Never says what it is.) */
export function keySecretReady(): boolean {
  try {
    secret()
    return true
  } catch {
    return false
  }
}

/** A new key: "vvsh_" + 32 random bytes. */
export const newSiteKey = () => `vvsh_${randomBytes(32).toString('base64url')}`

/** What a stored key belongs to: moved to another client, site or version, it can't be opened. */
export type KeyOwner = { clientId: string; siteId: string; version: number }
const owner = (o: KeyOwner) => Buffer.from(`vibe-key|${o.clientId}|${o.siteId}|${o.version}`, 'utf8')

export function encryptSiteKey(key: string, o: KeyOwner): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', secret(), iv, { authTagLength: 16 })
  c.setAAD(owner(o))
  const data = Buffer.concat([c.update(key, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64url')).join('.')
}

/** null = it can't be opened (changed, moved, or made with another VIBE_KEY_SECRET). */
export function decryptSiteKey(stored: string, o: KeyOwner): string | null {
  const key = secret()
  try {
    const [iv, tag, data] = stored.split('.').map((x) => Buffer.from(x, 'base64url'))
    const d = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
    d.setAAD(owner(o))
    d.setAuthTag(tag)
    return Buffer.concat([d.update(data), d.final()]).toString('utf8')
  } catch {
    return null
  }
}
