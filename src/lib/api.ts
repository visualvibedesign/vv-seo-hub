// Every call from the browser to /api lives here (same pattern as HQ's src/lib/api.ts).
// The browser never talks to Supabase directly.
import type { AutofillDecision, AutofillRow, BulkClientCheck, BulkClientRow, ClientLink, ClientNote, Industry, NoteKind, NotesState, SamsGuidePlan, SheetApplyResult, SheetPlan, AiUsage, ClientDeleteCheck, GoogleLink, GoogleSetup, GoogleTestResult, MetricRange, MetricsOverview, MetricsSyncResult, PageDetail, PageTraffic, RankPlan, RankingsOverview, GbpInput, GbpSnapshot, LocalState, MapGrid, MapGridInput, BaselineSnapshot, BaselineSource, BaselineState, BaselineSummary, Report, ReportAction, ReportNotesEstimate, ReportNumbers, ReportsState, ReportsOverview, ReviewQueueItem, GbpScreenshotRead, ScreenshotEstimate, HotspotsInput, PagesBackfillPlan, PagesState, PageType, SiteStructure, CategoryCode, RedirectStatus, HotspotDraft, HotspotsEstimate, BrandKey, BrandScript, BriefVersion, PageBrief, SectionKey, SectionStatus, WorksheetKey, GbpCheckState, GbpFactorKey, GbpFactorStatus, GbpProfile, MapCompetitorInput, MapSearch, MapServiceCode, MapShotApproveRow, GbpCareState, CareEstimate, LinksState, SiteConnection, SiteData, SiteKind, SiteOverviewRow } from '../types/seo'
import type { AiTask } from './aiModels'
import type { VibeChatAnswer, VibeChatMessage, VibeSummaryEstimate, VibeSummaryState } from './vibeSummary'
import type { SearchSummaryEstimate, SearchSummaryState } from './searchSummary'
import type { AccountKind, AccountStatus, ClientAccount, ClientDetail, ClientInput, ClientSummary, ClusterPage, DeleteImportCheck, GuideState, ImportPayload, MatrixCellInput, MatrixState, Template, TemplateInput, ImportPreview, ImportRecord, KeywordItem, KeywordUpdateRequest, KeywordUpdateResult, SiteIdCheck } from '../types/seo'

import type { HubOverview, HubRange } from '../types/seo'
export class ApiError extends Error {
  status: number
  code: string
  detail?: string // plain-English explanation from the server, when it sends one
  constructor(status: number, code: string, detail?: string) {
    super(code)
    this.status = status
    this.code = code
    this.detail = detail
  }
}

export async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin', ...init })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; detail?: string }
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'error', data.detail)
  // Something was saved (approve, reject, Claude draft…): lists that count across pages, like the
  // Review queue badge, listen for this and reload straight away instead of waiting 30 s.
  if (init?.method && init.method !== 'GET') window.dispatchEvent(new Event(SAVED_EVENT))
  return data
}

/** Fired on window after every successful save through `call`. */
export const SAVED_EVENT = 'seo-hub:saved'

// ---- Sign-in (phase 1, step 2) ------------------------------------------------

export type LoginResult = 'ok' | 'wrong_password' | 'not_configured' | 'network_error'

/** Is this browser signed in? (An HQ sign-in counts too: same cookie.) */
export async function getSession(): Promise<boolean> {
  const res = await fetch('/api/auth/me', { credentials: 'same-origin' })
  if (!res.ok) return false
  const data = (await res.json()) as { signedIn?: boolean }
  return data.signedIn === true
}

/** Signs in with the shared team password. */
export async function login(password: string, remember: boolean): Promise<LoginResult> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, remember }),
    })
    if (res.ok) return 'ok'
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    if (data.error === 'wrong_password') return 'wrong_password'
    if (data.error === 'not_configured') return 'not_configured'
    return 'network_error'
  } catch {
    return 'network_error'
  }
}

/** Signs this browser out. */
export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' })
}

// ---- Clients (phase 1, step 3) --------------------------------------------------

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

/** Every connected site's latest numbers (hub Overview). */
export function getSiteOverview(): Promise<{ sites: SiteOverviewRow[] }> {
  return call('/api/clients/site-overview')
}

export function getReportsOverview(month: string | null): Promise<ReportsOverview> {
  return call(`/api/clients/reports-overview${month ? `?month=${encodeURIComponent(month)}` : ''}`)
}

/** The client's live pages, QA summary and duplicates, as the site last sent them. */
export function getSiteData(siteId: string, kind: SiteKind): Promise<SiteData> {
  return call(`/api/clients/site-data?site=${encodeURIComponent(siteId)}&kind=${kind}`)
}

/** Connect site: the status, never the key. */
export function getConnection(siteId: string, kind: SiteKind): Promise<SiteConnection> {
  return call(`/api/clients/connection?site=${encodeURIComponent(siteId)}&kind=${kind}`)
}

