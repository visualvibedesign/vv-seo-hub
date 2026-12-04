import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { SiteSwitch, StagingNote } from '../../components/client/SiteSwitch'
import { useClientContext } from '../../components/layout/ClientLayout'
import { Dash, PageHead, Panel, Tile } from '../../components/overview/OverviewParts'
import { Checklist, NextMovesBody, ScoreTrend, TodoList, WeekBody } from '../../components/overview/SiteWeekParts'
import { LiveText } from '../../components/pages/LiveVsPlan'
import { Bone } from '../../components/ui/Loading'
import Icon from '../../components/ui/Icon'
import Select from '../../components/ui/Select'
import { usePages } from '../../hooks/usePages'
import { useSiteData } from '../../hooks/useSiteData'
import { useSiteKind } from '../../hooks/useSiteKind'
import { agencyDate, agencyDateTime } from '../../lib/agencyTime'
import { ApiError } from '../../lib/api'
import { clientPath, strategyPath } from '../../lib/clientSetup'
import { pageListNote, whyNot } from '../../lib/siteConnection'
import { comparePage, counterOldEnough, HIDDEN, isTemplate, LOSING_MIN, losingVisits, matchPages, META_LEN, noVisits, pageIssues, pathOfUrl, planState, textLength, TITLE_LEN, type FieldCompare, type Issue, type PlanState } from '../../lib/siteData'
import { BTN_GHOST, PILL, siteLabel } from '../../lib/ui'
import type { ClientDetail, LivePage, SiteData, SiteKind, SitePage } from '../../types/seo'

// Client Overview › Site check (/clients/{site id}/site-check): every live page the site sent, checked against the plan.
// Design: docs/design/overview/SiteCheck.dc.html. From the Vibe SEO check-in: title, meta, keyphrase, missing alt,
// noindex, duplicates, QA summary. Pick what to show from the dropdown; a page's path opens it on the site.

type Row = { key: string; live: LivePage | null; plan: SitePage | null; fields: FieldCompare[]; issues: Issue[]; state: PlanState }

function rowsOf(d: SiteData, plan: SitePage[], siteUrl: string, liveUrl: string): Row[] {
  const { byPlan, byLive } = matchPages(plan, d.pages, siteUrl, liveUrl)
  const live = d.pages.map((l): Row => {
    const p = byLive.get(l.id) ?? null
    const fields = comparePage(p, l, siteUrl, d.seoPlugin, liveUrl)
    return { key: `l${l.id}`, live: l, plan: p, fields, issues: pageIssues(l, p, fields, d.dups ?? []), state: planState(fields, p) }
  })
  const waiting = plan.filter((p) => !byPlan.has(p.id)).map((p): Row => ({ key: `p${p.id}`, live: null, plan: p, fields: [], issues: [], state: p.status === 'live' && d.listAt && !d.cut ? 'notfound' : 'planned' }))
  return [...live, ...waiting]
}

const has = (kind: Issue['kind']) => (r: Row) => r.issues.some((i) => i.kind === kind)
/** `views` filters only show once the site sends page views; "No visits" only once its counter is old enough. */
const FILTERS: { key: string; label: string; views?: 'any' | 'old'; test: (r: Row, counterOk: boolean) => boolean }[] = [
  { key: 'all', label: 'All pages', test: () => true },
  { key: 'problems', label: 'Problems', test: (r) => r.issues.some((i) => i.level === 'problem') },
  { key: 'meta', label: 'Missing meta', test: has('meta') },
  { key: 'keyphrase', label: 'Missing keyphrase', test: has('keyphrase') },
  { key: 'alt', label: 'Missing alt', test: has('alt') },
  { key: 'dup', label: 'Duplicates', test: has('dup') },
  { key: 'losing', label: 'Losing visits', views: 'any', test: (r) => !!r.live && losingVisits(r.live) },
  { key: 'novisits', label: 'No visits in 30 days', views: 'old', test: (r, ok) => !!r.live && noVisits(r.live, ok) },
]

