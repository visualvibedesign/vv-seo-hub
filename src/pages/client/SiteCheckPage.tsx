import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { SiteSwitch, StagingNote } from '../../components/client/SiteSwitch'
import { useClientContext } from '../../components/layout/ClientLayout'
import { Dash, PageHead, Panel, Tile } from '../../components/overview/OverviewParts'
import { Checklist, ScoreTrend, TodoList, WeekBody } from '../../components/overview/SiteWeekParts'
import { LiveText } from '../../components/pages/LiveVsPlan'
import { Bone } from '../../components/ui/Loading'
import Icon from '../../components/ui/Icon'
import Select from '../../components/ui/Select'
import { usePages } from '../../hooks/usePages'
import { useSiteData } from '../../hooks/useSiteData'
import { useSiteKind } from '../../hooks/useSiteKind'
import { agencyDateTime } from '../../lib/agencyTime'
import { ApiError } from '../../lib/api'
import { clientPath, strategyPath } from '../../lib/clientSetup'
import { pageListNote, whyNot } from '../../lib/siteConnection'
import { comparePage, HIDDEN, isTemplate, matchPages, META_LEN, pageIssues, pathOfUrl, planState, textLength, TITLE_LEN, type FieldCompare, type Issue, type PlanState } from '../../lib/siteData'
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
const FILTERS: { key: string; label: string; test: (r: Row) => boolean }[] = [
  { key: 'all', label: 'All pages', test: () => true },
  { key: 'problems', label: 'Problems', test: (r) => r.issues.some((i) => i.level === 'problem') },
  { key: 'meta', label: 'Missing meta', test: has('meta') },
  { key: 'keyphrase', label: 'Missing keyphrase', test: has('keyphrase') },
  { key: 'alt', label: 'Missing alt', test: has('alt') },
  { key: 'dup', label: 'Duplicates', test: has('dup') },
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
  const shown = rows.filter(FILTERS.find((f) => f.key === filter)!.test)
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
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({ value: f.key, label: `${f.label} · ${f.key === 'dup' && d?.dups === null ? '—' : rows.filter(f.test).length}` }))}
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
          {d && (
            <Panel title="This week" sub={kind === 'live' ? 'From the site’s weekly report' : 'From the staging site’s weekly report'}>
              <WeekBody w={d.week} siteUrl={siteUrl} checkedIn={Boolean(d.lastCheckinAt)} />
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
      <table className="w-full min-w-[680px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-vv-lavender-50 text-left text-[11px] uppercase tracking-[0.05em] text-vv-purple-ink">
            {['Page', 'Title', 'Meta', 'Keyphrase', 'No alt', 'Noindex'].map((h) => (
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