/** Makes a key (or replaces the one at `version`). The only call that returns a key. */
export function makeConnectionKey(siteId: string, version: number, kind: SiteKind): Promise<{ key: string; last4: string }> {
  return call('/api/clients/connection-key', json({ siteId, version, kind }))
}

/** Removes the key, keeps the data. */
export function disconnectSite(siteId: string, version: number, kind: SiteKind): Promise<SiteConnection> {
  return call('/api/clients/connection-off', json({ siteId, version, kind }))
}

/** Adds the client's staging site (saved right away). */
export function setStaging(siteId: string, url: string): Promise<{ siteId: string; siteUrl: string }> {
  return call('/api/clients/staging-set', json({ siteId, url }))
}

/** What removing the staging site would hide or clear. */
export function checkRemoveStaging(siteId: string): Promise<{ siteUrl: string; pages: number; checkins: number }> {
  return call(`/api/clients/staging-check?site=${encodeURIComponent(siteId)}`)
}

/** address = the staging site's id on screen; clear deletes what it sent, otherwise it's kept (hidden). */
export function removeStaging(siteId: string, address: string, clear: boolean): Promise<{ ok: true }> {
  return call('/api/clients/staging-remove', json({ siteId, address, clear }))
}

export function getClients(): Promise<{ clients: ClientSummary[] }> {
  return call('/api/clients/list')
}

/** via: the id was the client's live site, its staging site, or one from before a move (the layout goes to the right address). */
export function getClient(siteId: string): Promise<{ client: ClientDetail; via: 'live' | 'staging' | 'moved' }> {
  return call(`/api/clients/get?site=${encodeURIComponent(siteId)}`)
}

/** Cleaned site URL + its Vibe SEO site id, and whether another client already uses it. */
export function checkSiteId(url: string, current?: string): Promise<SiteIdCheck> {
  const q = new URLSearchParams({ url })
  if (current) q.set('current', current)
  return call(`/api/clients/site-id?${q}`)
}

/** Add client: name + website (city, state optional). The rest is filled in on Client setup. */
export function addClient(client: { name: string; siteUrl: string; city: string; state: string }): Promise<{ siteId: string }> {
  return call('/api/clients/add', json(client))
}

/** Adds a client (no siteId) or saves an existing one. Returns the site id (new if the URL changed). */
export function saveClient(client: ClientInput, siteId?: string): Promise<{ siteId: string }> {
  return call('/api/clients/save', json({ siteId, client }))
}

export function saveAccount(
  siteId: string,
  account: { kind: AccountKind; status: AccountStatus; nextAction: string; note: string; link?: string },
): Promise<{ account: ClientAccount }> {
  return call('/api/clients/account', json({ siteId, account }))
}

/** Where to go after signing in: a page of this app only ("/clients/…"); anything else goes home. */
export function safeNext(next: string | null | undefined): string {
  if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')) return next
  return '/'
}

// ---- CSV imports (phase 1, step 4) ---------------------------------------------------

/** Dry run: what the import would do (nothing is saved). */
export function previewImport(payload: ImportPayload): Promise<ImportPreview> {
  return call('/api/imports/preview', json(payload))
}

/** Saves the import: keywords, history rows and the raw file (base64, untouched). */
export function commitImport(payload: ImportPayload, file: { base64: string; type: string }): Promise<{ importId: string; preview: ImportPreview }> {
  return call('/api/imports/commit', json({ payload, file }))
}

export function getImports(siteId: string): Promise<{ imports: ImportRecord[] }> {
  return call(`/api/imports/list?site=${encodeURIComponent(siteId)}`)
}

/** A 60-second download link for an import's raw file. */
export function getImportFileUrl(siteId: string, importId: string): Promise<{ url: string }> {
  return call(`/api/imports/file?site=${encodeURIComponent(siteId)}&id=${encodeURIComponent(importId)}`)
}

/** Counts for the "Delete this import" confirm (nothing is deleted). */
export function checkDeleteImport(siteId: string, importId: string): Promise<DeleteImportCheck> {
  return call(`/api/imports/delete-check?site=${encodeURIComponent(siteId)}&id=${encodeURIComponent(importId)}`)
}

// ---- Keyword database (phase 1, step 5) ------------------------------------------------

export function getKeywords(siteId: string): Promise<{ keywords: KeywordItem[] }> {
  return call(`/api/keywords/list?site=${encodeURIComponent(siteId)}`)
}

/** One row or many. Bulk KP range over existing ranges returns { needsConfirm } and saves nothing. */
export function updateKeywords(req: KeywordUpdateRequest): Promise<KeywordUpdateResult> {
  return call('/api/keywords/update', json(req))
}

