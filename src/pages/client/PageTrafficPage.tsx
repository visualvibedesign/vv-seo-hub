import { useState, type ReactNode } from 'react'
import { useClientContext } from '../../components/layout/ClientLayout'
import { Dash, LilacTable, PageHead, Panel, Tile } from '../../components/overview/OverviewParts'
import { SearchChart } from '../../components/overview/GoogleNumbers'
import Modal from '../../components/ui/Modal'
import Select from '../../components/ui/Select'
import { Bone, Spinner } from '../../components/ui/Loading'
import { usePageDetail, usePageTraffic, useSyncMetrics } from '../../hooks/useGoogle'
import { ApiError } from '../../lib/api'
import { agencyDate } from '../../lib/agencyTime'
import { ROLE_LABEL, ROLE_PILL } from '../../lib/keywordUi'
import { changeOf, ctrOf, isMissed, isNear, listRows, VIEWS, type PageListRow, type PageView } from '../../lib/pageTraffic'
import { pathOfUrl, scoreBand } from '../../lib/siteData'
import { BTN_GHOST, PILL } from '../../lib/ui'
import type { MetricRange, PageInfo, PageTraffic, PageTrafficRow } from '../../types/seo'

// Client › Pages (/clients/{site id}/page-traffic): which pages bring visits from Google and which don't (Angel,
// Dec 16). Search Console clicks = visits from Google search. Each page shows its name (the WordPress title the site
// sent, else its name in the plan, else made from the URL), never just the link. Lists: Top, Low, Missed chances,
// Almost page 1, Biggest drops / gains (rules in src/lib/pageTraffic.ts). Per page, when known: the plan's keyword,
// Semrush "wrong page" flags, and from the Vibe SEO check-in its SEO score, 30-day views and form leads. Click a page
// = its clicks over the range + top searches, live from Google. Nothing is guessed: unknown = "—" and why.

const RANGES: { value: MetricRange; label: string }[] = [
  { value: '28d', label: '28 days' },
  { value: '3m', label: '3 months' },
  { value: '12m', label: '12 months' },
]
const RANGE_WORDS: Record<MetricRange, string> = { '28d': '28 days', '3m': '3 months', '12m': '12 months' }
const SHOWN = 25
const n = (x: number) => x.toLocaleString('en-US')
const pct = (x: number | null) => (x === null ? <Dash /> : `${(x * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`)
const pos = (p: number | null) => (p === null ? <Dash /> : p.toLocaleString('en-US', { maximumFractionDigits: 1 }))
const SMALL_PILL = '!px-2 !py-0.5 !text-[11px]'

/** "+12" / "−3" / "same" vs the period before; "—" when that list wasn't pulled. */
function Change({ value }: { value: number | null }): ReactNode {
  if (value === null) return <Dash />
  if (value === 0) return <span className="text-vv-muted">same</span>
  return <span className={`font-semibold ${value > 0 ? 'text-vv-green-ink' : 'text-vv-red'}`}>{value > 0 ? `+${n(value)}` : `−${n(-value)}`}</span>
}

/** The plan's keyword for the page, in its role color, "+N" for the rest. */
function KeywordTag({ info }: { info: PageInfo }) {
  if (!info.keyword) return null
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className={`${ROLE_PILL[info.keyword.role]} ${SMALL_PILL} max-w-[260px] truncate`} title={`${ROLE_LABEL[info.keyword.role]} keyword in the plan`}>
        {info.keyword.text}
      </span>
      {info.moreKeywords > 0 && <span className="text-[11px] text-vv-muted">+{info.moreKeywords}</span>}
    </span>
  )
}

/** Semrush: Google shows this page for a keyword the plan gave to another page. */
function WrongPage({ info }: { info: PageInfo }) {
  if (!info.wrongFor.length) return null
  const [first, ...rest] = info.wrongFor
  return (
    <span className="text-[11px] font-semibold text-vv-orange-ink" title={info.wrongFor.map((w) => `“${w.keyword}” is planned for ${w.plannedPage}`).join('\n')}>
      ⚠ Google shows it for “{first.keyword}” (planned: {first.plannedPage}){rest.length ? ` +${rest.length} more` : ''}
    </span>
  )
}