export default function SiteCheckPage() {
  const c = useClientContext()
  const { kind, url, setKind } = useSiteKind(c)
  return <SiteCheck key={`${c.siteId} ${url}`} client={c} kind={kind} siteUrl={url} setKind={setKind} />
}

function SiteCheck({ client: c, kind, siteUrl, setKind }: { client: ClientDetail; kind: SiteKind; siteUrl: string; setKind: (k: SiteKind) => void }) {
  const { siteId, siteUrl: liveUrl } = c
  const pagesQ = usePages(siteId)
  const dataQ = useSiteData(siteId, kind)
  const [filter, setFilter] = useState('all')
  const d = dataQ.data
  const plan = pagesQ.data?.pages
  const rows = useMemo(() => (d && plan ? rowsOf(d, plan, siteUrl, liveUrl) : []), [d, plan, siteUrl, liveUrl])
  const problem = dataQ.error ?? pagesQ.error
  const site = siteLabel(siteUrl)
  const checked = Boolean(d?.listAt && plan) // both loaded, so a count is never a passing 0
  const hasViews = (d?.pages ?? []).some((p) => p.views30 !== null)
  const counterOk = Boolean(d && counterOldEnough(d))
  const filters = FILTERS.filter((f) => !f.views || (hasViews && (f.views === 'any' || counterOk)))
  const pick = filters.find((f) => f.key === filter) ?? filters[0]!
  const shown = rows.filter((r) => pick.test(r, counterOk))
  const count = (level: Issue['level']) => rows.reduce((n, r) => n + r.issues.filter((i) => i.level === level).length, 0)
  const known = (d?.pages ?? []).filter((p) => p.indexed !== null)

  return (
    <>
      <PageHead
        lead="Site check,"
        accent="page by page."
        sub={d?.listAt ? `${d.pages.length} ${kind === 'live' ? 'live ' : ''}page${d.pages.length === 1 ? '' : 's'} from ${site} · sent ${agencyDateTime(d.listAt)} (Manila), checked against the site plan` : `${site} · its pages show here once the site sends them`}
      >
        {c.staging && <SiteSwitch kind={kind} onChange={setKind} />}
      </PageHead>
      {kind === 'staging' && <StagingNote />}
      {problem && (
        <p role="alert" className="m-0 text-[14px] font-semibold text-vv-red">
          {problem instanceof ApiError && problem.detail ? problem.detail : 'Couldn’t load the site check. Try again in a moment.'}
        </p>
      )}
      {d && <ConnectionNote d={d} siteId={siteId} kind={kind} />}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <Tile
          label="SEO score"
          value={d?.summary?.score ?? <Dash />}
          note={
            <span className="flex flex-col">
              <span>Out of 100, from Vibe SEO</span>
              <Checklist s={d?.summary} />
              <ScoreTrend score={d?.week?.score} />
            </span>
          }
          tone="purple"
        />
        <Tile label="Problems" value={checked ? count('problem') : <Dash />} note="Missing meta, duplicates, noindex" tone="pink" />
        <Tile label="Warnings" value={checked ? count('warning') : <Dash />} note="Keyphrase, alt, lengths, differs" tone="orange" />
        <Tile label="Set to noindex" value={known.length ? known.filter((p) => p.indexed === false).length : <Dash />} note="On the page itself" tone="green" />
      </div>

      {checked && (
        <div className="flex items-center gap-2.5">
          <span className="text-[13px] font-semibold text-vv-body">Show</span>
          <Select
            label="Show"
            onChange={setFilter}
            value={pick.key}
            options={filters.map((f) => ({ value: f.key, label: `${f.label} · ${f.key === 'dup' && d?.dups === null ? '—' : rows.filter((r) => f.test(r, counterOk)).length}` }))}
            wrapClassName="w-[240px] max-w-full"
            className="min-h-10 rounded-full border border-solid border-vv-field-line bg-vv-surface py-0 pl-4 pr-3.5 font-body text-[13px] font-bold text-vv-ink"
          />
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)] items-start gap-4 [@media(max-width:1100px)]:grid-cols-1">
        <Panel flush title="Pages" sub={checked ? `${kind === 'live' ? 'Live pages' : 'Staging pages'}, then planned pages that aren’t on the site` : 'From the plan · live columns fill in once the site sends its pages'}>
          {(pagesQ.isPending || dataQ.isPending) && !problem && <Bone className="m-5 h-40 rounded-[14px]" />}
          {d && plan && rows.length === 0 && (
            <p className="m-0 px-5 pb-5 text-[13px] text-vv-body">
              No pages yet. Planned ones come from{' '}
              <Link to={strategyPath(siteId, 'keywords/clusters')} className="font-semibold text-vv-purple-deep">
                Clusters
              </Link>
              .
            </p>
          )}
          {rows.length > 0 && shown.length === 0 && <p className="m-0 px-5 pb-5 text-[13px] text-vv-body">No pages here.</p>}
          {shown.length > 0 && <PagesTable rows={shown} />}
          {d && d.goneCount > 0 && (
            <details className="border-0 border-t border-solid border-vv-line px-5 py-3 text-[13px]">
              <summary className="cursor-pointer font-semibold">
                {d.goneCount} page{d.goneCount === 1 ? '' : 's'} no longer on the site
              </summary>
              <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-vv-body">
                {d.gone.map((g) => (
                  <li key={g.url} className="[overflow-wrap:anywhere]">
                    {pathOfUrl(g.url)} · since {agencyDateTime(g.at)}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="m-0 border-0 border-t border-solid border-vv-line px-5 py-3 text-[12px] text-vv-body">
            Rules from Sam’s playbook: title 50–60 characters, meta 150–160 ending with a call to action. “—” = the site doesn’t send it{d?.cut ? '. The site has more pages than it sends, so some may be left out' : ''}. Noindex: only what’s set on the page itself. Site-wide noindex defaults aren’t seen: check Search Console.
          </p>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          {d && <FromPlugin d={d} />}
          {d && checked && <ToWorkOn rows={rows} counterOk={counterOk} hasViews={hasViews} />}
          {d && (
            <Panel title="This week" sub={kind === 'live' ? 'From the site’s weekly report' : 'From the staging site’s weekly report'}>
              <WeekBody w={d.week} siteUrl={siteUrl} checkedIn={Boolean(d.lastCheckinAt)} />
            </Panel>
          )}
          {d?.week && (
            <Panel title="Next moves from the site" sub="Quick wins and link ideas from the site’s weekly report">
              <NextMovesBody w={d.week} />
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}

/** Not connected: say so and why, and that what's shown is the last thing the site sent. */
function ConnectionNote({ d, siteId, kind }: { d: SiteData; siteId: string; kind: SiteKind }) {
  const note = pageListNote(d)
  if (d.state === 'connected' && !note) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-vv-orange-100 px-4 py-3 text-[14px] text-vv-orange-ink">
      <span>
        {note ?? `Not connected. ${whyNot(d.state)}`}
        {d.state !== 'connected' && d.lastCheckinAt && d.listAt && ` This is what it last sent, on ${agencyDateTime(d.lastCheckinAt)} (Manila).`}
      </span>
      <Link to={`${clientPath(siteId, 'site')}${kind === 'staging' ? '?on=staging' : ''}`} className={`${BTN_GHOST} min-h-10 px-4 text-[13px]`}>
        Site connection
      </Link>
    </div>
  )
}

const GOOD = 'bg-vv-st-done text-vv-st-done-ink'
const WARN = 'bg-vv-orange-100 text-vv-orange-ink'
const BAD = 'bg-vv-pink-100 text-vv-pink-ink'
const Chip = ({ cls, children }: { cls: string; children: React.ReactNode }) => <span className={`${PILL} !px-2.5 !py-0.5 ${cls}`}>{children}</span>

/** A title's or meta's length, or why there's none. */
function Length({ value, missing, range }: { value: string | null; missing: boolean; range: readonly [number, number] }) {
  if (value === HIDDEN) return <span className="italic text-vv-body">hidden</span>
  if (value === null) return missing ? <Chip cls={BAD}>Missing</Chip> : <Dash />
  if (isTemplate(value)) return <Chip cls="bg-vv-st-todo text-vv-st-todo-ink">Template</Chip>
  const n = textLength(value)
  return <Chip cls={n >= range[0] && n <= range[1] ? GOOD : WARN}>{n}</Chip>
}

function PagesTable({ rows }: { rows: Row[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-vv-lavender-50 text-left text-[11px] uppercase tracking-[0.05em] text-vv-purple-ink">
            {['Page', 'Title', 'Meta', 'Keyphrase', 'No alt', 'Views 30d', 'Noindex'].map((h) => (
              <th key={h} scope="col" className="px-2 py-2.5 font-bold first:pl-5 last:pr-5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const l = r.live
            const f = (k: FieldCompare['key']) => r.fields.find((x) => x.key === k)
            const dup = r.issues.some((i) => i.kind === 'dup')
            return (
              // A live page's whole row opens it in a new tab (the path link is there for keyboard / middle-click).
              <tr
                key={r.key}
                onClick={l ? () => window.open(l.url, '_blank', 'noopener,noreferrer') : undefined}
                title={l ? 'Open the page on the site' : undefined}
                className={`border-0 border-t border-solid border-vv-line ${l ? 'cursor-pointer hover:bg-vv-lavender-50' : ''}`}
              >
                <td className="max-w-[230px] py-2.5 pl-5 pr-2">
                  {l ? (
                    <a href={l.url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="font-semibold text-vv-ink no-underline hover:text-vv-purple-deep hover:underline [overflow-wrap:anywhere]">
                      {pathOfUrl(l.url)}
                    </a>
                  ) : (
                    <span className="font-semibold text-vv-ink [overflow-wrap:anywhere]">{r.plan?.name}</span>
                  )}
                  <div className="text-[11px] text-vv-body">{l ? <LiveText value={l.title} /> : 'In the plan'}</div>
                </td>
                <td className="px-2 py-2.5">{l ? <Length value={l.seoTitle} missing={false} range={TITLE_LEN} /> : <Dash />}</td>
                <td className="px-2 py-2.5">{l ? <Length value={l.meta} missing={f('meta')!.missing} range={META_LEN} /> : <Dash />}</td>
                <td className="max-w-[160px] px-2 py-2.5">
                  {!l ? (
                    <Dash />
                  ) : f('keyphrase')!.missing ? (
                    <Chip cls={WARN}>Missing</Chip>
                  ) : l.keyphrase === HIDDEN ? (
                    <span className="italic text-vv-body">hidden</span>
                  ) : (
                    <span className="flex flex-col items-start gap-1">
                      <LiveText value={l.keyphrase} />
                      {dup && <Chip cls={BAD}>Duplicate</Chip>}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 tabular-nums">{l && l.missingAlt !== null ? l.missingAlt > 0 ? <Chip cls={WARN}>{l.missingAlt}</Chip> : 0 : <Dash />}</td>
                <td className="px-2 py-2.5 tabular-nums">{l && l.views30 !== null ? <Views l={l} /> : <Dash />}</td>
                <td className="py-2.5 pl-2 pr-5">{l && l.indexed !== null ? l.indexed ? <span className="text-vv-muted">No</span> : <Chip cls={BAD}>Yes</Chip> : <Dash />}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Site-wide numbers as the site reports them. */
function FromPlugin({ d }: { d: SiteData }) {
  const byId = new Map(d.pages.map((p) => [p.id, p]))
  const s = d.summary
  const pages = s?.pages
  return (
    <Panel title="From the plugin" sub={`SEO plugin: ${d.seoPlugin ?? '—'}`}>
      <div className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className={HEAD}>Whole site</span>
          <span className="text-[13px] text-vv-body">
            <strong className="font-display text-[22px] font-semibold text-vv-ink tabular-nums">{pages == null ? '—' : pages.toLocaleString('en-US')}</strong> pages
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 border-0 border-t border-solid border-vv-line pt-3.5">
        <span className={HEAD}>To do</span>
        <TodoList s={s} />
      </div>

      <div className="flex flex-col gap-2.5 border-0 border-t border-solid border-vv-line pt-3.5">
        <span className={HEAD}>Pages sharing a keyphrase</span>
        {d.dups === null ? (
          <Dash />
        ) : d.dups.length === 0 ? (
          <span className="flex items-center gap-2 text-[13px] font-semibold text-vv-green-ink">
            <Icon name="check" className="h-4 w-4" />
            No duplicates
          </span>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
            {d.dups.map((x) => (
              <li key={x.keyphrase} className="rounded-[12px] bg-vv-pink-100 px-3 py-2 [overflow-wrap:anywhere]">
                <strong className="text-vv-pink-ink">{x.keyphrase}</strong>
                <span className="block text-[12px] text-vv-body">{x.ids.map((id) => (byId.has(id) ? pathOfUrl(byId.get(id)!.url) : `page ${id}`)).join(' · ')}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2.5 border-0 border-t border-solid border-vv-line pt-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className={HEAD}>Last QA scan</span>
          {d.qa && (
            <span className="text-right text-[12px] text-vv-body">
              {d.qa.scanned_at ? agencyDateTime(d.qa.scanned_at) : '—'}
              {d.qa.pages != null && ` · ${d.qa.pages.toLocaleString('en-US')} pages`}
            </span>
          )}
        </div>
        {d.qa === null ? (
          <Dash />
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <CountTile label="Problems" n={d.qa.open} bad />
            <CountTile label="To check" n={d.qa.to_check} />
            <CountTile label="Checked off" n={d.qa.checked_off} plain />
          </div>
        )}
      </div>
    </Panel>
  )
}

const HEAD = 'text-[11px] font-bold uppercase tracking-[0.05em] text-vv-purple-ink'

/** One count. 0 = green (all good), above 0 = orange (or pink if `bad`), unknown = lavender with a dash. `plain` never colours. */
function CountTile({ label, n, bad = false, plain = false }: { label: string; n: number | null | undefined; bad?: boolean; plain?: boolean }) {
  const known = n !== null && n !== undefined
  const tone = !known || plain ? 'bg-vv-lavender-50 text-vv-ink' : n === 0 ? 'bg-vv-green-100 text-vv-green-ink' : bad ? 'bg-vv-pink-100 text-vv-pink-ink' : 'bg-vv-orange-100 text-vv-orange-ink'
  return (
    <div className={`flex flex-col gap-0.5 rounded-[14px] px-3 py-2.5 ${tone}`}>
      <span className="flex items-center gap-1.5 font-display text-[22px] font-semibold leading-none tabular-nums">
        {known ? n.toLocaleString('en-US') : '—'}
        {known && n === 0 && !plain && <Icon name="check" className="h-3.5 w-3.5" />}
      </span>
      <span className="text-[12px] leading-tight text-vv-body">{label}</span>
    </div>
  )
}

/** A page's views, last 30 days, and the 30 before under it. */
function Views({ l }: { l: LivePage }) {
  const losing = losingVisits(l)
  return (
    <span className="flex flex-col">
      <span className={losing ? 'font-semibold text-vv-red' : ''}>{l.views30!.toLocaleString('en-US')}</span>
      {l.views30Before !== null && <span className="text-[11px] text-vv-body">was {l.views30Before.toLocaleString('en-US')}</span>}
    </span>
  )
}

const WORK_SHOWN = 8

/** Pages to work on, from the site's own page views (last 30 days vs the 30 before), with each page's last edit. */
function ToWorkOn({ rows, counterOk, hasViews }: { rows: Row[]; counterOk: boolean; hasViews: boolean }) {
  const live = rows.flatMap((r) => (r.live ? [{ l: r.live, planned: !!r.plan }] : []))
  const losing = live.filter((x) => losingVisits(x.l)).sort((a, b) => b.l.views30Before! - b.l.views30! - (a.l.views30Before! - a.l.views30!))
  const none = live.filter((x) => noVisits(x.l, counterOk))
  const edited = (l: LivePage) => (l.lastEdited ? `edited ${agencyDate(l.lastEdited)}` : 'last edit not sent')
  const list = (items: typeof live, line: (l: LivePage) => string) => (
    <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
      {items.slice(0, WORK_SHOWN).map(({ l, planned }) => (
        <li key={l.id} className="flex flex-col border-0 border-t border-solid border-vv-line py-2 first:border-t-0 first:pt-0">
          <span className="flex flex-wrap items-center gap-1.5">
            <a href={l.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-vv-ink no-underline hover:text-vv-purple-deep hover:underline [overflow-wrap:anywhere]">
              {pathOfUrl(l.url)}
            </a>
            {planned && <span className="rounded-full bg-vv-lavender-100 px-2 py-0.5 text-[11px] font-bold text-vv-purple-ink">In the site plan</span>}
          </span>
          <span className="text-[12px] text-vv-body">
            {line(l)} · {edited(l)}
          </span>
        </li>
      ))}
      {items.length > WORK_SHOWN && <li className="pt-1 text-[12px] text-vv-body">+{items.length - WORK_SHOWN} more: pick it under Show</li>}
    </ul>
  )
  return (
    <Panel title="Pages to work on" sub="From the site’s own page views, last 30 days vs the 30 before">
      {!hasViews ? (
        <p className="m-0 text-[13px] text-vv-body">
          The site doesn’t send page views yet. It needs Vibe SEO 1.4.0, the visit counter on and “Include in the weekly SEO report” on. They show from its next check-in.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <span className={HEAD}>Losing visits</span>
            <span className="text-[12px] text-vv-body">
              {LOSING_MIN}+ views before and down 30% or more: refresh the page.
            </span>
            {losing.length ? (
              list(losing, (l) => `${l.views30Before!.toLocaleString('en-US')} → ${l.views30!.toLocaleString('en-US')} views (−${Math.round((1 - l.views30! / l.views30Before!) * 100)}%)`)
            ) : (
              <span className="flex items-center gap-2 text-[13px] font-semibold text-vv-green-ink">
                <Icon name="check" className="h-4 w-4" />
                No page is losing visits
              </span>
            )}
          </div>
          <div className="flex flex-col gap-2 border-0 border-t border-solid border-vv-line pt-3.5">
            <span className={HEAD}>No visits in 30 days</span>
            {!counterOk ? (
              <span className="text-[13px] text-vv-body">The visit counter is too new to tell.</span>
            ) : (
              <>
                <span className="text-[12px] text-vv-body">Published, not set to noindex, 0 views: link to it, merge it or drop it. New pages can show 0 too: the site doesn’t send publish dates.</span>
                {none.length ? (
                  list(none, (l) => `0 views${l.views30Before ? ` (${l.views30Before.toLocaleString('en-US')} before)` : ''}`)
                ) : (
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-vv-green-ink">
                    <Icon name="check" className="h-4 w-4" />
                    Every page had visits
                  </span>
                )}
              </>
            )}
          </div>
        </>
      )}
    </Panel>
  )
}
