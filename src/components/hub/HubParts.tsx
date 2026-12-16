// Hub Overview sections (design SEO-Hub-Overview, Dec 16), top to bottom: date toggle, stat cards, Strongest SEO +
// highlights, Compare clients, SEO overview table, Biggest keyword moves, Needs you. Built on the app's tokens (light +
// dark). A number a source didn't send shows "—", never 0.
import type { MouseEvent, ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bone } from '../ui/Loading'
import { ScoreGauge, ShareDonut, CompareBars, TrendLine, type BarPair } from './HubCharts'
import { donutSlices } from '../../lib/hubCharts'
import { deltaText, guideDay, HELP_POINTS, pctChange, RANGE_TEXT, type HelpPick, type HubRow, type Highlight, type Strongest } from '../../lib/hubOverview'
import { agencyDate, agencyDateTime, agoText } from '../../lib/agencyTime'
import { scoreBand, scoreTone, SCORE_BANDS_TEXT } from '../../lib/siteData'
import { whyNot } from '../../lib/siteConnection'
import { PILL, siteLabel } from '../../lib/ui'
import type { NeedsYouItem } from '../../lib/needsYou'
import type { ClientSummary, HubBestPage, HubKeywordMove, HubRange, HubTrend } from '../../types/seo'

const fmt = (n: number) => n.toLocaleString('en-US')
const arrow = (pct: number) => (pct > 0 ? '▲' : pct < 0 ? '▼' : '')
const UP = 'text-vv-st-done-ink dark:text-vv-green'
const toneOf = (pct: number | null) => (pct === null ? 'text-vv-body' : pct < 0 ? 'text-vv-red' : UP)
const NUM = 'font-display font-semibold text-vv-purple-ink'
const BOX = 'box-border min-w-0 rounded-[18px] border border-solid border-vv-line bg-vv-surface'
const SECTION = 'box-border flex min-w-0 flex-col rounded-[22px] border border-solid border-vv-line bg-vv-surface p-6 phone:p-[18px]'
const H2 = 'm-0 font-display text-[26px] font-semibold leading-tight phone:text-[22px]'


// ---- 1. Date toggle -----------------------------------------------------------------------------------------------

