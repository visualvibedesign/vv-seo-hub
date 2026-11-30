import { useState } from 'react'
import { useClientContext } from '../../components/layout/ClientLayout'
import HeaderTools from '../../components/layout/HeaderTools'
import LinkForm, { linksErr, type LinkField, type LinkFormSpec } from '../../components/links/LinkForm'
import PasteDialog from '../../components/links/PasteDialog'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import { Bone, Spinner } from '../../components/ui/Loading'
import { useLinks, useLinksWrite } from '../../hooks/useLinks'
import { agencyDate, agencyDateTime, agencyDay } from '../../lib/agencyTime'
import { FOUND_VIA, GAP_MIN_AS, HOW_LABEL, PREMIER_KINDS } from '../../lib/links'
import { BTN_GHOST, BTN_LIME, BTN_LINK, CARD, CARD_TITLE, PILL } from '../../lib/ui'
import type { Citation, GapRow, LinkOpportunity, LinksState } from '../../types/seo'

// Strategy Builder › Days 8–9 · Links (/clients/{site id}/strategy/links). Design: docs/design/Links.png.
// Citations in 3 waves, Semrush Backlink Gap, the opportunity list (This week / Sent / Approved / Live are separate
// ticks; Live asks for the date the link was checked), local + premier links, pace + authority checks (typed in).
// Numbers as exported / typed, empty = "—". The client's address is never used or stored.

type Tab = 'citations' | 'gap' | 'opportunities' | 'local' | 'pace'
const TABS: [Tab, string][] = [['citations', 'Citations · 3 waves'], ['gap', 'Backlink Gap'], ['opportunities', 'Opportunities'], ['local', 'Local + premier'], ['pace', 'Pace + authority']]
const dash = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))
const day = (d: string | null) => (d ? agencyDate(d) : '—')
const todayHere = () => agencyDay(new Date().toISOString())
const STATUS: Record<Citation['status'], { t: string; c: string }> = {
  planned: { t: 'Planned', c: 'bg-vv-lavender-100 text-vv-purple-ink' },
  submitted: { t: 'Submitted', c: 'bg-vv-st-waiting text-vv-st-waiting-ink' },
  live: { t: 'Live', c: 'bg-vv-st-done text-vv-st-done-ink' },
}
const EMPTY = 'm-0 rounded-2xl border border-dashed border-vv-line px-4 py-5 text-center text-[14px] text-vv-body'
const SMALL = `${BTN_GHOST} !min-h-10 !px-4 !text-[13px]`
type Open = (s: LinkFormSpec) => void

// ---- Forms ------------------------------------------------------------------------------------------------------

