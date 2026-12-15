import { Link, useNavigate } from 'react-router'
import { useClientContext } from '../../components/layout/ClientLayout'
import { PageHead, Panel } from '../../components/overview/OverviewParts'
import { Bone } from '../../components/ui/Loading'
import { useSiteData } from '../../hooks/useSiteData'
import { useLocal } from '../../hooks/useLocal'
import { useRankings } from '../../hooks/useRankings'
import { useAutofill } from '../../hooks/useAutofill'
import { useReports } from '../../hooks/useReports'
import { clientNeedsYou, type NeedsYouItem } from '../../lib/needsYou'
import { clientPath } from '../../lib/clientSetup'
import { saveOverviewTab } from '../../lib/overviewTab'
import { agencyDateTime } from '../../lib/agencyTime'
import { BTN_GHOST } from '../../lib/ui'

// Client › Needs you (/clients/{site id}/needs-you): everything this client needs from the team, grouped by how
// urgent it is (rules: src/lib/needsYou.ts). Its own page in the sidebar, under Overview (Angel, Dec 15: "a different
// type of overview"). Reuses existing endpoints (no new Vercel function); a query that fails just adds nothing.

const GROUPS: { tone: NeedsYouItem['tone']; title: string; sub: string; dot: string }[] = [
  { tone: 'red', title: 'Urgent', sub: 'Something is broken or losing leads', dot: 'bg-vv-red' },
  { tone: 'orange', title: 'This week', sub: 'Fixes and numbers that are due', dot: 'bg-[#d39b16]' },
  { tone: 'purple', title: 'When you can', sub: 'Reviews, reports and setup', dot: 'bg-vv-purple' },
]

// Two sections: what you fix in SEO Hub, and what you fix on the site (Vibe SEO plugin / Yoast in WordPress), which
// SEO Hub only sees through the site's check-ins (Angel, Dec 16: split them).
const SECTIONS: { fixIn: NeedsYouItem['fixIn']; lead: string; accent: string; sub: string }[] = [
  { fixIn: 'hub', lead: 'Needs you in', accent: 'SEO Hub', sub: 'Fixed here, in this app.' },
  { fixIn: 'plugin', lead: 'Needs you in the', accent: 'Vibe SEO plugin', sub: 'Fixed on the site in WordPress. SEO Hub sees the change at the next check-in.' },
]

const ROW = 'flex w-full items-start gap-3 px-5 py-3.5 text-left text-vv-ink no-underline hover:bg-vv-lavender-50'

export default function NeedsYouPage() {
  const c = useClientContext()
  const navigate = useNavigate()
  const site = useSiteData(c.siteId, 'live')
  const local = useLocal(c.siteId)
  const rankings = useRankings(c.siteId)
  const autofill = useAutofill(c.siteId)
  const reports = useReports(c.siteId)
  const pending = [site, local, rankings, autofill, reports].some((q) => q.isPending && q.fetchStatus !== 'idle')
  const items = clientNeedsYou(c, { site: site.data, local: local.data, rankings: rankings.data, autofill: autofill.data, reports: reports.data })

  // GBP / Semrush rows live on an Overview tab: remember that tab, then open the Overview.
  const openTab = (tab: NonNullable<NeedsYouItem['tab']>) => {
    saveOverviewTab(tab)
    void navigate(clientPath(c.siteId))
  }

  // Refresh = read everything again from SEO Hub. The site itself checks in once a day (or "Check in now" in WordPress
  // › Settings › Vibe SEO); this can't make it check in, so the last check-in time is shown next to it.
  const queries = [site, local, rankings, autofill, reports]
  const refreshing = !pending && queries.some((q) => q.isFetching)
  const refresh = () => queries.forEach((q) => void q.refetch())
  const checkin = site.data?.lastCheckinAt

  const hubN = items.filter((it) => it.fixIn === 'hub').length
  const pluginN = items.length - hubN
  const count = items.length
    ? `${hubN} in SEO Hub · ${pluginN} in the Vibe SEO plugin, most urgent first. Each one opens where you see the details.`
    : 'Nothing needs you for this client right now.'
  const sub = pending ? (
    <span>Checking the site, Google numbers, drafts and reports…</span>
  ) : (
    <span className="flex flex-col gap-0.5">
      <span>{count}</span>
      <span className="text-[13px] text-vv-muted">{checkin ? `Last check-in from the site: ${agencyDateTime(checkin)}` : 'The site isn’t connected yet, so nothing comes from it.'}</span>
    </span>
  )

  const groups = (list: NeedsYouItem[]) =>
    GROUPS.map((g) => {
      const inGroup = list.filter((it) => it.tone === g.tone)
      if (!inGroup.length) return null
      const title = (
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${g.dot}`} />
          {g.title}
        </span>
      )
      return (
        <Panel key={g.tone} flush title={title} sub={g.sub}>
          <ul className="m-0 flex list-none flex-col p-0">
            {inGroup.map((it) => {
              const body = (
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">{it.title}</span>
                  <span className="text-[13px] text-vv-body">{it.where}</span>
                </span>
              )
              return (
                <li key={`${it.rank}-${it.title}`} className="border-0 border-t border-solid border-vv-line">
                  {it.tab ? (
                    <button type="button" onClick={() => openTab(it.tab!)} className={`${ROW} cursor-pointer border-0 bg-transparent font-body`}>
                      {body}
                    </button>
                  ) : (
                    <Link to={clientPath(c.siteId, it.path)} className={ROW}>
                      {body}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        </Panel>
      )
    })

  return (
    <>
      <PageHead lead="Needs you," accent="what’s next." sub={sub}>
        <button type="button" onClick={refresh} disabled={pending || refreshing} className={`${BTN_GHOST} min-h-11 px-4 text-[14px]`}>
          {refreshing ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </PageHead>

      {pending ? (
        <Bone className="h-[220px] w-full rounded-[20px]" />
      ) : items.length === 0 ? (
        <Panel title="All caught up">
          <p className="m-0 text-[14px] text-vv-body">No problems from the site, no numbers due, no drafts waiting. Sources that aren’t connected yet never add anything here.</p>
        </Panel>
      ) : (
        SECTIONS.map((sec) => {
          const list = items.filter((it) => it.fixIn === sec.fixIn)
          const empty = sec.fixIn === 'plugin' && !checkin ? 'The site isn’t connected yet, so nothing comes from the plugin.' : 'Nothing here right now.'
          return (
            <section key={sec.fixIn} aria-labelledby={`ny-${sec.fixIn}`} className="flex flex-col gap-4">
              <div className="flex flex-col gap-0.5">
                <h2 id={`ny-${sec.fixIn}`} className="m-0 font-display text-[26px] font-semibold leading-tight">
                  {sec.lead} <em className="font-medium text-vv-purple">{sec.accent}</em>
                </h2>
                <span className="text-[13px] text-vv-body">{list.length ? sec.sub : empty}</span>
              </div>
              {groups(list)}
            </section>
          )
        })
      )}
    </>
  )
}
