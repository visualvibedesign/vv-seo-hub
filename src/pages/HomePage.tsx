import { Link } from 'react-router'
import HeaderTools from '../components/layout/HeaderTools'
import { Bone } from '../components/ui/Loading'
import { HighlightCards, HubStat, KeywordMoves, NeedsYouList, RangeToggle, SeoOverviewTable, StatBones, StrongestCard } from '../components/hub/HubParts'
import { useClients } from '../hooks/useClients'
import { useHubRange } from '../hooks/useHubRange'
import { useHubOverview, useSiteOverview } from '../hooks/useSiteData'
import { useClientTemplateLabel } from '../hooks/useIndustries'
import { stepLabel, VISIBLE_GUIDE } from '../lib/guide'
import { hubNeedsYou, needsYouItems } from '../lib/needsYou'
import { deltaText, highlights, hubRows, mostHelp, pctChange, RANGE_TEXT, strongest, tableOrder } from '../lib/hubOverview'
import { agencyDate } from '../lib/agencyTime'
import { CARD, PILL, siteLabel } from '../lib/ui'
import type { ClientSummary, HubClientNumbers, HubRange } from '../types/seo'

// Hub Overview (/), design SEO-Hub-Overview (Dec 16): every SEO client, how they're doing, where they are in Sam's 10
// days, and what needs you next. Visitors / score / pages / check-in = each site's Vibe SEO check-in; Google clicks +
// position = Search Console; keywords = Semrush Position Tracking; GBP = typed periods. Nothing is faked: a source that
// isn't connected shows "—". Login is the shared team password, so there's no person's name to greet.

const RECENT = 3

function greeting(d = new Date()): string {
  const h = d.getHours()
  return h < 12 ? 'Good morning,' : h < 18 ? 'Good afternoon,' : 'Good evening,'
}

export default function HomePage() {
  const [range, setRange] = useHubRange()
  const q = useClients()
  const sites = useSiteOverview()
  const hub = useHubOverview(range)
  const t = RANGE_TEXT[range]

  const all = q.data ?? []
  const active = all.filter((c) => c.status === 'active')
  const rows = hubRows(active, sites.data, hub.data?.clients, range)
  const connected = rows.filter((r) => r.connected)
  const recent = [...all].filter((c) => c.status !== 'archived').sort((a, b) => b.counts.lastWorkedAt.localeCompare(a.counts.lastWorkedAt)).slice(0, RECENT)
  const needs = rows
    .flatMap((r) => [...hubNeedsYou(r, range), ...needsYouItems(r.client, r.site)].map((item) => ({ item, client: r.client })))
    .sort((a, b) => a.item.rank - b.item.rank || b.client.counts.lastWorkedAt.localeCompare(a.client.counts.lastWorkedAt))
    .slice(0, 6)
  const names = new Map(active.map((c) => [c.siteId, c.name]))
  const sitesPending = q.isPending || sites.isPending

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-[1_1_520px] flex-col">
          <span className="text-[14px] text-vv-muted">
            SEO Hub <span aria-hidden="true">›</span> <strong className="text-vv-ink">Overview</strong>
          </span>
          <h1 className="m-0 mb-1.5 mt-2.5 font-display text-[48px] font-semibold leading-[1.05] tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            {greeting()} <em className="font-medium text-vv-purple">team.</em>
          </h1>
          <p className="m-0 max-w-[720px] text-[16px] leading-normal text-vv-body">Every SEO client: how they’re doing, where they are in Sam’s 10 days, and what needs you next.</p>
        </div>
        <HeaderTools>
          <RangeToggle value={range} onChange={setRange} />
          <Link to="/clients/new" className="inline-flex min-h-[48px] items-center rounded-full bg-vv-green px-[22px] text-[15px] font-bold text-vv-on-green no-underline hover:text-vv-on-green">
            + Add client
          </Link>
        </HeaderTools>
      </header>

      {q.isError && (
        <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">
          Couldn’t load the clients. Try again in a moment.
        </p>
      )}
      {hub.isError && (
        <p role="alert" className="m-0 text-[14px] font-semibold text-vv-red">
          Couldn’t load the Search Console, Semrush and GBP numbers. Try again in a moment.
        </p>
      )}

      <section aria-label="Key numbers" className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4 phone:grid-cols-2 phone:gap-2.5">
        {sitesPending ? <StatBones /> : <KeyNumbers rows={rows} active={active} connected={connected.length} range={range} hub={hub.data?.clients} hubPending={hub.isPending} />}
      </section>

      <div className="flex flex-wrap gap-5">
        {sitesPending ? (
          <Bone className="h-[420px] min-w-0 flex-[1_1_420px] rounded-[22px]" />
        ) : (
          <>
            <StrongestCard pick={strongest(rows)} range={range} />
            <HighlightCards h={highlights(rows)} help={mostHelp(rows, (r) => needsYouItems(r.client, r.site))} best={hub.data?.bestPages[0]} rows={rows} range={range} />
          </>
        )}
      </div>

      <Link to="/compare" className="-my-2 self-end text-[15px] font-semibold text-vv-purple-deep underline">
        Compare clients ›
      </Link>

      <SeoOverviewTable rows={tableOrder(rows)} range={range} pending={sitesPending} failed={sites.isError} />

      <section className="flex flex-col gap-4" aria-labelledby="recent-h">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="recent-h" className="m-0 font-display text-[26px] font-semibold leading-tight phone:text-[22px]">
            Recently worked on
          </h2>
          <Link to="/clients" className="text-[15px] font-semibold text-vv-purple-deep underline">
            All clients ›
          </Link>
        </div>
        {q.isPending && <Bone className="h-[150px] rounded-[22px]" />}
        {q.isSuccess && recent.length === 0 && (
          <div className={`${CARD} items-start`}>
            <p className="m-0 text-[15px] text-vv-body">No clients yet.</p>
          </div>
        )}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(360px,1fr))] gap-4 phone:grid-cols-1">
          {recent.map((c) => (
            <RecentCard key={c.siteId} client={c} />
          ))}
        </div>
      </section>

      <div className="flex flex-wrap gap-5">
        <KeywordMoves moves={hub.data?.moves ?? []} days={hub.data?.movesDays ?? (range === 'week' ? 7 : 30)} names={names} pending={hub.isPending} />
        <NeedsYouList items={needs} pending={sitesPending} />
      </div>
      <span className="sr-only" aria-live="polite">
        {hub.isFetching ? `Loading ${t.short} numbers` : ''}
      </span>
    </>
  )
}