const citationForm = (x: Partial<Citation>): LinkFormSpec => ({
  title: x.id ? 'Edit citation' : 'Add a citation', op: 'citation-save', values: x, extra: x.rowNo === null ? { wave: x.wave } : undefined, removeKind: 'citation', removeName: x.name,
  fields: [
    ...(x.rowNo === null ? [] : [{ key: 'rowNo', label: 'Row # (sets the wave)', type: 'number', half: true, required: true } as LinkField]),
    { key: 'owner', label: 'Who does it', type: 'select', half: true, options: [['brightlocal', 'BrightLocal'], ['me', 'Me']] },
    { key: 'name', label: 'Directory', type: 'text', required: true, max: 120 },
    { key: 'domain', label: 'Domain', type: 'text', half: true, hint: 'example.com' },
    { key: 'domainAuthority', label: 'Domain Authority', type: 'number', half: true },
    { key: 'verification', label: 'Verification needed', type: 'text', half: true, max: 120 },
    { key: 'status', label: 'Status', type: 'select', half: true, options: [['planned', 'Planned'], ['submitted', 'Submitted'], ['live', 'Live']] },
    { key: 'liveUrl', label: 'Live link', type: 'text', max: 500 },
    { key: 'note', label: 'Note', type: 'text', max: 300 },
  ],
})
const opportunityForm = (x: Partial<LinkOpportunity>): LinkFormSpec => ({
  title: x.id ? `Opportunity #${x.rowNo}` : 'Add an opportunity', op: 'opportunity-save', values: x, extra: x.id ? { rowNo: x.rowNo } : undefined, removeKind: 'opportunity', removeName: x.domain,
  intro: 'A domain already on the citation waves isn’t added twice. Never use the client’s hidden address on a listing.',
  fields: [
    { key: 'pageUrl', label: 'Exact page', type: 'text', max: 500, hint: 'example.com/members' },
    { key: 'domain', label: 'Domain (empty = from the page)', type: 'text', half: true },
    { key: 'how', label: 'How to get on it', type: 'select', half: true, options: [['', '—'], ...Object.entries(HOW_LABEL)] },
    { key: 'foundVia', label: 'Found via', type: 'multi', options: FOUND_VIA.map((f) => [f.key, f.label]) },
    { key: 'authorityScore', label: 'Authority Score', type: 'number', half: true },
    { key: 'competitorMatches', label: 'Competitor matches', type: 'number', half: true },
    { key: 'why', label: 'Why it fits', type: 'text', max: 300 },
    { key: 'cost', label: 'Cost', type: 'text', half: true, max: 60 },
    { key: 'nextActionOn', label: 'Next action date', type: 'date', half: true },
    { key: 'nextAction', label: 'Next action', type: 'text', max: 200 },
    { key: 'thisWeek', label: 'This week', type: 'check' },
    { key: 'sent', label: 'Sent', type: 'check' },
    { key: 'approved', label: 'Approved', type: 'check' },
    { key: 'live', label: 'Live', type: 'check', hint: 'Only after clicking the link and checking where it goes' },
    { key: 'liveCheckedOn', label: 'Link checked on', type: 'date', half: true },
    { key: 'note', label: 'Note', type: 'text', max: 300 },
  ],
})
const settingsForm = (s: LinksState): LinkFormSpec => ({
  title: 'Pace, waves + budget', op: 'settings', prepare: ({ w1, w2, w3, ...v }) => ({ ...v, waveStarted: [w1, w2, w3] }), values: { ...s.settings, w1: s.settings.waveStarted[0], w2: s.settings.waveStarted[1], w3: s.settings.waveStarted[2] },
  fields: [
    { key: 'weeklyPace', label: 'Links per week (Sam: 2–10)', type: 'number', half: true },
    { key: 'citationStartWeek', label: 'Wave 1 starts in week', type: 'number', half: true },
    { key: 'w1', label: 'Wave 1 started', type: 'date', half: true },
    { key: 'w2', label: 'Wave 2 started', type: 'date', half: true },
    { key: 'w3', label: 'Wave 3 started', type: 'date', half: true },
    { key: 'sponsorBudget', label: 'Sponsorship budget', type: 'text', half: true, max: 40, hint: 'per year' },
  ],
})

// ---- Page -------------------------------------------------------------------------------------------------------

export default function LinksPage() {
  const c = useClientContext()
  const q = useLinks(c.siteId)
  const [tab, setTab] = useState<Tab>('citations')
  const [form, setForm] = useState<LinkFormSpec | null>(null)
  const [pasting, setPasting] = useState<'citations' | 'gap' | null>(null)
  const s = q.data
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
          <h1 className="m-0 font-display text-[50px] font-semibold leading-none tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            Build <em className="font-medium text-vv-purple">authority.</em>
          </h1>
          <p className="m-0 text-[17px] leading-normal text-vv-body">Days 8–9 · citations in 3 waves, then competitor and local links · address hidden everywhere</p>
        </div>
        <HeaderTools>
          <button type="button" className={BTN_GHOST} disabled={!s} onClick={() => { setTab('gap'); setPasting('gap') }}>
            Import Backlink Gap CSV
          </button>
          <button type="button" className={BTN_LIME} disabled={!s} onClick={() => { setTab('citations'); setPasting('citations') }}>
            Import BrightLocal list
          </button>
        </HeaderTools>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Links sections">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={`rounded-full border border-solid px-4 py-2 font-body text-[14px] font-semibold ${tab === k ? 'border-vv-lavender bg-vv-lavender text-vv-ink' : 'border-vv-line bg-vv-surface text-vv-body hover:bg-vv-lavender-50'}`}>
            {label}
          </button>
        ))}
      </div>

      {q.isPending && <Bone className="h-[360px] w-full rounded-[22px]" />}
      {q.isError && <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">{linksErr(q.error, 'Couldn’t load the links. Try again in a moment.')}</p>}

      {s && tab === 'citations' && <Citations s={s} siteId={c.siteId} open={setForm} />}
      {s && tab === 'gap' && <Gap s={s} siteId={c.siteId} onImport={() => setPasting('gap')} />}
      {s && tab === 'opportunities' && <Opportunities s={s} siteId={c.siteId} open={setForm} />}
      {s && tab === 'local' && <Local s={s} open={setForm} />}
      {s && tab === 'pace' && <Pace s={s} open={setForm} />}

      {form && <LinkForm siteId={c.siteId} spec={form} onClose={() => setForm(null)} />}
      {pasting && <PasteDialog siteId={c.siteId} kind={pasting} onClose={() => setPasting(null)} />}
    </>
  )
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className={`${CARD} !gap-1`}>
      <span className="text-[14px] text-vv-body">{label}</span>
      <strong className="font-display text-[34px] font-semibold leading-tight text-vv-purple-ink">{value}</strong>
    </div>
  )
}