export function RangeToggle({ value, onChange }: { value: HubRange; onChange: (r: HubRange) => void }) {
  const opts: [HubRange, string][] = [
    ['week', 'This week'],
    ['30d', '30 days'],
  ]
  return (
    <div role="group" aria-label="Date range" className="flex rounded-full border border-solid border-vv-toggle-line bg-vv-surface p-1">
      {opts.map(([r, label]) => (
        <button
          key={r}
          type="button"
          aria-pressed={value === r}
          onClick={() => onChange(r)}
          className={`min-h-10 cursor-pointer rounded-full border-0 px-4 font-body text-[13px] ${value === r ? 'bg-vv-ink font-semibold text-vv-surface' : 'bg-transparent font-medium text-vv-body hover:text-vv-ink'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// ---- 2. Stat cards ------------------------------------------------------------------------------------------------

export function HubStat({ label, value, caption, tone }: { label: string; value: number | string | null; caption: ReactNode; tone?: number | null }) {
  const empty = value === null
  return (
    <div className={`${BOX} flex flex-col px-[22px] py-5 phone:px-4 phone:py-4`}>
      <span className="text-[14px] text-vv-body phone:text-[13px]">{label}</span>
      <span className={`${NUM} mt-1.5 text-[40px] leading-none tracking-[-0.01em] phone:text-[30px] ${empty ? '!text-vv-muted' : ''}`}>{empty ? '—' : typeof value === 'number' ? fmt(value) : value}</span>
      <span className={`mt-2 text-[13px] leading-snug phone:text-[12px] ${tone === undefined || tone === null ? 'text-vv-muted' : `font-semibold ${toneOf(tone)}`}`}>{caption}</span>
    </div>
  )
}


export const StatBones = () => (
  <>
    {[0, 1, 2, 3, 4].map((i) => (
      <Bone key={i} className="h-[132px] rounded-[18px]" />
    ))}
  </>
)

// ---- 3. Strongest SEO + highlights --------------------------------------------------------------------------------

export function StrongestCard({ pick, range }: { pick: Strongest | null; range: HubRange }) {
  const t = RANGE_TEXT[range]
  const shell = 'box-border flex min-w-0 flex-[1.3_1_420px] flex-col gap-5 rounded-[22px] border border-solid border-vv-lavender-200 bg-vv-lavender-100 p-[26px] phone:p-[18px] dark:border-vv-line'
  if (!pick)
    return (
      <section className={shell} aria-label="Strongest SEO">
        <span className={`${PILL} self-start bg-vv-green text-vv-on-green tracking-[.04em]`}>★ STRONGEST SEO {t.strongest.toUpperCase()}</span>
        <p className="m-0 text-[15px] text-vv-body">No site checks in with an SEO score yet. Once a client’s site is connected, the strongest one shows here.</p>
      </section>
    )
  const { row, of } = pick
  const c = row.client
  const s = row.site!
  const score = s.score!
  const band = scoreBand(score)
  const day = guideDay(c.guide.current)
  const gsc = row.nums?.gsc ?? null
  const why = gsc ? `Best mix of SEO score, Google clicks and impressions (${pick.points} of 100).` : 'Best SEO score. Link Search Console to count clicks and impressions too.'
  const mixText = `Ranked by a mix, each 0–100, averaged: SEO score ${score}, clicks ${Math.round(pick.parts.clicks)} (share of the most clicks), impressions ${Math.round(pick.parts.impressions)} (share of the most impressions). ${SCORE_BANDS_TEXT}`
  return (
    <section className={shell} aria-labelledby="strongest-name">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className={`${PILL} bg-vv-green text-vv-on-green tracking-[.04em]`}>★ STRONGEST SEO {t.strongest.toUpperCase()}</span>
        <span className={`${PILL} bg-vv-surface font-semibold text-vv-purple-deep`}>#1 of {of} client{of === 1 ? '' : 's'}</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-0 flex-[1_1_240px]">
          <h2 id="strongest-name" className="m-0 font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.01em] text-vv-purple-ink phone:text-[28px]">
            {c.name}
          </h2>
          <div className="mt-1.5 text-[14px] text-vv-body">{[siteLabel(c.siteUrl), [c.city, c.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
          <p className="m-0 mt-3 text-[14px] leading-normal text-vv-ink">{why}</p>
        </div>
        <div className="box-border flex w-[170px] flex-none flex-col items-center gap-1.5 rounded-[18px] bg-vv-surface px-[18px] pb-3.5 pt-4 shadow-[0_6px_20px_rgba(91,63,214,0.10)]">
          <ScoreGauge score={score} />
          <span className="text-[13px] font-semibold">SEO score</span>
          <span className={`${PILL} !px-2.5 !py-0.5 ${band.tone}`}>{band.label} · #1</span>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2.5 phone-sm:grid-cols-1">
        <MiniTile label={`Google clicks · ${t.short}`}>
          <NumChip value={gsc ? gsc.clicks.now : null} pct={pctChange(gsc?.clicks)} />
        </MiniTile>
        <MiniTile label={`Impressions · ${t.short}`}>
          <NumChip value={gsc ? gsc.impressions.now : null} pct={pctChange(gsc?.impressions)} />
        </MiniTile>
        <MiniTile label="Sam’s 10 days">
          <div className={`${NUM} mt-1 text-[26px]`}>{day.label.split(' · ')[0]}</div>
          <ProgressBar value={day.progress} label={day.label} />
        </MiniTile>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <Link to={`/clients/${c.siteId}`} className="rounded-full bg-vv-purple px-5 py-3 text-[14px] font-semibold text-white no-underline hover:text-white dark:text-vv-on-green dark:hover:text-vv-on-green">
          Open client →
        </Link>
        <Link to={`/clients/${c.siteId}/results`} className="rounded-full border border-solid border-vv-lavender-200 bg-vv-surface px-5 py-3 text-[14px] font-semibold text-vv-purple-deep no-underline dark:border-vv-line">
          View report
        </Link>
        <span className="ml-auto text-[12px] text-vv-muted" title={mixText}>
          Ranked by SEO score + Google clicks + impressions
        </span>
      </div>
    </section>
  )
}

/** A big number with its % change chip; "—" when the source isn't linked. */
function NumChip({ value, pct }: { value: number | null; pct: number | null }) {
  return (
    <div className="mt-1 flex items-baseline gap-1.5">
      <span className={`${NUM} text-[26px]`}>{value === null ? '—' : fmt(value)}</span>
      {pct !== null && <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-bold ${pct < 0 ? 'bg-vv-red-100 text-vv-red' : 'bg-vv-st-done text-vv-st-done-ink'}`}>{`${arrow(pct)} ${Math.abs(pct)}%`}</span>}
    </div>
  )
}

function MiniTile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[14px] bg-vv-surface p-3.5">
      <div className="text-[12px] text-vv-body">{label}</div>
      {children}
    </div>
  )
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="mt-1.5 h-1.5 rounded-full bg-vv-lavender-100 dark:bg-vv-field-line" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className="h-full rounded-full bg-vv-purple" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  )
}