/** Name (opens the details), path, keyword tag, wrong-page warning. */
function PageCell({ info, onOpen }: { info: PageInfo; onOpen?: () => void }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5">
      {onOpen ? (
        <button type="button" onClick={onOpen} className="cursor-pointer border-0 bg-transparent p-0 text-left font-body text-[13px] font-semibold text-vv-ink [overflow-wrap:anywhere] hover:text-vv-purple-deep hover:underline" title="See this page’s clicks and searches">
          {info.name}
        </button>
      ) : (
        <span className="font-semibold [overflow-wrap:anywhere]">{info.name}</span>
      )}
      <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-vv-muted">
        <span className="max-w-[300px] truncate" title={info.url}>
          {pathOfUrl(info.url)}
        </span>
        <a href={info.url} target="_blank" rel="noopener noreferrer" className="text-vv-purple-deep no-underline hover:underline" aria-label={`Open ${info.name} on the site`}>
          ↗
        </a>
      </span>
      <KeywordTag info={info} />
      <WrongPage info={info} />
    </span>
  )
}

function Score({ v }: { v: number | null }) {
  if (v === null) return <Dash />
  const b = scoreBand(v)
  return <span className={`${PILL} ${SMALL_PILL} ${b.tone}`} title={`${b.label} SEO score`}>{v}</span>
}

function Views({ info }: { info: PageInfo }) {
  if (info.views30 === null) return <Dash />
  const d = info.views30Before === null ? null : info.views30 - info.views30Before
  return (
    <span className="flex flex-col items-end">
      <span>{n(info.views30)}</span>
      {d !== null && d !== 0 && <span className={`text-[11px] font-semibold ${d > 0 ? 'text-vv-green-ink' : 'text-vv-red'}`}>{d > 0 ? `+${n(d)}` : `−${n(-d)}`}</span>}
    </span>
  )
}

/** Status pills shown in the Clicks cell's column on lists where they help. */
function Flags({ g, range }: { g: PageTrafficRow; range: MetricRange }) {
  const missed = isMissed(g, range)
  const near = isNear(g)
  if (!missed && !near) return null
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {near && <span className={`${PILL} ${SMALL_PILL} bg-vv-lavender-100 text-vv-purple-ink`}>Almost page 1</span>}
      {missed && <span className={`${PILL} ${SMALL_PILL} bg-vv-orange-100 text-vv-orange-ink`}>Low CTR</span>}
    </span>
  )
}

function PageTable({ d, view, rows, start, onOpen }: { d: PageTraffic; view: PageView; rows: PageListRow[]; start: number; onOpen: (r: PageTrafficRow) => void }) {
  const total = d.pages.reduce((s, p) => s + p.clicks, 0)
  const site = d.site.connected
  const leads = d.site.leadsDays !== null
  const head = [...(view === 'top' ? ['#'] : []), 'Page', 'Clicks', 'Change', 'Impressions', 'CTR', 'Avg. position', ...(site ? ['SEO score', 'Views · 30 d'] : []), ...(leads ? ['Leads'] : [])]
  const first = view === 'top' ? 1 : 0
  const right = head.map((_, i) => i).filter((i) => i > first)
  return (
    <LilacTable
      head={head}
      right={right}
      minWidth={site ? 1040 : 820}
      rows={rows.map(({ info, g }, i) => {
        const cells: ReactNode[] = []
        if (view === 'top') cells.push(<span className="text-vv-muted">{start + i + 1}</span>)
        cells.push(<PageCell info={info} onOpen={g ? () => onOpen(g) : undefined} />)
        if (g) {
          const share = total ? g.clicks / total : 0
          cells.push(
            <span className="flex flex-col items-end gap-1">
              <span className="font-semibold">{n(g.clicks)}</span>
              {view === 'top' && total > 0 && (
                <span className="flex items-center gap-1.5" title={`${(share * 100).toFixed(1)}% of all Google clicks`}>
                  <span className="h-1.5 w-[70px] overflow-hidden rounded-full bg-vv-lavender-50">
                    <span className="block h-full rounded-full bg-vv-chart-clicks" style={{ width: `${Math.max(2, share * 100)}%` }} />
                  </span>
                  <span className="w-9 text-[11px] text-vv-muted">{Math.round(share * 100)}%</span>
                </span>
              )}
              {view !== 'missed' && view !== 'near' && <Flags g={g} range={d.range} />}
            </span>,
            <Change value={changeOf(g)} />,
            n(g.impressions),
            pct(ctrOf(g)),
            pos(g.position),
          )
        } else {
          cells.push(<span className="font-semibold">0</span>, <Dash />, <span className={`${PILL} ${SMALL_PILL} bg-vv-orange-100 text-vv-orange-ink`}>Not in Google</span>, <Dash />, <Dash />)
        }
        if (site) cells.push(<Score v={info.score} />, <Views info={info} />)
        if (leads) cells.push(info.leads === null ? <Dash /> : info.leads ? <span className="font-semibold text-vv-green-ink">{n(info.leads)}</span> : <span className="text-vv-muted">0</span>)
        return cells
      })}
    />
  )
}