/** Deletes an import: its history rows, raw file, and the keywords that only came from it. */
export function deleteImport(siteId: string, importId: string): Promise<{ keywordsRemoved: number; fileRemoved: boolean }> {
  return call('/api/imports/delete', json({ siteId, importId }))
}

// ---- Step-by-step guide (redesign step 3) ------------------------------------------------

export function getGuide(siteId: string): Promise<{ guide: GuideState }> {
  return call(`/api/guide/get?site=${encodeURIComponent(siteId)}`)
}

/** Tick / untick a hand task. */
export function setGuideTask(siteId: string, step: number, task: string, done: boolean): Promise<{ guide: GuideState }> {
  return call('/api/guide/task', json({ siteId, step, task, done }))
}

/** Mark a step done, or reopen it. */
export function setGuideStep(siteId: string, step: number, done: boolean): Promise<{ guide: GuideState }> {
  return call('/api/guide/step', json({ siteId, step, done }))
}

// ---- 3×3 matrix + clusters (redesign step 4) ---------------------------------------------

export function getMatrix(siteId: string): Promise<{ matrix: MatrixState }> {
  return call(`/api/matrix/get?site=${encodeURIComponent(siteId)}`)
}

/** Replaces one cell's primary + backups. */
/** Replaces one cell's primary + backups. `replaced` = the old primary's text (it keeps its role; the Database flags it). */
export function setMatrixCell(cell: MatrixCellInput): Promise<{ matrix: MatrixState; replaced: string | null }> {
  return call('/api/matrix/cell', json(cell))
}

export function getClusters(siteId: string): Promise<{ pages: ClusterPage[] }> {
  return call(`/api/clusters/list?site=${encodeURIComponent(siteId)}`)
}

// ---- Templates (redesign step 5) ---------------------------------------------------------

export function getTemplates(): Promise<{ templates: Template[] }> {
  return call('/api/templates/list')
}

/** Adds a template (no id) or saves an existing one. */
export function saveTemplate(t: TemplateInput): Promise<{ template: Template }> {
  return call('/api/templates/save', json(t))
}

// ---- Auto-fill (redesign step 6) -----------------------------------------------------------

export function getAutofill(siteId: string): Promise<{ rows: AutofillRow[] }> {
  return call(`/api/autofill/list?site=${encodeURIComponent(siteId)}`)
}

/** Day 2 plain-code rules (roles + services): saved as Ready to review, nothing applied. */
export function runAutofillRules(siteId: string): Promise<{ rows: AutofillRow[] }> {
  return call('/api/autofill/run-rules', json({ siteId }))
}

export interface AiEstimate {
  task: AiTask
  model: string
  items: number
  inputTokens: number
  outputTokens: number
  costUsd: number
  empty: boolean
  /** Keywords that qualify; one run sends at most `items` of them. */
  total: number
  /** What `items` counts ("keyword", or "open cell" for the matrix). */
  noun: string
}

/** What a Claude run would send and cost (free token count; nothing runs, nothing saved). */
export function estimateAi(siteId: string, task: AiTask, input?: string): Promise<{ estimate: AiEstimate }> {
  return call('/api/autofill/estimate', json({ siteId, task, input }))
}

/** One Claude call (logged); results saved as Ready to review. Only on Angel's click. */
export function runAi(siteId: string, task: AiTask, input?: string): Promise<{ rows: AutofillRow[] }> {
  return call('/api/autofill/run-ai', json({ siteId, task, input }))
}

/** Open suggestion lists that point to removed keywords (count only). */
export function getStaleAutofill(siteId: string): Promise<{ lists: number; gone: number; kinds: string[] }> {
  return call(`/api/autofill/stale?site=${encodeURIComponent(siteId)}`)
}

/** Marks those lists replaced (kept, not deleted); run again for fresh ones. */
export function retireStaleAutofill(siteId: string): Promise<{ rows: AutofillRow[] }> {
  return call('/api/autofill/retire-stale', json({ siteId }))
}

/** Approve / reject rows of one suggestion. */
export function decideAutofill(siteId: string, autofillId: string, decisions: AutofillDecision[]): Promise<{ rows: AutofillRow[] }> {
  return call('/api/autofill/decide', json({ siteId, autofillId, decisions }))
}

// ---- Sam's Guide sheet import --------------------------------------------------------------

/** Dry run: what the import would do (nothing saved). */
export function previewSamsGuide(siteId: string, fileName: string, base64: string): Promise<{ plan: SamsGuidePlan }> {
  return call('/api/imports/sams-preview', json({ siteId, fileName, base64 }))
}

/** Apply (only on Angel's click). `replace` = conflict keys ticked. */
export function applySamsGuide(siteId: string, fileName: string, base64: string, replace: string[]): Promise<{ importId: string; plan: SamsGuidePlan }> {
  return call('/api/imports/sams-apply', json({ siteId, fileName, base64, replace }))
}