export function HighlightCards({ h, help, best, rows, range }: { h: { mostClicks: Highlight; mostImpressions: Highlight }; help: HelpPick; best: HubBestPage | undefined; rows: HubRow[]; range: HubRange }) {
  const t = RANGE_TEXT[range]
  const none = 'No Search Console linked yet'
  return (
    <section aria-label="Highlights" className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
      <HighlightCard title={`Most Google clicks · ${t.short}`} h={h.mostClicks} value={(v) => fmt(v)} none={none} />
      <HighlightCard title={`Most impressions · ${t.short}`} h={h.mostImpressions} value={(v) => fmt(v)} none={none} />
      <BestPageCard best={best} rows={rows} />
      <HelpCard help={help} />
    </section>
  )
}

/** The page with the most Google clicks across all clients (Search Console's last-28-days page list). */
function BestPageCard({ best, rows }: { best: HubBestPage | undefined; rows: HubRow[] }) {
  const client = best ? rows.find((r) => r.client.siteId === best.siteId)?.client : undefined
  const cls = 'box-border flex items-center justify-between gap-3 rounded-[18px] border border-solid border-vv-line bg-vv-surface px-5 py-[18px] no-underline'
  if (!best || !client)
    return (
      <div className={cls}>
        <div className="min-w-0">
          <div className="text-[12px] font-bold uppercase tracking-[.06em] text-vv-purple-deep">Best page · 28 days</div>
          <div className="mt-1 text-[16px] text-vv-muted">No page with Google clicks yet</div>
        </div>
        <div className="font-display text-[28px] font-semibold text-vv-muted">—</div>
      </div>
    )
  let path = best.url
  try {
    const u = new URL(best.url)
    path = (u.pathname || '/') + ([...u.searchParams.keys()].some((k) => k.startsWith('utm_')) ? ' (tagged link)' : '')
  } catch {
    /* keep the url as sent */
  }
  const pos = best.position === null ? null : best.position.toFixed(1)
  return (
    <Link to={`/clients/${client.siteId}/results`} className={`${cls} hover:border-vv-lavender`} title={`${best.url} · ${agencyDate(best.from)} – ${agencyDate(best.to)}`}>
      <div className="min-w-0">
        <div className="text-[12px] font-bold uppercase tracking-[.06em] text-vv-purple-deep">Best page · 28 days</div>
        <div className="mt-1 truncate text-[16px] font-semibold text-vv-ink">{path}</div>
        <div className="mt-0.5 truncate text-[12px] text-vv-body">{[client.name, `${fmt(best.impressions)} impressions`, pos && `avg position ${pos}`].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="text-right">
        <div className="font-display text-[28px] font-semibold text-vv-purple-ink">{fmt(best.clicks)}</div>
        <div className="text-[11px] text-vv-muted">clicks</div>
      </div>
    </Link>
  )
}

/** Needs the most help: the mix (SEO score + visitor drop + Needs you), with the reasons under the name. */
function HelpCard({ help }: { help: HelpPick }) {
  const why = `Picked from: SEO score under 75 (1 point per point), visitor drop (1 point per %, up to 50), site stopped checking in (${HELP_POINTS.stopped}), each Needs you item to fix (${HELP_POINTS.perOrangeItem}).`
  const inner = (
    <>
      <div className="min-w-0">
        <div className={`text-[12px] font-bold uppercase tracking-[.06em] ${help ? 'text-vv-red' : 'text-vv-purple-deep'}`}>Needs the most help</div>
        <div className={`mt-1 truncate text-[16px] font-semibold ${help ? 'text-vv-ink' : 'font-normal text-vv-muted'}`}>{help ? help.row.client.name : 'Nobody needs help right now'}</div>
        {help && <div className="mt-0.5 text-[12px] text-vv-body first-letter:uppercase">{help.reasons.join(' · ')}</div>}
      </div>
      <div className={`whitespace-nowrap font-display text-[28px] font-semibold ${help ? 'text-vv-red' : 'text-vv-muted'}`}>{help ? help.headline : '—'}</div>
    </>
  )
  const cls = `box-border flex items-center justify-between gap-3 rounded-[18px] px-5 py-[18px] no-underline ${help ? 'bg-vv-red-100' : 'border border-solid border-vv-line bg-vv-surface'}`
  return help ? (
    <Link to={`/clients/${help.row.client.siteId}/needs-you`} className={cls} title={why}>
      {inner}
    </Link>
  ) : (
    <div className={cls} title={why}>
      {inner}
    </div>
  )
}

function HighlightCard({ title, h, value, none, tone }: { title: string; h: Highlight; value: (v: number) => string; none: string; tone?: 'up' | 'down' }) {
  const down = tone === 'down' && h
  const inner = (
    <>
      <div className="min-w-0">
        <div className={`text-[12px] font-bold uppercase tracking-[.06em] ${down ? 'text-vv-red' : 'text-vv-purple-deep'}`}>{title}</div>
        <div className={`mt-1 truncate text-[16px] font-semibold ${h ? 'text-vv-ink' : 'font-normal text-vv-muted'}`}>{h ? h.row.client.name : none}</div>
      </div>
      <div className={`font-display text-[28px] font-semibold ${!h ? 'text-vv-muted' : tone === 'up' ? UP : down ? 'text-vv-red' : 'text-vv-purple-ink'}`}>{h ? value(h.value) : '—'}</div>
    </>
  )
  const cls = `box-border flex items-center justify-between gap-3 rounded-[18px] px-5 py-[18px] no-underline ${down ? 'bg-vv-red-100' : 'border border-solid border-vv-line bg-vv-surface'}`
  return h ? (
    <Link to={`/clients/${h.row.client.siteId}`} className={`${cls} hover:border-vv-lavender`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  )
}

// ---- 4. Compare clients -------------------------------------------------------------------------------------------

export function CompareClients({ rows, range, trend, trendPending, waiting, title = 'Compare clients' }: { rows: HubRow[]; range: HubRange; trend: HubTrend | null | undefined; trendPending: boolean; waiting: ClientSummary[]; title?: string }) {
  const t = RANGE_TEXT[range]
  const withVisitors = rows.filter((r) => r.connected && r.visitors)
  const total = withVisitors.reduce((s, r) => s + r.visitors!.now, 0)
  const ranked = [...withVisitors].sort((a, b) => b.visitors!.now - a.visitors!.now)
  const slices = donutSlices(
    ranked.map((r) => ({ siteId: r.client.siteId, name: r.client.name, value: r.visitors!.now })),
    rows.map((r) => r.client.siteId),
  )
  // "Last" bar: the stored number for the period before; a client without one is left out (nothing made up).
  const bars: BarPair[] = ranked.flatMap((r) => (r.visitors!.before === null ? [] : [{ siteId: r.client.siteId, name: r.client.name, now: r.visitors!.now, before: r.visitors!.before, pct: r.growth }]))
  const sub = waiting.length === 0 ? `${withVisitors.length} connected client${withVisitors.length === 1 ? '' : 's'}` : `${listNames(waiting.map((c) => c.name))} ${waiting.length === 1 ? 'shows' : 'show'} once connected`
  return (
    <section className={`${SECTION} gap-5`} aria-labelledby="compare-h">
      <div>
        <h2 id="compare-h" className={H2}>
          {title}
        </h2>
        <div className="mt-1 text-[13px] text-vv-muted">{sub}</div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5 phone:grid-cols-1">
        <ChartBox title="Share of visitors" sub={withVisitors.length ? `${t.now} · ${fmt(total)} total` : t.now}>
          {slices.length ? <ShareDonut slices={slices} total={total} /> : <Empty>No connected site sends visitors yet.</Empty>}
        </ChartBox>
        <ChartBox
          title={range === 'week' ? 'This week vs last week' : 'Last 30 days vs the 30 before'}
          sub="Visitors per client"
          legend={
            <div className="flex items-center gap-2.5 text-[12px] text-vv-body">
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px] bg-vv-field-line" />
                {range === 'week' ? 'Last' : 'Before'}
              </span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px] bg-vv-chart-clicks" />
                {range === 'week' ? 'This' : 'Last 30'}
              </span>
            </div>
          }
        >
          {bars.length ? <CompareBars rows={bars} nowLabel={t.now} beforeLabel={t.before} /> : <Empty>No site has sent two periods to compare yet.</Empty>}
        </ChartBox>
        <TrendBox trend={trend} pending={trendPending} />
      </div>
    </section>
  )
}