function Lists({ d, onOpen }: { d: PageTraffic; onOpen: (r: PageTrafficRow) => void }) {
  const [view, setView] = useState<PageView>('top')
  const [all, setAll] = useState(false)
  // Change lists need the period before; Low needs the full list (both come with a pull since Dec 16).
  const views = VIEWS.filter((v) => d.complete || (v.key !== 'drops' && v.key !== 'gains'))
  const counts = new Map(views.map((v) => [v.key, listRows(d, v.key).length]))
  const v = views.find((x) => x.key === view) ?? views[0]
  const rows = listRows(d, v.key)
  const empty: Record<PageView, string> = {
    top: 'Google showed no pages of this site in this range.',
    low: 'No pages to list.',
    missed: 'No page is seen a lot without clicks. Nice.',
    near: 'No page sits just below page 1 right now.',
    drops: 'No page lost clicks vs the period before.',
    gains: 'No page gained clicks vs the period before.',
  }
  return (
    <Panel flush title={v.title} sub={v.sub(d)}>
      <div className="flex flex-wrap gap-2 px-5 pb-3" role="group" aria-label="Lists">
        {views.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-pressed={v.key === x.key}
            onClick={() => {
              setView(x.key)
              setAll(false)
            }}
            className={`rounded-full border border-solid px-3.5 py-1.5 font-body text-[13px] font-semibold ${v.key === x.key ? 'border-vv-lavender bg-vv-lavender text-vv-ink' : 'border-vv-line bg-vv-surface text-vv-body hover:border-vv-lavender'}`}
          >
            {x.label} <span className="text-vv-muted">{n(counts.get(x.key) ?? 0)}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="m-0 border-0 border-t border-solid border-vv-line px-5 py-4 text-[13px] text-vv-body">{empty[v.key]}</p>
      ) : (
        <>
          <PageTable d={d} view={v.key} rows={all ? rows : rows.slice(0, SHOWN)} start={0} onOpen={onOpen} />
          {rows.length > SHOWN && (
            <div className="border-0 border-t border-solid border-vv-line px-5 py-3">
              <button type="button" className={`${BTN_GHOST} min-h-9 px-4 text-[13px]`} onClick={() => setAll((x) => !x)}>
                {all ? `Show top ${SHOWN}` : `Show all ${n(rows.length)}`}
              </button>
            </div>
          )}
        </>
      )}
    </Panel>
  )
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-vv-lavender-50 px-3.5 py-2.5">
      <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-vv-purple-ink">{label}</span>
      <span className="font-display text-[22px] font-semibold leading-tight">{value}</span>
      {note && <span className="text-[11px] text-vv-body">{note}</span>}
    </div>
  )
}