// ---- Whole client Sheet (.xlsx), migration 0015 ------------------------------------------------

/** Dry run of every tab (nothing saved). The server reads the .xlsx itself (values only). */
export function previewSheet(siteId: string, fileName: string, base64: string): Promise<{ plan: SheetPlan }> {
  return call('/api/imports/sheet-preview', json({ siteId, fileName, base64 }))
}

/** Apply (only on Angel's click). replace = Sam's Guide conflicts ticked; competitors = new names ticked. */
export function applySheet(siteId: string, fileName: string, base64: string, replace: string[], competitors: string[], confirmOwner: boolean): Promise<SheetApplyResult> {
  return call('/api/imports/sheet-apply', json({ siteId, fileName, base64, replace, competitors, confirmOwner }))
}

// ---- Bulk add clients from CSV ---------------------------------------------------------------

/** Checks the rows (nothing saved). */
export function previewBulkClients(rows: BulkClientRow[]): Promise<{ rows: BulkClientCheck[] }> {
  return call('/api/clients/bulk-preview', json({ rows }))
}

/** Adds the New rows (the server checks everything again). */
export function addBulkClients(rows: BulkClientRow[]): Promise<{ added: number; skipped: number; industriesAdded: string[]; rows: BulkClientCheck[]; failed: { line: number; note: string }[] }> {
  return call('/api/clients/bulk-add', json({ rows }))
}

// ---- Industries (migration 0009) ------------------------------------------------------------

export function getIndustries(): Promise<{ industries: Industry[] }> {
  return call('/api/industries/list')
}

/** Adds an industry (same name as an existing one → that one comes back). */
export function addIndustry(label: string, hint = ''): Promise<{ industry: Industry }> {
  return call('/api/industries/add', json({ label, hint }))
}

export function renameIndustry(key: string, label: string, hint = ''): Promise<{ industry: Industry }> {
  return call('/api/industries/rename', json({ key, label, hint }))
}

/** Stores a copy of the template on the client. */
export function applyTemplate(templateId: string, siteId: string): Promise<{ template: Template }> {
  return call('/api/templates/apply', json({ templateId, siteId }))
}

// ---- Notes & links (redesign step 7, migration 0014) ----------------------------------------------------------

/** This client's notes + agency rules (newest first), its extra links, and the old one-box notes. */
export function getNotes(siteId: string): Promise<NotesState> {
  return call(`/api/notes/list?site=${encodeURIComponent(siteId)}`)
}

export function addNote(n: { siteId: string; kind: NoteKind; body: string; author: string; day: number | null; agency: boolean }): Promise<{ note: ClientNote }> {
  return call('/api/notes/add', json(n))
}

export function editNote(n: { siteId: string; id: string; kind: NoteKind; body: string }): Promise<{ note: ClientNote }> {
  return call('/api/notes/edit', json(n))
}

export function deleteNote(siteId: string, id: string): Promise<{ ok: true }> {
  return call('/api/notes/delete', json({ siteId, id }))
}

/** The old one-box notes become one Note; the old box is emptied. */
export function moveEarlierNotes(siteId: string, author: string): Promise<{ note: ClientNote }> {
  return call('/api/notes/move-earlier', json({ siteId, author }))
}

/** Adds (no id) or saves a link. */
export function saveLink(l: { siteId: string; id?: string; label: string; url: string; note: string }): Promise<{ link: ClientLink }> {
  return call('/api/notes/link', json(l))
}

export function deleteLink(siteId: string, id: string): Promise<{ ok: true }> {
  return call('/api/notes/link-delete', json({ siteId, id }))
}

// ---- Settings ---------------------------------------------------------------------------------------

/** Claude calls per client / month / task (estimates at call time). */
export function getAiUsage(): Promise<{ usage: AiUsage }> {
  return call('/api/autofill/usage')
}

/** Counts for the Delete client confirm (nothing deleted). */
export function checkDeleteClient(siteId: string): Promise<ClientDeleteCheck> {
  return call(`/api/clients/delete-check?site=${encodeURIComponent(siteId)}`)
}

/** Deletes an Archived client; name = the client's name typed exactly. */
export function deleteClient(siteId: string, name: string): Promise<{ filesRemoved: number; filesLeft: number }> {
  return call('/api/clients/delete', json({ siteId, name }))
}

// ---- Phase 2 · Google (Search Console + GA4) ----------------------------------------------------------------

export function getGoogleSetup(siteId: string): Promise<GoogleSetup> {
  return call(`/api/metrics/google?site=${encodeURIComponent(siteId)}`)
}

/** 7 days of totals, nothing saved. */
export function testGoogle(gscProperty: string, ga4Property: string): Promise<GoogleTestResult> {
  return call('/api/metrics/google-test', json({ gscProperty, ga4Property }))
}