function TrendBox({ trend, pending }: { trend: HubTrend | null | undefined; pending: boolean }) {
  const w = trend?.weeks ?? []
  const last = w[w.length - 1]
  const prev = w[w.length - 2]
  const pct = last && prev ? pctChange({ now: last.total, before: prev.total }) : null
  const source =
    trend?.source === 'vibe'
      ? `Vibe SEO check-ins · ${trend.clients} site${trend.clients === 1 ? '' : 's'}`
      : trend?.source === 'ga4'
        ? `Google Analytics users (daily, added up) · ${trend.clients} client${trend.clients === 1 ? '' : 's'} · switches to Vibe SEO check-ins once 4 weeks are stored`
        : null
  return (
    <ChartBox title={`All visitors · ${w.length || 6} weeks`} sub={pct === null ? undefined : <span className={`font-semibold ${toneOf(pct)}`}>{deltaText(pct, 'this week')}</span>}>
      {pending && !trend ? (
        <Bone className="h-[170px] w-full rounded-xl" />
      ) : trend && w.length > 1 ? (
        <>
          <TrendLine weeks={w} firstLabel={`${w.length} wks ago`} lastLabel="This week" />
          <p className="m-0 text-[12px] leading-snug text-vv-muted">Source: {source}</p>
        </>
      ) : (
        <Empty>No weekly history yet. It builds from each site’s check-ins (4 weeks needed), or link Google Analytics on a client.</Empty>
      )}
    </ChartBox>
  )
}

