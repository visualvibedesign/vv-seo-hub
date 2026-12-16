import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import HeaderTools from '../components/layout/HeaderTools'
import { Bone } from '../components/ui/Loading'
import { CompareClients, RangeToggle } from '../components/hub/HubParts'
import { BarList, CompareBars, GbpStack, UpDownBars } from '../components/hub/HubCharts'
import { useClients } from '../hooks/useClients'
import { useHubRange } from '../hooks/useHubRange'
import { useHubOverview, useSiteOverview } from '../hooks/useSiteData'
import { COLUMNS, extremes, MEASURES, measureRows, type ColKey } from '../lib/compare'
import { hubRows, pctChange, RANGE_TEXT, type HubRow } from '../lib/hubOverview'
import { needsYouItems } from '../lib/needsYou'
import { agencyDate } from '../lib/agencyTime'
import { PILL } from '../lib/ui'

// Compare clients (/compare, Angel Dec 16: "putting the compare clients in a tab in the sidebar … more analytics and
// all needed comparison to see what is going well and what's not"). Every active client side by side: a sortable
// scoreboard, best / worst per measure, visitors, Search Console + Semrush, raw GBP numbers. Same data and date toggle
// as the Overview; a source that isn't linked shows "—". GBP is as typed (no made-up GBP score, Angel's pick).

const SECTION = 'box-border flex min-w-0 flex-col gap-4 rounded-[22px] border border-solid border-vv-line bg-vv-surface p-6 phone:p-[18px]'
const H2 = 'm-0 font-display text-[26px] font-semibold leading-tight phone:text-[22px]'
const UP = 'text-vv-st-done-ink dark:text-vv-green'
const fmt = (n: number) => n.toLocaleString('en-US')

export default function ComparePage() {
  const [range, setRange] = useHubRange()
  const q = useClients()
  const sites = useSiteOverview()
  const hub = useHubOverview(range)
  const active = (q.data ?? []).filter((c) => c.status === 'active')
  const rows = hubRows(active, sites.data, hub.data?.clients, range)
  const waiting = rows.filter((r) => !r.connected).map((r) => r.client)
  const pending = q.isPending || sites.isPending

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col">
          <span className="text-[14px] text-vv-muted">
            SEO Hub <span aria-hidden="true">›</span> <strong className="text-vv-ink">Compare clients</strong>
          </span>
          <h1 className="m-0 mb-1.5 mt-2.5 font-display text-[48px] font-semibold leading-[1.05] tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            Compare <em className="font-medium text-vv-purple">clients.</em>
          </h1>
          <p className="m-0 max-w-[720px] text-[16px] leading-normal text-vv-body">Every SEO client side by side: what’s going well, what isn’t, and where each number comes from.</p>
        </div>
        <HeaderTools>
          <RangeToggle value={range} onChange={setRange} />
        </HeaderTools>
      </header>

      {(q.isError || sites.isError || hub.isError) && (
        <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">
          Some numbers couldn’t load. Try again in a moment.
        </p>
      )}

      {pending ? (
        <Bone className="h-[320px] rounded-[22px]" />
      ) : (
        <>
          <Scoreboard rows={rows} range={range} hubPending={hub.isPending} />
          <DoingWell rows={rows} range={range} />
          <CompareClients title="Visitors" rows={rows} range={range} trend={hub.data?.trend} trendPending={hub.isPending} waiting={waiting} />
          <SearchAndKeywords rows={rows} range={range} pending={hub.isPending} />
          <GbpCompare rows={rows} pending={hub.isPending} />
        </>
      )}
    </>
  )
}

// ---- Scoreboard ---------------------------------------------------------------------------------------------------