export function saveGoogleLink(siteId: string, link: { gscProperty: string; ga4Property: string; queryWords: string[] }): Promise<{ link: GoogleLink }> {
  return call('/api/metrics/google-save', json({ siteId, ...link }))
}

/** Search Console + GA4 numbers for one range (from the last pull). */
export function getMetricsOverview(siteId: string, range: MetricRange): Promise<MetricsOverview> {
  return call(`/api/metrics/overview?site=${encodeURIComponent(siteId)}&range=${range}`)
}

/** Client › Pages: Search Console visits per page for one range (from the last pull). */
export function getPageTraffic(siteId: string, range: MetricRange): Promise<PageTraffic> {
  return call(`/api/metrics/pages?site=${encodeURIComponent(siteId)}&range=${range}`)
}

/** Client › Pages: one page's clicks over the range + its top searches (live from Google). */
export function getPageDetail(siteId: string, url: string, from: string, to: string): Promise<PageDetail> {
  return call(`/api/metrics/page-detail?site=${encodeURIComponent(siteId)}&url=${encodeURIComponent(url)}&from=${from}&to=${to}`)
}

/** "Update numbers": pull this client's Search Console + GA4 now. */
export function syncMetrics(siteId: string): Promise<MetricsSyncResult> {
  return call('/api/metrics/sync', json({ siteId }))
}

// ---- Phase 2c · Semrush Position Tracking CSV ------------------------------------------------------------

/** Dry run: what the CSV holds and what an import would do (nothing saved). */
export function previewRankCsv(siteId: string, base64: string): Promise<{ plan: RankPlan }> {
  return call('/api/imports/rank-preview', json({ siteId, base64 }))
}

/** Saves the rankings (same dates are replaced) and keeps the raw file. */
export function commitRankCsv(siteId: string, fileName: string, base64: string): Promise<{ importId: string; plan: RankPlan }> {
  return call('/api/imports/rank-commit', json({ siteId, fileName, base64 }))
}

/** Latest positions vs the previous CSV date, biggest moves, swapped pages. */
export function getRankings(siteId: string): Promise<RankingsOverview> {
  return call(`/api/metrics/rankings?site=${encodeURIComponent(siteId)}`)
}

// ---- Phase 2d · GBP (typed monthly) + Whitespark map grid (typed) ----------------------------------------------

export function getLocal(siteId: string): Promise<LocalState> {
  return call('/api/metrics/local?site=' + encodeURIComponent(siteId))
}

/** `id` = editing that saved period (its dates can change); without it the same from/to is updated. */
export function saveGbp(siteId: string, input: GbpInput & { id?: string }): Promise<{ snapshot: GbpSnapshot }> {
  return call('/api/metrics/gbp-save', json({ siteId, ...input }))
}

export function deleteGbp(siteId: string, id: string): Promise<{ ok: true }> {
  return call('/api/metrics/gbp-delete', json({ siteId, id }))
}

export function saveMapGrid(siteId: string, input: MapGridInput): Promise<{ grid: MapGrid }> {
  return call('/api/metrics/map-save', json({ siteId, ...input }))
}

export function deleteMapGrid(siteId: string, id: string): Promise<{ ok: true }> {
  return call('/api/metrics/map-delete', json({ siteId, id }))
}

// ---- Phase 2e · Baseline ---------------------------------------------------------------------------------------

/** Current baseline (+ what a save would freeze now) and the history. */
export function getBaseline(siteId: string): Promise<BaselineState> {
  return call('/api/metrics/baseline?site=' + encodeURIComponent(siteId))
}

/** One saved baseline (current or past) with its numbers. */
export function getBaselineById(siteId: string, id: string): Promise<BaselineSummary & { snapshots: BaselineSnapshot[] }> {
  return call('/api/metrics/baseline-history?site=' + encodeURIComponent(siteId) + '&id=' + encodeURIComponent(id))
}

/** new = save a new current baseline (the old one stays in history); fill = add only the missing sources. */
export function saveBaseline(siteId: string, input: { mode: 'new' | 'fill'; label?: string; note?: string; sources?: BaselineSource[] }): Promise<BaselineState> {
  return call('/api/metrics/baseline-save', json({ siteId, ...input }))
}

// ---- Phase 2f · Monthly reports ---------------------------------------------------------------------------------

/** Reports list, the months "Create report" can offer, Search Console clicks per month. */
export function getReports(siteId: string): Promise<ReportsState> {
  return call('/api/metrics/reports?site=' + encodeURIComponent(siteId))
}

export function getReport(siteId: string, id: string): Promise<Report> {
  return call('/api/metrics/report?site=' + encodeURIComponent(siteId) + '&id=' + encodeURIComponent(id))
}