/** Click a page: its numbers, clicks over the range, top searches (live from Google), and what the site says. */
function PageDetailModal({ siteId, d, row, onClose }: { siteId: string; d: PageTraffic; row: PageTrafficRow | null; onClose: () => void }) {
  const q = usePageDetail(siteId, row?.url ?? null, d.from, d.to)
  const leads = d.site.leadsDays !== null
  return (
    <Modal open={!!row} title={row?.name ?? ''} onClose={onClose} wide="xl">
      {row && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <a href={row.url} target="_blank" rel="noopener noreferrer" className="w-fit text-[13px] text-vv-purple-deep no-underline [overflow-wrap:anywhere] hover:underline">
              {pathOfUrl(row.url)} ↗
            </a>
            <KeywordTag info={row} />
            <WrongPage info={row} />
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2">
            <Stat label="Clicks" value={n(row.clicks)} note={<Change value={changeOf(row)} />} />
            <Stat label="Impressions" value={n(row.impressions)} />
            <Stat label="CTR" value={pct(ctrOf(row))} />
            <Stat label="Avg. position" value={pos(row.position)} />
            {d.site.connected && <Stat label="SEO score" value={<Score v={row.score} />} />}
            {d.site.connected && <Stat label="Views · 30 d" value={row.views30 === null ? <Dash /> : n(row.views30)} note="The site’s own counter" />}
            {leads && <Stat label="Leads" value={row.leads === null ? <Dash /> : n(row.leads)} note={`Site forms · ${d.site.leadsDays} days`} />}
          </div>
          <p className="m-0 text-[12px] text-vv-body">
            Google search, {agencyDate(d.from!)} – {agencyDate(d.to!)}. Asked from Search Console just now.
          </p>
          {q.isPending ? (
            <Bone className="h-[230px]" />
          ) : q.error ? (
            <p className="m-0 text-[13px] font-semibold text-vv-red">{q.error instanceof ApiError && q.error.detail ? q.error.detail : 'Couldn’t load this page from Google.'}</p>
          ) : (
            <>
              <SearchChart series={q.data.series} shown={{ impressions: true, clicks: true }} baselineDay={null} />
              <div className="flex flex-col gap-2">
                <h3 className="m-0 font-display text-[18px] font-semibold">Top searches for this page</h3>
                {q.data.queries.length === 0 ? (
                  <p className="m-0 text-[13px] text-vv-body">Google lists no searches for this page in this range (it hides rare ones).</p>
                ) : (
                  <LilacTable
                    head={['Search', 'Clicks', 'Impressions', 'CTR', 'Avg. position']}
                    right={[1, 2, 3, 4]}
                    minWidth={560}
                    rows={q.data.queries.map((x) => [<span className="font-semibold">{x.query}</span>, n(x.clicks), n(x.impressions), pct(x.ctr), pos(x.position)])}
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

export default function PageTrafficPage() {
  const c = useClientContext()
  const [range, setRange] = useState<MetricRange>('28d')
  const [open, setOpen] = useState<PageTrafficRow | null>(null)
  const q = usePageTraffic(c.siteId, range)
  const sync = useSyncMetrics(c.siteId)
  const d = q.data
  const pulled = d?.from && d.to ? `Search Console · ${agencyDate(d.from)} – ${agencyDate(d.to)}` : 'Search Console'

  return (
    <>
      <PageHead lead="Pages," accent="best and weakest." sub="Which pages bring visits from Google search, which get none, and where the easy wins are. Click a page for its searches.">
        <Select
          label="Range"
          value={range}
          onChange={setRange}
          options={RANGES}
          wrapClassName="w-[150px]"
          className="min-h-10 rounded-full border border-solid border-vv-field-line bg-vv-surface py-0 pl-4 pr-3.5 font-body text-[13px] font-bold text-vv-ink"
        />
        {d?.linked && (
          <button type="button" className={`${BTN_GHOST} min-h-10 px-4 text-[13px]`} disabled={sync.isPending} onClick={() => sync.mutate()}>
            {sync.isPending && <Spinner />}
            {sync.isPending ? 'Pulling…' : 'Update numbers'}
          </button>
        )}
      </PageHead>
      {(sync.data?.errors.length ?? 0) > 0 && <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] text-vv-orange-ink">{sync.data!.errors.join(' · ')}</p>}
      {sync.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{sync.error instanceof ApiError && sync.error.detail ? sync.error.detail : 'Couldn’t pull the numbers.'}</p>}

      {q.isPending ? (
        <div className="flex flex-col gap-3">
          <Bone className="h-[110px]" />
          <Bone className="h-[360px]" />
        </div>
      ) : q.error ? (
        <p className="m-0 text-[13px] font-semibold text-vv-red">{q.error instanceof ApiError && q.error.detail ? q.error.detail : 'Couldn’t load the pages.'}</p>
      ) : !d?.linked ? (
        <Panel dashed title="Link Search Console first" sub="Pages uses the Search Console numbers: link it under Sources on the Overview." />
      ) : !d.to ? (
        <Panel dashed title="No page numbers yet" sub="Click “Update numbers” to pull this client’s Search Console pages." />
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
            <Tile tone="purple" label="Pages in Google" value={n(d.pages.length)} note={pulled} />
            <Tile tone="green" label="Pages with visits" value={n(d.pages.filter((p) => p.clicks > 0).length)} note={`At least 1 click · ${RANGE_WORDS[range]}`} />
            <Tile tone="orange" label="Not in Google" value={d.complete ? n(d.unseen.length) : '—'} note={d.complete ? 'Live pages Google didn’t show' : 'Click “Update numbers” to get every page'} />
            <Tile tone="pink" label="Missed chances" value={n(d.pages.filter((p) => isMissed(p, range)).length)} note="Seen a lot, clicked little" />
            <Tile tone="purple" label="Almost page 1" value={n(d.pages.filter(isNear).length)} note="Average position 8–20" />
          </div>
          {!d.complete && (
            <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] text-vv-orange-ink">
              These are the top 25 pages from the last pull. Click “Update numbers” once to get every page, the pages Google didn’t show, and the change vs the period before.
            </p>
          )}
          {!d.site.connected && <p className="m-0 text-[12px] text-vv-body">SEO score, page views and leads per page show once the site is connected (coming soon).</p>}
          <Lists key={range} d={d} onOpen={setOpen} />
          <PageDetailModal siteId={c.siteId} d={d} row={open} onClose={() => setOpen(null)} />
        </>
      )}
    </>
  )
}