function Scoreboard({ rows, range, hubPending }: { rows: HubRow[]; range: HubRange; hubPending: boolean }) {
  const [sort, setSort] = useState<{ key: ColKey; dir: 1 | -1 }>({ key: 'score', dir: -1 })
  const needs = new Map(rows.map((r) => [r.client.siteId, needsYouItems(r.client, r.site).length]))
  const val = (r: HubRow, k: ColKey) => COLUMNS.find((c) => c.key === k)!.value(r, needs.get(r.client.siteId) ?? 0)
  const sorted = [...rows].sort((a, b) => {
    const va = val(a, sort.key)
    const vb = val(b, sort.key)
    if (va === null && vb === null) return a.client.name.localeCompare(b.client.name)
    if (va === null) return 1 // no number: always last
    if (vb === null) return -1
    return sort.dir * (va - vb) || a.client.name.localeCompare(b.client.name)
  })
  const vs = range === 'week' ? 'last week' : 'the 30 days before'
  const th = 'whitespace-nowrap bg-vv-lavender-50 px-3 py-3 align-bottom'
  const td = 'border-0 border-b border-solid border-vv-line px-3 py-3.5 align-middle group-last:border-b-0'
  return (
    <section className={SECTION} aria-labelledby="score-h">
      <div className="flex flex-col gap-1.5">
        <h2 id="score-h" className={H2}>
          Scoreboard
        </h2>
        {/* One legend line; green / red only ever means "better / worse than before" (Angel: tags were confusing). */}
        <p className="m-0 text-[13px] text-vv-body">
          <span className={`font-semibold ${UP}`}>▲ better</span> · <span className="font-semibold text-vv-red">▼ worse</span> than {vs} · avg position ▲ = moved up in Google ·{' '}
          <span className="text-vv-muted">click a heading to sort</span>
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] border-separate border-spacing-0 overflow-clip rounded-[14px] text-[14px]">
          <thead>
            <tr>
              <th scope="col" className={`${th} w-8 text-left text-[11px] font-semibold uppercase tracking-[.08em] text-vv-body`}>
                #
              </th>
              <th scope="col" className={`${th} text-left text-[11px] font-semibold uppercase tracking-[.08em] text-vv-body`}>
                Client
              </th>
              {COLUMNS.map((c) => {
                const on = sort.key === c.key
                return (
                  <th key={c.key} scope="col" className={`${th} text-right`} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                    <button
                      type="button"
                      onClick={() => setSort(on ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: c.higherIsBetter ? -1 : 1 })}
                      title={c.source}
                      className="group/h inline-flex cursor-pointer flex-col items-end gap-0.5 border-0 bg-transparent p-0 text-right font-body"
                    >
                      <span className={`text-[11px] font-semibold uppercase tracking-[.08em] group-hover/h:text-vv-ink ${on ? 'text-vv-ink' : 'text-vv-body'}`}>
                        {c.key === 'visitors' ? `Visitors · ${RANGE_TEXT[range].short}` : c.label}
                        <span aria-hidden="true" className={on ? 'text-vv-purple' : 'opacity-30'}>
                          {' '}
                          {on && sort.dir === 1 ? '↑' : '↓'}
                        </span>
                      </span>
                      <span className="text-[11px] font-normal normal-case tracking-normal text-vv-muted">{c.hint}</span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => (
              <tr key={r.client.siteId} className="group transition-colors hover:bg-vv-lavender-50">
                <td className={`${td} tabular-nums text-vv-muted`}>{i + 1}</td>
                <th scope="row" className={`${td} text-left`}>
                  <Link to={`/clients/${r.client.siteId}`} className="whitespace-nowrap text-[14px] font-semibold text-vv-ink no-underline hover:underline">
                    {r.client.name}
                  </Link>
                  <div className="mt-0.5 whitespace-nowrap text-[12px] font-normal text-vv-muted">{r.connected ? hostOf(r.client.siteUrl) : 'Site not connected'}</div>
                </th>
                {COLUMNS.map((c) => {
                  const v = c.value(r, needs.get(r.client.siteId) ?? 0)
                  const waitingHub = v === null && hubPending && ['clicks', 'position', 'top10', 'gbp'].includes(c.key)
                  return (
                    <td key={c.key} className={`${td} whitespace-nowrap text-right tabular-nums`}>
                      {waitingHub ? <Bone className="ml-auto h-4 w-10 rounded" /> : <Cell col={c.key} r={r} v={v} />}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** "visualvibedesign.com" from the saved site address. */
const hostOf = (url: string) => url.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')

/** The small line under a number: "▲ 50%". What it's compared with is said once, in the legend / heading. */
function Change({ d, unit = '' }: { d: number | null; unit?: string }) {
  if (d === null || d === 0) return null
  return (
    <div className={`text-[12px] font-semibold ${d > 0 ? UP : 'text-vv-red'}`}>
      {d > 0 ? '▲' : '▼'} {Math.abs(d)}
      {unit}
    </div>
  )
}

function Cell({ col, r, v }: { col: ColKey; r: HubRow; v: number | null }) {
  if (v === null) return <span className="text-vv-muted">—</span>
  const text = col === 'position' ? v.toFixed(1) : fmt(v)
  const num = col === 'needs' ? (
    <Link to={`/clients/${r.client.siteId}/needs-you`} className="text-vv-ink no-underline hover:underline">
      {text}
    </Link>
  ) : (
    text
  )
  let change: ReactNode = null
  let title: string | undefined
  if (col === 'visitors') change = <Change d={r.growth} unit="%" />
  if (col === 'clicks') change = <Change d={pctChange(r.nums?.gsc?.clicks)} unit="%" />
  if (col === 'position') {
    const p = r.nums?.gsc?.position
    // Places gained (▲ = moved up = the number went down), same as the Avg position card.
    const d = p && p.now !== null && p.before !== null ? Math.round((p.before - p.now) * 10) / 10 : null
    change = <Change d={d} />
  }
  if (col === 'top10') {
    const k = r.nums?.ranks
    // Semrush compares with the previous import, not with the toggle's range (said in the heading hint).
    change = <Change d={k && k.top10Before !== null ? k.top10 - k.top10Before : null} />
    title = k ? `of ${k.tracked} tracked · Semrush ${agencyDate(k.on)}` : undefined
  }
  if (col === 'gbp') title = r.nums?.gbp ? `${agencyDate(r.nums.gbp.from)} – ${agencyDate(r.nums.gbp.to)}` : undefined
  return (
    <div className="flex flex-col items-end gap-0.5" title={title}>
      <span className="text-[15px] font-semibold text-vv-ink">{num}</span>
      {change}
    </div>
  )
}

// ---- Doing well / not ---------------------------------------------------------------------------------------------

function DoingWell({ rows, range }: { rows: HubRow[]; range: HubRange }) {
  const vs = range === 'week' ? 'vs last week' : 'vs the 30 days before'
  // What each change is compared with (Semrush and GBP have their own "before").
  const tailOf: Record<string, string> = { visitors: vs, clicks: vs, position: vs, top10: 'vs the last Semrush import', gbp: 'vs the period typed before' }
  return (
    <section className={SECTION} aria-labelledby="well-h">
      <div className="flex flex-col gap-1.5">
        <h2 id="well-h" className={H2}>
          What’s going well, and what isn’t
        </h2>
        <p className="m-0 text-[13px] text-vv-body">
          Every client, best at the top · <span className={`font-semibold ${UP}`}>▲ green bar = went up</span> · <span className="font-semibold text-vv-red">▼ red bar = went down</span> · hover a row for details
        </p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-3 phone:grid-cols-1">
        {MEASURES.map((m) => {
          const { shown, missing } = measureRows(rows, m)
          const tail = tailOf[m.key] ?? ''
          const data = shown.map(({ row, value }) => ({ siteId: row.client.siteId, name: row.client.name, value }))
          return (
            <div key={m.key} className="box-border flex min-w-0 flex-col gap-3.5 rounded-[18px] border border-solid border-vv-line p-4">
              <div>
                <div className="text-[15px] font-semibold">{m.title}</div>
                <div className="text-[12px] text-vv-muted">
                  {m.source}
                  {tail && ` · ${tail}`}
                </div>
              </div>
              {!data.length ? (
                <p className="m-0 py-3 text-[14px] text-vv-muted">No numbers yet for any client.</p>
              ) : m.change ? (
                <UpDownBars rows={data} label={m.title} format={m.format} tail={tail} />
              ) : (
                <BarList rows={data} label={m.title} format={m.format} scaleMax={m.key === 'score' ? 100 : undefined} barClass="bg-[var(--vv-chart-soft)]" />
              )}
              {missing.length > 0 && data.length > 0 && <p className="m-0 mt-auto text-[12px] text-vv-muted">No data yet: {missing.join(', ')}</p>}
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ---- Search Console + Semrush -------------------------------------------------------------------------------------

function Box({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="box-border flex min-w-0 flex-col gap-3.5 rounded-[18px] border border-solid border-vv-line p-5">
      <div>
        <div className="text-[16px] font-semibold">{title}</div>
        <div className="mt-0.5 text-[12px] text-vv-muted">{sub}</div>
      </div>
      {children}
    </div>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="m-0 py-6 text-[14px] text-vv-body">{children}</p>

function SearchAndKeywords({ rows, range, pending }: { rows: HubRow[]; range: HubRange; pending: boolean }) {
  const t = RANGE_TEXT[range]
  const clicks = rows
    .flatMap((r) => (r.nums?.gsc && r.nums.gsc.clicks.before !== null ? [{ siteId: r.client.siteId, name: r.client.name, now: r.nums.gsc.clicks.now, before: r.nums.gsc.clicks.before, pct: pctChange(r.nums.gsc.clicks) }] : []))
    .sort((a, b) => b.now - a.now)
  const top = rows
    .flatMap((r) => (r.nums?.ranks ? [{ siteId: r.client.siteId, name: r.client.name, value: r.nums.ranks.top10, note: `of ${r.nums.ranks.tracked} tracked` }] : []))
    .sort((a, b) => b.value - a.value)
  return (
    <section className={SECTION} aria-labelledby="search-h">
      <h2 id="search-h" className={H2}>
        Google search + keywords
      </h2>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(320px,1fr))] gap-5 phone:grid-cols-1">
        <Box title={range === 'week' ? 'Google clicks: this week vs last week' : 'Google clicks: last 30 days vs the 30 before'} sub="Search Console, ending on the last day Google has">
          {pending ? <Bone className="h-40 w-full rounded-xl" /> : clicks.length ? <CompareBars rows={clicks} nowLabel={t.now} beforeLabel={t.before} /> : <Empty>No client has Search Console linked yet.</Empty>}
        </Box>
        <Box title="Keywords in the top 10" sub="Semrush Position Tracking, latest import per client">
          {pending ? <Bone className="h-40 w-full rounded-xl" /> : top.length ? <BarList rows={top} label="Keywords in the top 10" /> : <Empty>No Semrush import yet.</Empty>}
        </Box>
      </div>
    </section>
  )
}

// ---- Google Business Profile (raw numbers, as typed) --------------------------------------------------------------

function GbpCompare({ rows, pending }: { rows: HubRow[]; pending: boolean }) {
  const withGbp = rows.flatMap((r) => (r.nums?.gbp ? [{ r, g: r.nums.gbp }] : [])).sort((a, b) => b.g.actions.now - a.g.actions.now)
  const period = (g: { from: string; to: string }) => `${agencyDate(g.from)} – ${agencyDate(g.to)}`
  const cols = [
    { key: 'calls', label: 'Calls' },
    { key: 'directions', label: 'Directions' },
    { key: 'websiteClicks', label: 'Website clicks' },
    { key: 'views', label: 'Profile views' },
    { key: 'reviews', label: 'Reviews' },
    { key: 'rating', label: 'Rating' },
  ] as const
  const ext = new Map(cols.map((c) => [c.key, extremes(withGbp.map(({ g }) => g[c.key]), true)]))
  const th = 'whitespace-nowrap bg-vv-lavender-50 px-3.5 py-3 text-[11px] font-semibold uppercase tracking-[.08em] text-vv-body'
  const td = 'border-0 border-b border-solid border-vv-line px-3.5 py-3 align-middle group-last:border-b-0'
  return (
    <section className={SECTION} aria-labelledby="gbp-h">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="gbp-h" className={H2}>
          Google Business Profile
        </h2>
        <span className="text-[13px] text-vv-muted">As typed on each client’s Overview · newest period per client (periods can differ)</span>
      </div>
      {pending ? (
        <Bone className="h-40 w-full rounded-xl" />
      ) : !withGbp.length ? (
        <Empty>No GBP numbers typed yet. Add them on a client’s Overview › Local.</Empty>
      ) : (
        <>
          <Box title="Actions per client" sub="Calls, direction requests and website clicks">
            <GbpStack rows={withGbp.map(({ r, g }) => ({ siteId: r.client.siteId, name: r.client.name, calls: g.calls ?? 0, directions: g.directions ?? 0, websiteClicks: g.websiteClicks ?? 0, period: period(g) }))} />
          </Box>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-separate border-spacing-0 overflow-clip rounded-[14px] text-[14px]">
              <thead>
                <tr>
                  <th scope="col" className={`${th} text-left`}>
                    Client
                  </th>
                  <th scope="col" className={`${th} text-left`}>
                    Period
                  </th>
                  {cols.map((c) => (
                    <th key={c.key} scope="col" className={`${th} text-right`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {withGbp.map(({ r, g }) => (
                  <tr key={r.client.siteId} className="group">
                    <th scope="row" className={`${td} text-left font-semibold`}>
                      <Link to={`/clients/${r.client.siteId}`} className="whitespace-nowrap text-vv-ink no-underline hover:underline">
                        {r.client.name}
                      </Link>
                    </th>
                    <td className={`${td} whitespace-nowrap text-vv-body`}>{period(g)}</td>
                    {cols.map((c) => {
                      const v = g[c.key]
                      const e = ext.get(c.key)!
                      const tone = v === null ? '' : v === e.best ? 'bg-vv-st-done text-vv-st-done-ink' : v === e.worst ? 'bg-vv-red-100 text-vv-red' : ''
                      const text = v === null ? null : c.key === 'rating' ? v.toFixed(1) : fmt(v)
                      return (
                        <td key={c.key} className={`${td} text-right tabular-nums`}>
                          {text === null ? <span className="text-vv-muted">—</span> : tone ? <span className={`${PILL} !px-2 !py-0.5 text-[13px] ${tone}`}>{text}</span> : text}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

type HubRange = Parameters<typeof hubRows>[3]