/** What a report for this month would freeze, without saving. month = "2026-11" */
export function previewReport(siteId: string, month: string): Promise<ReportNumbers> {
  return call('/api/metrics/report-preview?site=' + encodeURIComponent(siteId) + '&month=' + encodeURIComponent(month))
}

/** month = "2026-11" */
export function createReport(siteId: string, month: string): Promise<Report> {
  return call('/api/metrics/report-create', json({ siteId, month }))
}

/** Re-reads the month's numbers (draft only). */
export function refreshReport(siteId: string, id: string): Promise<Report> {
  return call('/api/metrics/report-refresh', json({ siteId, id }))
}

export function setReportStatus(siteId: string, id: string, status: 'draft' | 'sent', sentOn?: string): Promise<Report> {
  return call('/api/metrics/report-status', json({ siteId, id, status, sentOn }))
}

/** Replaces the next actions (up to 3, in order). */
export function saveReportActions(siteId: string, id: string, actions: Omit<ReportAction, 'id'>[]): Promise<Report> {
  return call('/api/metrics/report-actions', json({ siteId, id, actions }))
}

// ---- 2f step 3 · Report notes (Claude drafts, Angel approves) ---------------------------------------------------

export function estimateReportNotes(siteId: string, id: string): Promise<ReportNotesEstimate> {
  return call('/api/metrics/report-notes-estimate?site=' + encodeURIComponent(siteId) + '&id=' + encodeURIComponent(id))
}

/** Claude drafts the notes; saved as "Ready to review" (the approved notes stay until you approve a new text). */
export function draftReportNotes(siteId: string, id: string): Promise<Report> {
  return call('/api/metrics/report-notes-draft', json({ siteId, id }))
}

/** Your (edited) text becomes the report's notes. */
export function approveReportNotes(siteId: string, id: string, text: string): Promise<Report> {
  return call('/api/metrics/report-notes-approve', json({ siteId, id, text }))
}

export function discardReportNotes(siteId: string, id: string): Promise<Report> {
  return call('/api/metrics/report-notes-discard', json({ siteId, id }))
}

// ---- 2g · GBP numbers from a screenshot (Claude reads, Angel approves) -------------------------------------------

/** The image as base64 (already shrunk in the browser). Sent for one call; never stored. */
export type ScreenshotImage = { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }

export function estimateGbpShot(siteId: string, images: ScreenshotImage[]): Promise<ScreenshotEstimate> {
  return call('/api/metrics/shot-estimate', json({ siteId, images }))
}

/** Claude reads the screenshots (1–4 of one Performance page) together; saved as one "Ready to review". */
export function readGbpShot(siteId: string, images: ScreenshotImage[]): Promise<{ read: GbpScreenshotRead }> {
  return call('/api/metrics/shot-read', json({ siteId, images }))
}

/** The checked numbers (GBP form) are saved the normal way; the read is marked approved. */
export function approveGbpShot(siteId: string, id: string, input: GbpInput): Promise<{ snapshot: GbpSnapshot }> {
  return call('/api/metrics/shot-approve', json({ siteId, id, input }))
}

export function discardGbpShot(siteId: string, id: string): Promise<{ ok: true }> {
  return call('/api/metrics/shot-discard', json({ siteId, id }))
}

// ---- Phase 3 · Pages: sitemap + hotspots ------------------------------------------------------------------------

export function getPages(siteId: string): Promise<PagesState> {
  return call('/api/clusters/pages?site=' + encodeURIComponent(siteId))
}

/** Fills empty code / type / keep-improve-new from what each page says. Dry run unless apply. */
export function backfillPages(siteId: string, apply: boolean): Promise<PagesBackfillPlan> {
  return call('/api/clusters/pages-backfill', json({ siteId, apply }))
}

export function saveHotspots(siteId: string, input: HotspotsInput): Promise<PagesState> {
  return call('/api/clusters/hotspots-save', json({ siteId, ...input }))
}

export function addPage(siteId: string, input: { name: string; category: CategoryCode; type?: PageType; keywordId?: string }): Promise<PagesState> {
  return call('/api/clusters/page-add', json({ siteId, ...input }))
}

export function setSiteStructure(siteId: string, structure: SiteStructure): Promise<PagesState> {
  return call('/api/clusters/structure', json({ siteId, structure }))
}

/** Site plan: a page under another one (parentId null = top level). `order` = every page id in the new order (drag up / down). */
export function setPageParent(siteId: string, pageId: string, parentId: string | null, order?: string[]): Promise<PagesState> {
  return call('/api/clusters/page-parent', json({ siteId, pageId, parentId, ...(order ? { order } : {}) }))
}

/** Site plan: Queued → Sent to site → Live. */
export function setRedirectStatus(siteId: string, id: string, status: RedirectStatus): Promise<PagesState> {
  return call('/api/clusters/redirect-status', json({ siteId, id, status }))
}