// ---- Citations --------------------------------------------------------------------------------------------------

function Citations({ s, siteId, open }: { s: LinksState; siteId: string; open: Open }) {
  const w = useLinksWrite(siteId)
  const nextRow = Math.max(0, ...s.citations.map((x) => x.rowNo ?? 0)) + 1
  const missingYp = [1, 2, 3].some((n) => !s.citations.some((x) => x.wave === n && x.rowNo === null && /yp/i.test(x.name)))
  const waveDone = (n: number) => {
    const rows = s.citations.filter((x) => x.wave === n)
    return rows.length > 0 && rows.every((x) => x.status === 'live')
  }
  const started = s.settings.waveStarted
  const pill = (n: number) =>
    waveDone(n) ? { t: 'Done', c: STATUS.live.c } : started[n - 1] ? { t: `Started ${day(started[n - 1])}`, c: STATUS.submitted.c } : n === 1 || waveDone(n - 1) ? { t: 'Planned', c: STATUS.planned.c } : { t: `After wave ${n - 1}`, c: 'bg-vv-st-todo text-vv-st-todo-ink' }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={SMALL} onClick={() => open(citationForm({ rowNo: nextRow, owner: 'brightlocal', status: 'planned' }))}>
          + Add a citation
        </button>
        {missingYp && (
          <button type="button" className={SMALL} disabled={w.isPending} onClick={() => w.mutate({ op: 'citations-aggregators' })}>
            {w.isPending && <Spinner />}+ YP network in each wave
          </button>
        )}
        <button type="button" className={SMALL} onClick={() => open(settingsForm(s))}>
          Wave dates
        </button>
        {w.error && <span role="alert" className="text-[13px] font-semibold text-vv-red">{linksErr(w.error)}</span>}
      </div>
      <div className="grid grid-cols-3 items-start gap-5 [@media(max-width:1100px)]:grid-cols-1">
        {[1, 2, 3].map((n) => {
          const rows = s.citations.filter((x) => x.wave === n)
          const p = pill(n)
          return (
            <section key={n} className={CARD} aria-label={`Wave ${n}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className={CARD_TITLE}>Wave {n}</h2>
                <span className={`${PILL} ${p.c}`}>{p.t}</span>
              </div>
              <p className="m-0 text-[14px] text-vv-body">
                Rows {n}, {n + 3}, {n + 6}… · ~25 sites + YP network
              </p>
              {rows.length === 0 ? (
                <p className={EMPTY}>No citations yet.</p>
              ) : (
                <ul className="m-0 flex max-h-[460px] list-none flex-col overflow-y-auto p-0">
                  {rows.map((x) => (
                    <li key={x.id} className="border-0 border-t border-solid border-vv-line">
                      <button type="button" onClick={() => open(citationForm(x))} className="flex w-full items-center gap-2 border-0 bg-transparent px-0 py-2.5 text-left font-body text-[14px] text-vv-ink hover:bg-vv-lavender-50">
                        <span className="w-9 shrink-0 text-vv-body">#{x.rowNo ?? '—'}</span>
                        <span className="min-w-0 flex-1 break-words">
                          <strong>{x.name}</strong>
                          <span className="block text-[12px] text-vv-body">
                            {dash(x.domain)} · DA {dash(x.domainAuthority)}
                            {x.verification ? ` · ${x.verification}` : ''} · {x.owner === 'me' ? 'Me' : 'BrightLocal'}
                          </span>
                        </span>
                        <span className={`${PILL} ${STATUS[x.status].c}`}>{STATUS[x.status].t}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <span className="text-[13px] text-vv-body">{n === 1 ? 'Takes ~30–40 days' : `Starts when wave ${n - 1} is done`}</span>
            </section>
          )
        })}
      </div>
      <div className="grid grid-cols-3 gap-5 phone:grid-cols-1">
        <Tile label="Citations on the list" value={s.citations.length} />
        <Tile label="Live" value={s.citations.filter((x) => x.status === 'live').length} />
        <Tile label="Wave 1 starts" value={started[0] ? day(started[0]) : `Week ${s.settings.citationStartWeek}`} />
      </div>
    </>
  )
}

// ---- Backlink Gap -----------------------------------------------------------------------------------------------

function Gap({ s, siteId, onImport }: { s: LinksState; siteId: string; onImport: () => void }) {
  const w = useLinksWrite(siteId)
  const [all, setAll] = useState(false)
  const [asking, setAsking] = useState<{ row: GapRow } | { paste: { addedAt: string; rows: GapRow[] } } | null>(null)
  const pastes = [...new Set(s.gap.map((g) => g.addedAt))].sort().reverse().map((addedAt) => ({ addedAt, rows: s.gap.filter((g) => g.addedAt === addedAt) }))
  const goingRows = !asking ? [] : 'row' in asking ? [asking.row] : asking.paste.rows
  const remove = () => {
    if (!asking) return
    const done = { onSettled: () => setAsking(null) }
    if ('row' in asking) w.mutate({ op: 'remove', kind: 'gap', id: asking.row.id }, done)
    else w.mutate({ op: 'gap-remove-paste', addedAt: asking.paste.addedAt, ids: asking.paste.rows.map((g) => g.id) }, done)
  }
  const hidden = (g: GapRow) => g.skipped || (g.authorityScore !== null && g.authorityScore < GAP_MIN_AS)
  const rows = all ? s.gap : s.gap.filter((g) => !hidden(g))
  const n = s.gap.length - s.gap.filter((g) => !hidden(g)).length
  const name = (code: string) => s.competitors.find((c) => c.code === code)?.name
  return (
    <section className={CARD} aria-label="Backlink Gap">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>Backlink Gap</h2>
        {n > 0 && (
          <button type="button" className={BTN_LINK} onClick={() => setAll(!all)}>
            {all ? 'Hide low + skipped' : `Show ${n} hidden (Authority Score below ${GAP_MIN_AS} or skipped)`}
          </button>
        )}
      </div>
      <p className="m-0 text-[14px] text-vv-body">Semrush · root domain · most matches first. C1–C4 follow the column order of the export{s.competitors.length ? ` (Sam’s Guide: ${s.competitors.map((x) => `${x.code} ${x.name}`).join(', ')}; keep the same order)` : ''}.</p>
      {w.error && <p role="alert" className="m-0 text-[13px] font-semibold text-vv-red">{linksErr(w.error)}</p>}
      {s.gap.length === 0 ? (
        <p className={EMPTY}>
          No rows yet.{' '}
          <button type="button" className={BTN_LINK} onClick={onImport}>
            Import the Backlink Gap CSV
          </button>
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((g) => (
            <li key={g.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 border-0 border-t border-solid border-vv-line py-2.5 text-[14px] ${hidden(g) ? 'opacity-60' : ''}`}>
              <strong className="min-w-0 flex-[1_1_200px] break-all text-vv-ink phone:basis-full">{g.domain}</strong>
              <span>AS {dash(g.authorityScore)}</span>
              <span title={g.competitors.map((x) => name(x) ?? x).join(', ')}>
                {g.matchesOf ? `${g.competitors.length} of ${g.matchesOf} competitors` : 'competitors —'}
                {g.competitors.length > 0 && <span className="text-vv-body"> ({g.competitors.join(' ')})</span>}
              </span>
              <span className="text-vv-body" title="The Matches number exactly as exported from Semrush">
                Semrush matches {dash(g.matches)}
              </span>
              {g.onWave && <span className={`${PILL} ${STATUS.planned.c}`}>On wave {g.onWave}</span>}
              {g.onList && <span className={`${PILL} ${STATUS.live.c}`}>On the list #{g.onList}</span>}
              <span className="ml-auto flex gap-3">
                {!g.onWave && !g.onList && !g.skipped && (
                  <button type="button" className={BTN_LINK} disabled={w.isPending} onClick={() => w.mutate({ op: 'gap-to-opportunity', id: g.id })}>
                    Add to opportunities
                  </button>
                )}
                <button type="button" className={BTN_LINK} disabled={w.isPending} onClick={() => w.mutate({ op: 'gap-skip', id: g.id, skipped: !g.skipped })}>
                  {g.skipped ? 'Keep' : 'Skip'}
                </button>
                <button type="button" className={`${BTN_LINK} !text-vv-red`} disabled={w.isPending} aria-label={`Remove ${g.domain}`} onClick={() => setAsking({ row: g })}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {pastes.length > 0 && (
        <details className="text-[14px] text-vv-body">
          <summary className="cursor-pointer font-semibold">Pastes ({pastes.length})</summary>
          <ul className="m-0 flex list-none flex-col p-0">
            {pastes.map((p) => (
              <li key={p.addedAt} className="flex flex-wrap items-center justify-between gap-2 py-1">
                <span>
                  {agencyDateTime(p.addedAt)} · {p.rows.length} row{p.rows.length === 1 ? '' : 's'} first added
                </span>
                <button type="button" className={`${BTN_LINK} !text-vv-red`} disabled={w.isPending} onClick={() => setAsking({ paste: p })}>
                  Remove all from this paste
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {asking && (
        <ConfirmDialog
          key={goingRows.map((g) => g.id).join()} // its own popup per question: a late close event of the last one can't shut it
          open
          title={goingRows.length === 1 ? `Remove ${goingRows[0].domain}?` : `Remove ${goingRows.length} rows?`}
          body={`${goingRows.length > 1 ? `${goingRows.slice(0, 12).map((g) => g.domain).join(', ')}${goingRows.length > 12 ? ` and ${goingRows.length - 12} more (hidden rows too)` : ''}. ` : ''}Only Backlink Gap rows go; opportunities made from them stay. Importing the CSV again brings them back.`}
          confirmLabel="Remove"
          busy={w.isPending}
          onCancel={() => setAsking(null)}
          onConfirm={remove}
        />
      )}
    </section>
  )
}

// ---- Opportunities ----------------------------------------------------------------------------------------------

type Tick = 'thisWeek' | 'sent' | 'approved' | 'live'
const TICKS: [Tick, string][] = [['thisWeek', 'This week'], ['sent', 'Sent'], ['approved', 'Approved'], ['live', 'Live']]

function Opportunities({ s, siteId, open }: { s: LinksState; siteId: string; open: Open }) {
  const w = useLinksWrite(siteId)
  const [filter, setFilter] = useState<Tick | null>(null)
  const rows = filter ? s.opportunities.filter((o) => o[filter]) : s.opportunities
  const tick = (o: LinkOpportunity, k: Tick) => {
    // Live asks for the date the link was checked (never filled in by itself).
    if (k === 'live' && !o.live) return open({ ...opportunityForm({ ...o, live: true }), title: `Is #${o.rowNo} live? Click the link, then add the date you checked it` })
    w.mutate({ ...o, [k]: !o[k], op: 'opportunity-save' })
  }
  return (
    <section className={CARD} aria-label="Opportunities">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={CARD_TITLE}>Opportunities</h2>
        <div className="flex flex-wrap items-center gap-2">
          {TICKS.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)} className={`rounded-full border border-solid px-3 py-1.5 font-body text-[13px] font-semibold ${filter === k ? 'border-vv-lavender bg-vv-lavender text-vv-ink' : 'border-vv-line bg-vv-surface text-vv-body'}`}>
              {label} {s.opportunities.filter((o) => o[k]).length}
            </button>
          ))}
          <button type="button" className={SMALL} onClick={() => open(opportunityForm({ foundVia: [] }))}>
            + Add
          </button>
        </div>
      </div>
      {w.error && <p role="alert" className="m-0 text-[13px] font-semibold text-vv-red">{linksErr(w.error)}</p>}
      {rows.length === 0 ? (
        <p className={EMPTY}>{filter ? 'None with that tick.' : 'Start with about 12 rows: from Backlink Gap, searches, relationships and sponsorships.'}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-0 border-t border-solid border-vv-line py-3 text-[14px]">
              <button type="button" onClick={() => open(opportunityForm(o))} className="flex min-w-0 flex-[1_1_320px] flex-col border-0 bg-transparent p-0 text-left font-body text-[14px] text-vv-ink phone:basis-full">
                <strong className="break-all">
                  #{o.rowNo} {o.pageUrl ?? o.domain}
                </strong>
                <span className="text-[13px] text-vv-body">
                  {o.foundVia.join(' ') || '—'} · AS {dash(o.authorityScore)} · {o.competitorMatches === null ? '—' : o.competitorMatches} matches · {o.how ? HOW_LABEL[o.how] : '—'} · {dash(o.cost)}
                  {o.why ? ` · ${o.why}` : ''}
                </span>
                {(o.nextAction || o.nextActionOn) && (
                  <span className="text-[13px] text-vv-body">
                    Next: {dash(o.nextAction)} · {day(o.nextActionOn)}
                  </span>
                )}
              </button>
              <span className="flex flex-wrap gap-x-4 gap-y-1">
                {TICKS.map(([k, label]) => (
                  <label key={k} className="flex items-center gap-1.5 text-[13px] text-vv-ink">
                    <input type="checkbox" className="h-4 w-4 accent-[#7C5CE6]" checked={o[k]} disabled={w.isPending} onChange={() => tick(o, k)} />
                    {label}
                    {k === 'live' && o.live && o.liveCheckedOn ? ` (${day(o.liveCheckedOn)})` : ''}
                  </label>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// ---- Local + premier --------------------------------------------------------------------------------------------

function ListCard({ title, hint, empty, rows, onAdd }: { title: string; hint: string; empty: string; rows: { id: string; main: string; sub: string; onOpen: () => void }[]; onAdd: () => void }) {
  return (
    <section className={CARD} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={CARD_TITLE}>{title}</h2>
        <button type="button" className={SMALL} onClick={onAdd}>
          + Add
        </button>
      </div>
      <p className="m-0 text-[14px] text-vv-body">{hint}</p>
      {rows.length === 0 ? (
        <p className={EMPTY}>{empty}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((r) => (
            <li key={r.id} className="border-0 border-t border-solid border-vv-line">
              <button type="button" onClick={r.onOpen} className="flex w-full flex-col border-0 bg-transparent px-0 py-2.5 text-left font-body text-[14px] text-vv-ink hover:bg-vv-lavender-50">
                <strong className="break-words">{r.main}</strong>
                <span className="text-[13px] text-vv-body">{r.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const YES_NO: [string, string][] = [['', 'Not known'], ['true', 'Yes'], ['false', 'No']]
const toBool = (v: unknown) => (v === 'true' ? true : v === 'false' ? false : null)
const yesNo = (v: boolean | null) => (v === null ? '—' : v ? 'yes' : 'no')

function Local({ s, open }: { s: LinksState; open: Open }) {
  const premier = (x: object, name?: string): LinkFormSpec => ({
    title: 'Premier link', op: 'premier-save', values: { kind: 'chamber', ...x }, removeKind: 'premier', removeName: name,
    fields: [
      { key: 'kind', label: 'Kind', type: 'select', options: PREMIER_KINDS.map((k) => [k.key, k.label]) },
      { key: 'name', label: 'Relationship / idea', type: 'text', required: true, max: 120 },
      { key: 'pageOrRoute', label: 'Public page or route in', type: 'text', max: 300 },
      { key: 'nextAction', label: 'Next action', type: 'text', max: 200 },
      { key: 'nextActionOn', label: 'Date', type: 'date', half: true },
    ],
  })
  const sponsor = (x: object, name?: string): LinkFormSpec => ({
    title: 'Sponsorship', op: 'sponsorship-save', prepare: (v) => ({ ...v, pagePublic: toBool(v.pagePublic), onMainSite: toBool(v.onMainSite) }), values: { status: 'considering', ...x }, removeKind: 'sponsorship', removeName: name,
    fields: [
      { key: 'cause', label: 'Event or cause', type: 'text', required: true, max: 120 },
      { key: 'tierCost', label: 'Tier + cost', type: 'text', half: true, max: 80 },
      { key: 'status', label: 'Status', type: 'select', half: true, options: [['considering', 'Considering'], ['committed', 'Committed'], ['done', 'Done']] },
      { key: 'why', label: 'Why support it', type: 'text', max: 300 },
      { key: 'pagePublic', label: 'Sponsor page is public', type: 'select', half: true, options: YES_NO },
      { key: 'onMainSite', label: 'On their main site', type: 'select', half: true, options: YES_NO },
      { key: 'staysUp', label: 'Stays up for', type: 'text', half: true, max: 60 },
      { key: 'shows', label: 'Shows', type: 'multi', options: [['name', 'Name'], ['logo', 'Logo'], ['profile', 'Profile'], ['link', 'Link']] },
    ],
  })
  const serp = (x: object, name?: string): LinkFormSpec => ({
    title: 'Search run', op: 'serp-save', values: { style: 'customer', runOn: todayHere(), ...x }, removeKind: 'serp', removeName: name,
    fields: [
      { key: 'search', label: 'Search', type: 'text', required: true, max: 200 },
      { key: 'style', label: 'Style', type: 'select', half: true, options: [['customer', 'Like a customer'], ['lister', 'Like a lister']] },
      { key: 'runOn', label: 'Date', type: 'date', half: true },
      { key: 'found', label: 'Promising pages (opportunity #)', type: 'text', max: 300 },
    ],
  })
  return (
    <>
      <ListCard title="Premier links" hint="Start with relationships they already have, plus an editorial idea." empty="No relationships yet." onAdd={() => open(premier({}))} rows={s.premier.map((x) => ({ id: x.id, main: x.name, sub: `${PREMIER_KINDS.find((k) => k.key === x.kind)?.label} · ${dash(x.pageOrRoute)} · next: ${dash(x.nextAction)} ${x.nextActionOn ? `(${day(x.nextActionOn)})` : ''}`, onOpen: () => open(premier(x, x.name)) }))} />
      <ListCard title="Sponsorships" hint={`Pick 2–3, lead with your heart · budget ${dash(s.settings.sponsorBudget)}`} empty="No sponsorships yet." onAdd={() => open(sponsor({}))} rows={s.sponsorships.map((x) => ({ id: x.id, main: x.cause, sub: `${x.status} · ${dash(x.tierCost)} · public page: ${yesNo(x.pagePublic)} · main site: ${yesNo(x.onMainSite)} · stays up: ${dash(x.staysUp)} · shows: ${x.shows.join(', ') || '—'}`, onOpen: () => open(sponsor(x, x.cause)) }))} />
      <ListCard title="Search log" hint="Like a customer ([service] in [city]) and like a lister ([industry] directory)." empty="No searches logged yet." onAdd={() => open(serp({}))} rows={s.serp.map((x) => ({ id: x.id, main: x.search, sub: `${x.style === 'customer' ? 'Like a customer' : 'Like a lister'} · ${day(x.runOn)} · found: ${dash(x.found)}`, onOpen: () => open(serp(x, x.search)) }))} />
    </>
  )
}

// ---- Pace + authority -------------------------------------------------------------------------------------------

function Pace({ s, open }: { s: LinksState; open: Open }) {
  const check = (x: object, name?: string): LinkFormSpec => ({
    title: 'Authority check', op: 'authority-save', values: { checkedOn: todayHere(), ...x }, removeKind: 'authority', removeName: name,
    fields: [
      { key: 'checkedOn', label: 'Checked on', type: 'date', half: true, required: true },
      { key: 'monthMark', label: 'Month', type: 'select', half: true, options: [['', '—'], ['3', '3'], ['6', '6'], ['9', '9'], ['12', '12']] },
      { key: 'authorityScore', label: 'Authority Score', type: 'number', half: true },
      { key: 'referringDomains', label: 'Referring domains', type: 'number', half: true },
      { key: 'backlinks', label: 'Backlinks', type: 'number', half: true },
      { key: 'note', label: 'Note', type: 'text', max: 300 },
    ],
  })
  return (
    <>
      <div className="grid grid-cols-3 gap-5 phone:grid-cols-1">
        <Tile label="Opportunity links checked live, last 7 days" value={s.liveThisWeek} />
        <Tile label="Weekly pace (target)" value={dash(s.settings.weeklyPace)} />
        <Tile label="Sponsorship budget" value={dash(s.settings.sponsorBudget)} />
      </div>
      <button type="button" className={`${SMALL} w-fit`} onClick={() => open(settingsForm(s))}>
        Edit pace, waves + budget
      </button>
      <ListCard title="Authority checks" hint="Typed in at month 3, 6, 9 and 12 (Semrush Domain Overview)." empty="No checks yet." onAdd={() => open(check({}))} rows={[...s.authority].reverse().map((x) => ({ id: x.id, main: `${day(x.checkedOn)}${x.monthMark ? ` · month ${x.monthMark}` : ''}`, sub: `Authority Score ${dash(x.authorityScore)} · referring domains ${dash(x.referringDomains)} · backlinks ${dash(x.backlinks)}${x.note ? ` · ${x.note}` : ''}`, onOpen: () => open(check(x, day(x.checkedOn))) }))} />
    </>
  )
}