/** The 5 stat cards. Each says where its number comes from; no source = "—". */
function KeyNumbers({ rows, active, connected, range, hub, hubPending }: { rows: ReturnType<typeof hubRows>; active: ClientSummary[]; connected: number; range: HubRange; hub: HubClientNumbers[] | undefined; hubPending: boolean }) {
  const t = RANGE_TEXT[range]
  // Visitors: connected sites added up; % only over sites that also sent the period before.
  const withV = rows.filter((r) => r.visitors)
  const vNow = withV.reduce((s, r) => s + r.visitors!.now, 0)
  const vCmp = withV.filter((r) => r.visitors!.before !== null)
  const vPct = pctChange({ now: vCmp.reduce((s, r) => s + r.visitors!.now, 0), before: vCmp.length ? vCmp.reduce((s, r) => s + r.visitors!.before!, 0) : null })
  // Search Console clicks.
  const gsc = (hub ?? []).flatMap((h) => (h.gsc ? [h.gsc] : []))
  const gCmp = gsc.filter((g) => g.clicks.before !== null)
  const gPct = pctChange({ now: gCmp.reduce((s, g) => s + g.clicks.now, 0), before: gCmp.length ? gCmp.reduce((s, g) => s + g.clicks.before!, 0) : null })
  // Semrush: top 10 out of all keywords.
  const ranks = (hub ?? []).flatMap((h) => (h.ranks ? [h.ranks] : []))
  const keywords = active.reduce((n, c) => n + c.counts.keywords, 0)
  const tracked = active.reduce((n, c) => n + c.counts.tracked, 0)
  // GBP: newest typed period per client.
  const gbp = (hub ?? []).flatMap((h) => (h.gbp ? [h.gbp] : []))
  // A % only when every client typed the same period and the one before it: periods that differ don't add up to a trend.
  const samePeriod = gbp.length > 0 && gbp.every((g) => g.from === gbp[0].from && g.to === gbp[0].to)
  const gbpPct = samePeriod && gbp.every((g) => g.actions.before !== null) ? pctChange({ now: gbp.reduce((s, g) => s + g.actions.now, 0), before: gbp.reduce((s, g) => s + g.actions.before!, 0) }) : null
  const period = !gbp.length ? '' : samePeriod ? `${agencyDate(gbp[0].from)} – ${agencyDate(gbp[0].to)}` : 'newest typed period per client'
  const loading = hubPending ? 'Loading…' : null
  return (
    <>
      <HubStat label="Active clients" value={active.length} caption={active.length ? `${connected} connected · ${active.length - connected} to set up` : 'Add the first one'} />
      <HubStat label={range === 'week' ? 'Visitors this week' : 'Visitors · 30 days'} value={withV.length ? vNow : null} caption={withV.length ? deltaText(vPct, t.was) : 'No site sends visitors yet'} tone={withV.length ? vPct : null} />
      <HubStat label="Google clicks" value={gsc.length ? gsc.reduce((s, g) => s + g.clicks.now, 0) : null} caption={loading ?? (gsc.length ? deltaText(gPct, '· Search Console') : 'Search Console not linked')} tone={gsc.length ? gPct : null} />
      <HubStat label="Keywords in top 10" value={ranks.length ? ranks.reduce((s, r) => s + r.top10, 0) : null} caption={loading ?? (ranks.length ? `of ${keywords.toLocaleString('en-US')} · ${tracked.toLocaleString('en-US')} tracked in Semrush` : 'No Semrush import yet')} />
      <HubStat label="GBP calls + directions" value={gbp.length ? gbp.reduce((s, g) => s + g.actions.now, 0) : null} caption={loading ?? (gbp.length ? (gbpPct === null ? (samePeriod ? period : `Calls + directions · ${period}`) : `${deltaText(gbpPct, 'vs the period before')} · ${period}`) : 'No GBP numbers typed yet')} tone={gbpPct} />
    </>
  )
}