// ---- Phase 3 step 4 · Claude hotspot drafts ---------------------------------------------------------------------

export function estimateHotspots(siteId: string, pageIds: string[]): Promise<HotspotsEstimate> {
  return call('/api/autofill/hotspots-estimate', json({ siteId, pageIds }))
}

/** One Claude call for the picked pages; drafts saved as "Ready to review". */
export function draftHotspots(siteId: string, pageIds: string[]): Promise<{ drafts: HotspotDraft[] }> {
  return call('/api/autofill/hotspots-draft', json({ siteId, pageIds }))
}

/** Drops Claude's draft for one page (nothing on the page changes). */
export function skipHotspotDraft(siteId: string, pageId: string): Promise<PagesState> {
  return call('/api/clusters/hotspots-skip', json({ siteId, pageId }))
}

// ---- Phase 3 step 5 · BrandScript --------------------------------------------------------------------------------

export function getBrandScript(siteId: string): Promise<BrandScript> {
  return call('/api/clusters/brandscript?site=' + encodeURIComponent(siteId))
}

/** Saves the A–P answers (a changed answer clears "confirmed"); also approves Claude's open draft. */
export function saveBrandScript(siteId: string, answers: Partial<Record<BrandKey, string>>): Promise<BrandScript> {
  return call('/api/clusters/brandscript-save', json({ siteId, answers }))
}

export function confirmBrandScript(siteId: string, confirmed: boolean): Promise<BrandScript> {
  return call('/api/clusters/brandscript-confirm', json({ siteId, confirmed }))
}

export function skipBrandDraft(siteId: string): Promise<BrandScript> {
  return call('/api/clusters/brandscript-skip', json({ siteId }))
}

export function estimateBrandScript(siteId: string): Promise<{ model: string; inputTokens: number; outputTokens: number; costUsd: number }> {
  return call('/api/autofill/brandscript-estimate', json({ siteId }))
}

/** One Claude call; the draft is "Ready to review". */
export function draftBrandScript(siteId: string): Promise<BrandScript> {
  return call('/api/autofill/brandscript-draft', json({ siteId }))
}

// ---- Phase 3 step 6 · Page brief -------------------------------------------------------------------------------

export function getPageBrief(siteId: string, pageId: string): Promise<PageBrief> {
  return call('/api/clusters/brief?site=' + encodeURIComponent(siteId) + '&page=' + encodeURIComponent(pageId))
}

export type BriefInput = { pageId: string; version: BriefVersion; worksheet: Partial<Record<WorksheetKey, string>>; sections: Partial<Record<SectionKey, { text: string; status: SectionStatus }>> }

/** Saves the brief; also approves Claude's open draft for the page. */
export function savePageBrief(siteId: string, input: BriefInput): Promise<PageBrief> {
  return call('/api/clusters/brief-save', json({ siteId, ...input }))
}

export function skipBriefDraft(siteId: string, pageId: string): Promise<PageBrief> {
  return call('/api/clusters/brief-skip', json({ siteId, pageId }))
}

export function estimatePageCopy(siteId: string, pageId: string, version: BriefVersion): Promise<{ model: string; inputTokens: number; outputTokens: number; costUsd: number }> {
  return call('/api/autofill/brief-estimate', json({ siteId, pageId, version }))
}

/** One Claude call: page copy (V1 / V2) + brief; "Ready to review". */
export function draftPageCopy(siteId: string, pageId: string, version: BriefVersion): Promise<PageBrief> {
  return call('/api/autofill/brief-draft', json({ siteId, pageId, version }))
}

// ---- Phase 4a · GBP check (map pack per service, Whitespark factors, business details) ------------------------

export function getGbpCheck(siteId: string): Promise<GbpCheckState> {
  return call('/api/metrics/gbp-check?site=' + encodeURIComponent(siteId))
}

export function saveMapSearch(siteId: string, input: MapSearch): Promise<GbpCheckState> {
  return call('/api/metrics/gbp-search-save', json({ siteId, ...input }))
}

export function saveMapCompetitor(siteId: string, input: MapCompetitorInput): Promise<GbpCheckState> {
  return call('/api/metrics/gbp-competitor-save', json({ siteId, ...input }))
}

export function deleteMapCompetitor(siteId: string, id: string): Promise<GbpCheckState> {
  return call('/api/metrics/gbp-competitor-delete', json({ siteId, id }))
}

export function saveGbpFactor(siteId: string, input: { factor: GbpFactorKey; status: GbpFactorStatus; note: string | null }): Promise<GbpCheckState> {
  return call('/api/metrics/gbp-factor-save', json({ siteId, ...input }))
}

export function saveGbpProfile(siteId: string, profile: GbpProfile): Promise<GbpCheckState> {
  return call('/api/metrics/gbp-profile-save', json({ siteId, ...profile }))
}

