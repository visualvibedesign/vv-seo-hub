// API route: /api/clients/:action  (phase 1, step 3). Signed-in only.
//   GET  /api/clients/list                          -> { clients: ClientSummary[] }
//   GET  /api/clients/get?site=<site id>            -> { client: ClientDetail, via: live | staging | moved }
//   GET  /api/clients/site-id?url=…&current=<id>    -> SiteIdCheck (live check on the form)
//   POST /api/clients/add     { name, siteUrl, city, state } -> { siteId }  (Add client: the rest is filled in on Client setup)
//   POST /api/clients/save    { siteId?, client }   -> { siteId }   (add when siteId is missing)
//   POST /api/clients/account { siteId, account }   -> { account }  (one checklist row)
//   POST /api/clients/bulk-preview { rows }         -> { rows: BulkClientCheck[] }  (nothing saved)
//   POST /api/clients/bulk-add     { rows }         -> { added, skipped, industriesAdded, rows, failed }
//   GET  /api/clients/delete-check?site=<site id>   -> ClientDeleteCheck (counts; nothing deleted)
//   POST /api/clients/delete  { siteId, name }      -> { filesRemoved, filesLeft } (Archived clients only, exact name typed)
//   GET  /api/clients/connection?site=<site id>&kind=live|staging -> SiteConnection (status; never the key; live when left out)
//   GET  /api/clients/site-overview                 -> { sites: SiteOverviewRow[] }  (hub Overview)
//   GET  /api/clients/hub-overview?range=week|30d     -> HubOverview  (hub Overview: Search Console, Semrush, GBP, 6-week line)
//   GET  /api/clients/review-queue                  -> { items: ReviewQueueItem[] }  (hub Review queue; reads only)
//   GET  /api/clients/reports-overview?month=YYYY-MM-01 -> ReportsOverview  (hub Reports; last month when left out)
//   GET  /api/clients/site-data?site=<site id>&kind=live|staging -> SiteData  (Sitemap "Live now", Site check)
//   POST /api/clients/staging-set    { siteId, url }            -> { siteId, siteUrl } (the staging site)
//   GET  /api/clients/staging-check?site=<site id>              -> { siteUrl, pages, checkins }  (nothing changed)
//   POST /api/clients/staging-remove { siteId, address, clear } -> { ok }  (clear: deletes what it sent; else kept, hidden)
//   POST /api/clients/connection-key { siteId, version, kind? } -> { key, last4 }  (the only time the key is sent)
//   POST /api/clients/connection-off { siteId, version, kind? } -> SiteConnection  (removes the key, keeps the data)
import { DatabaseError } from '../../server/clients/supabase.js'
import { addClient, checkDeleteClient, checkSiteId, ClientInputError, deleteClient, getClient, listClients, saveAccount, saveClient } from '../../server/services/clientService.js'
import { addBulk, previewBulk } from '../../server/services/bulkClientService.js'
import { siteData, siteOverview } from '../../server/services/siteDataService.js'
import { hubOverview, hubRangeOf } from '../../server/services/hubOverviewService.js'
import { reportsOverview } from '../../server/services/reportService.js'
import { reviewQueue } from '../../server/services/autofillService.js'
import { checkRemoveStaging, removeStagingSite, setStagingSite } from '../../server/services/stagingService.js'
import { getSiteConnection, makeSiteKey, removeSiteKey, VibeInputError } from '../../server/services/vibeService.js'
import { requireSession } from '../../server/utils/auth.js'
import type { SiteKind } from '../../src/types/seo.js'
import { SiteUrlError } from '../../server/utils/siteId.js'
import { VibeConfigError } from '../../server/utils/vibeKey.js'

/** Left out = live; anything else that isn't one of the two is refused (never guessed). */
function kindOf(v: unknown): SiteKind {
  if (v === undefined || v === null || v === '') return 'live'
  if (v === 'live' || v === 'staging') return v
  throw new VibeInputError('That isn’t a site of this client.')
}

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } }

function actionOf(request: Request) {
  return new URL(request.url).pathname.split('/').filter(Boolean).pop() ?? ''
}

export async function GET(request: Request) {
  return handle(request, 'GET')
}

export async function POST(request: Request) {
  return handle(request, 'POST')
}