function RecentCard({ client: c }: { client: ClientSummary }) {
  const templateLabel = useClientTemplateLabel()
  const done = new Set(c.guide.doneSteps)
  const where = [siteLabel(c.siteUrl), [c.city, c.state].filter(Boolean).join(', '), `Template: ${templateLabel(c.industry)}`].filter(Boolean).join(' · ')
  return (
    <Link to={`/clients/${c.siteId}`} className={`${CARD} !flex-row items-center gap-5 text-vv-ink no-underline transition-colors hover:border-vv-lavender motion-reduce:transition-none phone:gap-4`}>
      <GuideRing done={done} current={c.guide.current} doneCount={c.guide.doneCount} />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h3 className="m-0 font-display text-[22px] font-semibold leading-tight">{c.name}</h3>
            <span className="text-[14px] text-vv-body">{where}</span>
          </div>
          <span className={`${PILL} bg-vv-green-100 text-vv-green-ink`}>{stepLabel(c.guide.current)}</span>
        </div>
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-[14px] text-vv-body">
          <Stat n={c.counts.keywords} label="keywords" />
          <Stat n={c.counts.tracked} label="tracked in Semrush" />
          <Stat n={c.counts.pages} label="pages planned" />
        </dl>
      </div>
    </Link>
  )
}

/** Sam's guide steps as a ring: one arc per step (done purple, current pink, rest lavender track), % done in the middle. */
function GuideRing({ done, current, doneCount }: { done: Set<number>; current: number; doneCount: number }) {
  const R = 40
  const C = 2 * Math.PI * R
  const total = VISIBLE_GUIDE.length // hidden steps (GBP care) aren't on the ring
  const seg = C / total
  const gap = 4
  const pct = Math.round((doneCount / total) * 100)
  return (
    <div className="relative h-[88px] w-[88px] flex-none phone:h-[80px] phone:w-[80px]" role="img" aria-label={`${doneCount} of ${total} guide steps done`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        {VISIBLE_GUIDE.map((s, i) => (
          <circle
            key={s.n}
            cx="50"
            cy="50"
            r={R}
            fill="none"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${seg - gap} ${C - seg + gap}`}
            strokeDashoffset={-i * seg}
            className={done.has(s.n) ? 'stroke-vv-purple' : s.n === current ? 'stroke-vv-avatar-pink' : 'stroke-vv-lavender-100 dark:stroke-vv-field-line'}
          >
            <title>{s.title}</title>
          </circle>
        ))}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <strong className="font-display text-[20px] font-semibold text-vv-ink phone:text-[18px]">{pct}%</strong>
        <span className="mt-1 text-[11px] text-vv-body">
          {doneCount}/{total} steps
        </span>
      </span>
    </div>
  )
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="flex gap-1.5">
      <dt className="sr-only">{label}</dt>
      <dd className="m-0">
        <strong className="text-vv-ink">{n.toLocaleString('en-US')}</strong> {label}
      </dd>
    </div>
  )
}