export function estimateMapShot(siteId: string, image: { mediaType: string; data: string }): Promise<ScreenshotEstimate> {
  return call('/api/metrics/map-shot-estimate', json({ siteId, image }))
}

export function readMapShot(siteId: string, category: MapServiceCode, image: { mediaType: string; data: string }): Promise<GbpCheckState> {
  return call('/api/metrics/map-shot-read', json({ siteId, category, image }))
}

export function approveMapShot(siteId: string, id: string, rows: MapShotApproveRow[]): Promise<GbpCheckState> {
  return call('/api/metrics/map-shot-approve', json({ siteId, id, rows }))
}

export function discardMapShot(siteId: string, id: string): Promise<GbpCheckState> {
  return call('/api/metrics/map-shot-discard', json({ siteId, id }))
}

// ---- Phase 4b · GBP care (products, review tracker + email, 13-week posts, care settings) ------------------------

export function getGbpCare(siteId: string): Promise<GbpCareState> {
  return call('/api/metrics/gbp-care?site=' + encodeURIComponent(siteId))
}

/** Every GBP care write: action name + its fields. Each returns the whole state. */
export function gbpCareWrite(siteId: string, action: 'gbp-care-save' | 'gbp-product-save' | 'gbp-product-delete' | 'review-request-save' | 'review-request-delete' | 'gbp-post-save' | 'gbp-post-clear' | 'gbp-products-approve' | 'gbp-posts-approve' | 'gbp-draft-skip', input: object): Promise<GbpCareState> {
  return call('/api/metrics/' + action, json({ siteId, ...input }))
}

/** 4b step 4 · Claude drafts for GBP care: estimate (count only) and draft (one call, Ready to review). */
export function gbpCareClaude(siteId: string, action: 'gbp-products-estimate' | 'gbp-posts-estimate', input?: object): Promise<CareEstimate>
export function gbpCareClaude(siteId: string, action: 'gbp-products-draft' | 'gbp-posts-draft', input?: object): Promise<GbpCareState>
export function gbpCareClaude(siteId: string, action: string, input: object = {}): Promise<unknown> {
  return call('/api/autofill/' + action, json({ siteId, ...input }))
}

// ---- Phase 4c · Links (Days 8–9): one read, one write with an op (pastes are a dry run unless apply) ------------

export function getLinks(siteId: string): Promise<LinksState> {
  return call('/api/metrics/links?site=' + encodeURIComponent(siteId))
}

export function linksWrite<T = LinksState>(siteId: string, op: string, input: object = {}): Promise<T> {
  return call('/api/metrics/links-write', json({ ...input, siteId, op }))
}

export function getReviewQueue(): Promise<{ items: ReviewQueueItem[] }> {
  return call('/api/clients/review-queue')
}

// ---- Vibe SEO tab (client Overview): Claude's summary of the whole client ---------------------------------------

export function getVibeSummary(siteId: string): Promise<VibeSummaryState> {
  return call('/api/metrics/vibe-summary?site=' + encodeURIComponent(siteId))
}

export function estimateVibeSummary(siteId: string): Promise<VibeSummaryEstimate> {
  return call('/api/metrics/vibe-summary-estimate?site=' + encodeURIComponent(siteId))
}

/** Claude reads the client's data and writes a new summary (the last one is replaced). Never changes client data. */
export function runVibeSummary(siteId: string): Promise<VibeSummaryState> {
  return call('/api/metrics/vibe-summary-run', json({ siteId }))
}

// ---- Overview › Search: Claude's bullets on the Search Console numbers (one per range) ---------------------------

export function getSearchSummary(siteId: string, range: MetricRange): Promise<SearchSummaryState> {
  return call(`/api/metrics/search-summary?site=${encodeURIComponent(siteId)}&range=${range}`)
}

export function estimateSearchSummary(siteId: string, range: MetricRange): Promise<SearchSummaryEstimate> {
  return call(`/api/metrics/search-summary-estimate?site=${encodeURIComponent(siteId)}&range=${range}`)
}

/** Claude reads this range's Search Console numbers and writes new bullets (the last ones for the range are replaced). */
export function runSearchSummary(siteId: string, range: MetricRange): Promise<SearchSummaryState> {
  return call('/api/metrics/search-summary-run', json({ siteId, range }))
}

/** Vibe SEO page chat: Claude answers the last question from the client's data. Nothing is stored. */
export function askVibeChat(siteId: string, messages: VibeChatMessage[]): Promise<VibeChatAnswer> {
  return call('/api/metrics/vibe-chat', json({ siteId, messages }))
}

/** Hub Overview numbers from Search Console, Semrush, GBP + the 6-week visitors line (every active client). */
export function getHubOverview(range: HubRange): Promise<HubOverview> {
  return call(`/api/clients/hub-overview?range=${range}`)
}
