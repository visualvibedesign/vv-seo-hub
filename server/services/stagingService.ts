// A client's staging site (migration 0026): its own address, key, pages and check-ins, next to the live site. It never
// has Google numbers and never counts in scores, reports or Needs you. Removing it keeps what it sent (hidden) unless
// Angel chooses to clear it.
import { siteIdFor, normalizeSiteUrl } from '../utils/siteId.js'
import { db, must } from '../clients/supabase.js'
import { clientRow, stagingOwner } from './clientService.js'
import { VibeInputError } from './vibeService.js'

type Row = { id: string; site_id: string; site_url: string }

async function client(siteId: string) {
  const c = await clientRow(siteId)
  if (!c) throw new VibeInputError('That client doesn’t exist.')
  return c
}

const inUse = async (clientId: string) => must(await db().from('seo_sites').select('id, site_id, site_url').eq('client_id', clientId).eq('kind', 'staging').is('removed_at', null).maybeSingle(), 'Loading the staging site') as Row | null

/** Adds the client's staging site. The same address again brings a removed one back, with what it had sent. */
export async function setStagingSite(siteId: string, url: string): Promise<{ siteId: string; siteUrl: string }> {
  const c = await client(siteId)
  const siteUrl = normalizeSiteUrl(url)
  const id = siteIdFor(siteUrl)
  if (id === c.site_id) throw new VibeInputError('That’s the live site’s address. The staging site needs its own.')
  const now = await inUse(c.id)
  if (now?.site_id === id) return { siteId: id, siteUrl: now.site_url }
  if (now) throw new VibeInputError('This client already has a staging site. Remove it first.')
  const owner = (await clientRow(id))?.name ?? (await stagingOwner(id))
  if (owner) throw new VibeInputError(`${owner} already uses this address.`)
  const before = must(await db().from('seo_sites').select('id').eq('client_id', c.id).eq('kind', 'staging').eq('site_id', id).not('removed_at', 'is', null).order('removed_at', { ascending: false }).limit(1), 'Loading the staging site') as { id: string }[]
  const res = before[0]
    ? await db().from('seo_sites').update({ removed_at: null, removed_why: null, site_url: siteUrl }).eq('id', before[0].id).select('id')
    : await db().from('seo_sites').insert({ client_id: c.id, kind: 'staging', site_id: id, site_url: siteUrl }).select('id')
  if (res.error?.code === '23505') throw new VibeInputError('A staging site with this address was just added. Reload the page.')
  must(res, 'Saving the staging site')
  return { siteId: id, siteUrl }
}

/** What removing would hide or clear (nothing changed). */
export async function checkRemoveStaging(siteId: string): Promise<{ siteUrl: string; pages: number; checkins: number }> {
  const s = await inUse((await client(siteId)).id)
  if (!s) throw new VibeInputError('This client has no staging site.')
  const [pages, checkins] = await Promise.all([
    db().from('seo_site_pages').select('wp_id', { count: 'exact', head: true }).eq('site', s.id),
    db().from('seo_site_checkins').select('id', { count: 'exact', head: true }).eq('site', s.id),
  ])
  must(pages, 'Counting its pages')
  must(checkins, 'Counting its check-ins')
  return { siteUrl: s.site_url, pages: pages.count ?? 0, checkins: checkins.count ?? 0 }
}

/** Removes the staging site `address` (its site id, so a page that is out of date can't remove another one). Its key
 *  stops working right away. clear = its pages and check-ins are deleted; otherwise they're kept, hidden. */
export async function removeStagingSite(siteId: string, address: string, clear: boolean): Promise<void> {
  const s = await inUse((await client(siteId)).id)
  if (!s || s.site_id !== address) throw new VibeInputError('The staging site was changed while this page was open. Reload the page.')
  if (clear) must(await db().from('seo_sites').delete().eq('id', s.id).eq('kind', 'staging'), 'Clearing the staging site')
  else must(await db().from('seo_sites').update({ key_cipher: null, key_last4: null, refused_at: null, refused_reason: null, removed_at: 'now', removed_why: 'removed' }).eq('id', s.id).eq('kind', 'staging'), 'Removing the staging site')
}