async function handle(request: Request, method: 'GET' | 'POST') {
  const denied = await requireSession(request)
  if (denied) return denied
  const action = actionOf(request)
  const params = new URL(request.url).searchParams
  try {
    if (method === 'GET' && action === 'list') {
      return Response.json({ clients: await listClients() })
    }
    if (method === 'GET' && action === 'get') {
      const client = await getClient(params.get('site') ?? '')
      return client ? Response.json(client) : Response.json({ error: 'not_found' }, { status: 404 })
    }
    if (method === 'GET' && action === 'site-id') {
      return Response.json(await checkSiteId(params.get('url') ?? '', params.get('current') ?? undefined))
    }
    if (method === 'POST' && action === 'add') return Response.json(await addClient(await request.json().catch(() => null)))
    if (method === 'POST' && action === 'save') {
      const body = (await request.json().catch(() => ({}))) as { siteId?: unknown; client?: unknown }
      const siteId = typeof body.siteId === 'string' && body.siteId ? body.siteId : undefined
      return Response.json(await saveClient(body.client, siteId))
    }
    if (method === 'GET' && action === 'delete-check') return Response.json(await checkDeleteClient(params.get('site') ?? ''))
    if (method === 'POST' && action === 'delete') {
      const body = (await request.json().catch(() => ({}))) as { siteId?: unknown; name?: unknown }
      return Response.json(await deleteClient(String(body.siteId ?? ''), body.name))
    }
    if (method === 'POST' && action === 'bulk-preview') {
      return Response.json({ rows: await previewBulk(await request.json().catch(() => null)) })
    }
    if (method === 'POST' && action === 'bulk-add') {
      return Response.json(await addBulk(await request.json().catch(() => null)))
    }
    if (method === 'POST' && action === 'account') {
      const body = (await request.json().catch(() => ({}))) as { siteId?: unknown; account?: unknown }
      return Response.json({ account: await saveAccount(String(body.siteId ?? ''), body.account) })
    }
    if (method === 'GET' && action === 'connection') return Response.json(await getSiteConnection(params.get('site') ?? '', kindOf(params.get('kind'))), NO_STORE)
    if (method === 'GET' && action === 'site-overview') return Response.json({ sites: await siteOverview() }, NO_STORE)
    if (method === 'GET' && action === 'hub-overview') return Response.json(await hubOverview(hubRangeOf(params.get('range'))), NO_STORE)
    if (method === 'GET' && action === 'review-queue') return Response.json({ items: await reviewQueue() }, NO_STORE)
    if (method === 'GET' && action === 'reports-overview') return Response.json(await reportsOverview(params.get('month')), NO_STORE)
    if (method === 'GET' && action === 'site-data') return Response.json(await siteData(params.get('site') ?? '', kindOf(params.get('kind'))), NO_STORE)
    if (method === 'GET' && action === 'staging-check') return Response.json(await checkRemoveStaging(params.get('site') ?? ''), NO_STORE)
    if (method === 'POST' && action === 'staging-set') {
      const body = ((await request.json().catch(() => null)) ?? {}) as { siteId?: unknown; url?: unknown }
      if (typeof body.siteId !== 'string' || typeof body.url !== 'string' || body.url.length > 300) return Response.json({ error: 'invalid', detail: 'Type the staging site’s home URL.' }, { status: 400 })
      return Response.json(await setStagingSite(body.siteId, body.url), NO_STORE)
    }
    if (method === 'POST' && action === 'staging-remove') {
      const body = ((await request.json().catch(() => null)) ?? {}) as { siteId?: unknown; address?: unknown; clear?: unknown }
      if (typeof body.siteId !== 'string' || typeof body.address !== 'string' || typeof body.clear !== 'boolean') return Response.json({ error: 'invalid', detail: 'Reload the page and try again.' }, { status: 400 })
      await removeStagingSite(body.siteId, body.address, body.clear)
      return Response.json({ ok: true }, NO_STORE)
    }
    if (method === 'POST' && (action === 'connection-key' || action === 'connection-off')) {
      const body = ((await request.json().catch(() => null)) ?? {}) as { siteId?: unknown; version?: unknown; kind?: unknown }
      const kind = kindOf(body.kind)
      if (typeof body.siteId !== 'string' || !Number.isInteger(body.version)) return Response.json({ error: 'invalid', detail: 'Reload the page and try again.' }, { status: 400 })
      if (action === 'connection-key') return Response.json(await makeSiteKey(body.siteId, body.version as number, kind), NO_STORE)
      await removeSiteKey(body.siteId, body.version as number, kind)
      return Response.json(await getSiteConnection(body.siteId, kind), NO_STORE)
    }
    return Response.json({ error: 'Not found' }, { status: 404 })
  } catch (err) {
    if (err instanceof ClientInputError || err instanceof SiteUrlError || err instanceof VibeInputError) {
      return Response.json({ error: 'invalid', detail: err.message }, { status: 400 })
    }
    if (err instanceof VibeConfigError) return Response.json({ error: 'not_configured', detail: err.message }, { status: 500 })
    if (err instanceof DatabaseError) {
      return Response.json({ error: 'database', detail: err.message }, { status: 500 })
    }
    throw err
  }
}