function ChartBox({ title, sub, legend, children }: { title: string; sub?: ReactNode; legend?: ReactNode; children: ReactNode }) {
  return (
    <div className="box-border flex min-w-0 flex-col gap-3.5 rounded-[18px] border border-solid border-vv-line p-5">
      <div className="flex flex-wrap justify-between gap-2">
        <div>
          <div className="text-[16px] font-semibold">{title}</div>
          {sub && <div className="mt-0.5 text-[12px] text-vv-muted">{sub}</div>}
        </div>
        {legend}
      </div>
      {children}
    </div>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="m-0 py-6 text-[14px] text-vv-body">{children}</p>

function listNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
}

// ---- 5. SEO overview table ----------------------------------------------------------------------------------------

export function SeoOverviewTable({ rows, range, pending, failed }: { rows: HubRow[]; range: HubRange; pending: boolean; failed: boolean }) {
  const th = 'whitespace-nowrap bg-vv-lavender-50 px-3.5 py-3 text-left text-[11px] font-semibold uppercase tracking-[.08em] text-vv-body'
  const tip = 'cursor-help underline decoration-dotted underline-offset-4'
  return (
    <section className={`${SECTION} gap-4`} aria-labelledby="seo-ov">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="seo-ov" className={H2}>
          SEO overview
        </h2>
        <span className="text-[13px] text-vv-muted">Drops first · from each site’s daily Vibe SEO check-in</span>
      </div>
      {failed && (
        <p role="alert" className="m-0 text-[14px] font-semibold text-vv-red">
          Couldn’t load the site numbers. Try again in a moment.
        </p>
      )}
      {pending ? (
        <Bone className="h-40 w-full rounded-xl" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-separate border-spacing-0 overflow-clip rounded-[14px] text-[14px]">
            <thead>
              <tr>
                <th scope="col" className={`${th} w-[38%]`}>
                  Client
                </th>
                <th scope="col" className={`${th} w-[9%] !text-center`}>
                  <span className={tip} title={`${SCORE_BANDS_TEXT} Grey = the last score a site sent before it was disconnected.`}>
                    SEO score
                  </span>
                </th>
                <th scope="col" className={`${th} w-[13%] !text-right`}>
                  Visitors · {RANGE_TEXT[range].short}
                </th>
                <th scope="col" className={`${th} w-[11%] !text-right`}>
                  <span className={tip} title="Search Console, the same days ending on the last day Google has">
                    Google clicks
                  </span>
                </th>
                <th scope="col" className={`${th} w-[9%] !text-right`}>
                  <span className={tip} title="Search Console average position (lower is better)">
                    Avg position
                  </span>
                </th>
                <th scope="col" className={`${th} w-[9%] !text-right`}>
                  <span className={tip} title="Google Business Profile calls + direction requests, newest typed period">
                    GBP actions
                  </span>
                </th>
                <th scope="col" className={`${th} w-[11%]`}>
                  Last check-in
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7}className="px-3.5 py-4 text-vv-body">
                    No active clients yet.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <SeoRow key={r.client.siteId} r={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

const DASH = <span className="text-vv-muted">—</span>

function SeoRow({ r }: { r: HubRow }) {
  const navigate = useNavigate()
  const stop = (e: MouseEvent) => e.stopPropagation()
  const { client: c, site: s, nums } = r
  const on = r.connected
  const drop = r.growth !== null && r.growth < 0
  const dot = !on ? 'bg-vv-field-line' : drop ? 'bg-vv-red' : s?.stopped ? 'bg-[#d39b16]' : 'bg-vv-green'
  const dotWhy = !on ? 'Not connected' : drop ? 'Visitors down' : s?.stopped ? 'Stopped checking in' : 'Checking in'
  const td = 'border-0 border-b border-solid border-vv-line px-3.5 py-3.5 align-middle group-last:border-b-0'
  const gsc = nums?.gsc
  const at = s?.lastCheckinAt
  return (
    <tr onClick={() => navigate(`/clients/${c.siteId}`)} className="group cursor-pointer transition-colors hover:bg-vv-lavender-50 motion-reduce:transition-none">
      <th scope="row" className={`${td} text-left font-semibold`}>
        <span className="flex items-center gap-2">
          <span className={`h-2 w-2 flex-none rounded-full ${dot}`} role="img" aria-label={dotWhy} title={dotWhy} />
          <Link to={`/clients/${c.siteId}`} onClick={stop} className="whitespace-nowrap text-vv-ink no-underline hover:underline">
            {c.name}
          </Link>
        </span>
      </th>
      <td className={`${td} text-center`}>{s && s.score !== null ? <span className={`${PILL} ${on ? scoreTone(s.score) : 'bg-vv-st-todo text-vv-st-todo-ink'}`}>{s.score}</span> : DASH}</td>
      <td className={`${td} whitespace-nowrap text-right tabular-nums`}>
        {r.visitors ? (
          <>
            {fmt(r.visitors.now)}{' '}
            {r.growth !== null && (
              <span className={`text-[12px] font-semibold ${toneOf(r.growth)}`} title={`${fmt(r.visitors.before!)} the period before`}>
                {arrow(r.growth)} {Math.abs(r.growth)}%
              </span>
            )}
          </>
        ) : (
          DASH
        )}
      </td>
      <td className={`${td} text-right tabular-nums`} title={gsc ? `Search Console, up to ${agencyDate(gsc.to)}` : undefined}>
        {gsc ? fmt(gsc.clicks.now) : DASH}
      </td>
      <td className={`${td} text-right tabular-nums`}>{gsc?.position.now != null ? gsc.position.now.toFixed(1) : DASH}</td>
      <td className={`${td} text-right tabular-nums`} title={nums?.gbp ? `${agencyDate(nums.gbp.from)} – ${agencyDate(nums.gbp.to)}` : undefined}>
        {nums?.gbp ? fmt(nums.gbp.actions.now) : DASH}
      </td>
      <td className={`${td} whitespace-nowrap`}>
        {!on ? (
          <Link to={`/clients/${c.siteId}/site`} onClick={stop} className="text-[13px] font-semibold text-vv-purple-deep" title={s ? whyNot(s.state) : 'This client’s site isn’t connected yet'}>
            Connect site →
          </Link>
        ) : s?.stopped ? (
          <span className={`${PILL} bg-vv-orange-100 text-vv-orange-ink`} title={at ? `Last check-in ${agencyDateTime(at)}` : undefined}>
            Stopped{at ? ` · ${agoText(at)}` : ''}
          </span>
        ) : (
          <span className="text-vv-body" title={at ? `Last check-in ${agencyDateTime(at)}` : undefined}>
            {at ? agoText(at) : 'No check-in yet'}
          </span>
        )}
      </td>
    </tr>
  )
}

// ---- 6. Biggest keyword moves + Needs you -------------------------------------------------------------------------

export function KeywordMoves({ moves, days, names, pending }: { moves: HubKeywordMove[]; days: number; names: Map<string, string>; pending: boolean }) {
  return (
    <section className={`${SECTION} flex-[1_1_380px] gap-3.5`} aria-labelledby="moves-h">
      <h2 id="moves-h" className="m-0 font-display text-[24px] font-semibold leading-tight phone:text-[22px]">
        Biggest keyword moves
      </h2>
      <div className="-mt-1.5 text-[13px] text-vv-muted">Semrush Position Tracking · last {days} days</div>
      {pending ? (
        <Bone className="h-32 w-full rounded-xl" />
      ) : moves.length === 0 ? (
        <Empty>No position changes yet. They show after two Semrush Position Tracking imports on a client.</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {moves.map((m) => (
            <li key={`${m.siteId}-${m.keyword}`} className="flex justify-between gap-3 border-0 border-b border-solid border-vv-line py-3 last:border-b-0">
              <div className="min-w-0">
                <div className="font-semibold">{m.keyword}</div>
                <Link to={`/clients/${m.siteId}`} className="text-[13px] text-vv-muted no-underline hover:underline">
                  {names.get(m.siteId) ?? 'Client'}
                </Link>
              </div>
              <div className={`whitespace-nowrap font-bold ${m.change > 0 ? UP : 'text-vv-red'}`} title={`#${m.from} → #${m.to}`}>
                {m.change > 0 ? '▲' : '▼'} {Math.abs(m.change)} → #{m.to}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const TINT: Record<NeedsYouItem['tone'], { bg: string; dot: string }> = {
  red: { bg: 'bg-vv-red-100', dot: 'bg-vv-red' },
  orange: { bg: 'bg-vv-st-waiting dark:bg-vv-lavender-50', dot: 'bg-[#C88A04]' },
  purple: { bg: 'bg-vv-lavender-50', dot: 'bg-vv-purple' },
}

export function NeedsYouList({ items, pending }: { items: { item: NeedsYouItem; client: ClientSummary }[]; pending: boolean }) {
  return (
    <section className={`${SECTION} flex-[1_1_380px] gap-3.5`} aria-labelledby="needs-h">
      <h2 id="needs-h" className="m-0 font-display text-[24px] font-semibold leading-tight phone:text-[22px]">
        Needs you
      </h2>
      <div className="-mt-1.5 text-[13px] text-vv-muted">Most urgent first</div>
      {pending ? (
        <Bone className="h-32 w-full rounded-xl" />
      ) : items.length === 0 ? (
        <Empty>Nothing needs you right now.</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {items.map(({ item, client }) => (
            <li key={`${client.siteId}-${item.title}`}>
              <Link to={`/clients/${client.siteId}${item.path ? `/${item.path}` : ''}`} className={`flex items-start gap-3 rounded-[14px] p-3.5 text-vv-ink no-underline hover:brightness-[.98] ${TINT[item.tone].bg}`}>
                <span aria-hidden="true" className={`mt-[5px] h-2.5 w-2.5 flex-none rounded-full ${TINT[item.tone].dot}`} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{item.title}</span>
                  <span className="text-[13px] text-vv-body">
                    {client.name} · {item.where}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

