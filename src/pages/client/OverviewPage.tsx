import { useState } from 'react'
import { Link } from 'react-router'
import { useClientContext } from '../../components/layout/ClientLayout'
import { Spinner } from '../../components/ui/Loading'
import { PageHead, Panel } from '../../components/overview/OverviewParts'
import { LeadsSummary } from '../../components/overview/LeadsByPage'
import { OVERVIEW_TAB_KEY, saveOverviewTab } from '../../lib/overviewTab'
import SiteKitSearch from '../../components/overview/SiteKitSearch'
import BaselineCompare from '../../components/overview/BaselineCompare'
import ThisWeekCard, { NextMovesCard } from '../../components/overview/SiteWeekParts'
import { useNotes } from '../../hooks/useNotes'
import { useGoogleSetup } from '../../hooks/useGoogle'
import ConnectGoogle from '../../components/overview/ConnectGoogle'
import RankingsCard from '../../components/overview/RankingsCard'
import { GbpCard, MapGridCard } from '../../components/overview/LocalCards'
import SourcesButton from '../../components/overview/SourcesButton'
import GoogleNumbers from '../../components/overview/GoogleNumbers'
import WebsiteVisits from '../../components/overview/WebsiteVisits'
import { clientPath, strategyPath } from '../../lib/clientSetup'
import { stepLabel, stepDay } from '../../lib/guide'
import { NOTE_KIND_LABEL } from '../../lib/notes'
import { PILL, siteLabel } from '../../lib/ui'
import type { ClientDetail, NoteKind } from '../../types/seo'

// Client Overview (/clients/{site id}): the default page when you open a client: results + quick access. Design:
// docs/design/overview/Main.dc.html. Real data now: the client, tracked keywords, notes (accounts moved to Settings, Dec 4). Search Console,
// GA4, Semrush positions, GBP and the map grid come in phase 2: honest empty states, never sample numbers.

export default function OverviewPage() {
  const c = useClientContext()
  const [googleOpen, setGoogleOpen] = useState(false)
  const [tab, setTab] = useState<Tab>(readTab)
  return (
    <>
      <PageHead
        lead={`${c.name},`}
        accent="at a glance."
        sub={
          <div className="flex flex-col gap-2">
            <span>How the client’s SEO is doing, all in one place.</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
              <a href={c.siteUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-vv-purple-deep no-underline hover:underline">
                {siteLabel(c.siteUrl)} ↗
              </a>
              {c.city && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{[c.city, c.state].filter(Boolean).join(', ')}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <Link to={strategyPath(c.siteId)} className={`${PILL} !py-0.5 bg-vv-lavender-100 text-vv-purple-ink no-underline`}>
                {stepLabel(c.guide.current)}
              </Link>
              {c.status !== 'active' && <span className={`${PILL} !py-0.5 bg-vv-st-waiting text-vv-st-waiting-ink`}>{c.status === 'paused' ? 'Paused' : 'Archived'}</span>}
            </span>
          </div>
        }
      />

      <ConnectGoogle client={c} open={googleOpen} setOpen={setGoogleOpen} />

      {/* One row: tabs on the left, Sources on the right (Angel, Dec 4: three pill rows was too much). */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 border-0 border-b border-solid border-vv-line">
        <OverviewTabs tab={tab} setTab={setTab} />
        <div className="pb-2">
          <SourcesButton client={c} onChangeGoogle={() => setGoogleOpen(true)} alignRight />
        </div>
      </div>

      <div role="tabpanel" id={`ov-panel-${tab}`} aria-labelledby={`ov-tab-${tab}`} className="flex flex-col gap-5">
        {tab === 'search' && (
          <>
            <LinkedNumbers siteId={c.siteId} part="search" />
            <SiteKitSearch siteId={c.siteId} />
            <RankingsCard client={c} />
          </>
        )}
        {tab === 'traffic' && (
          <>
            <LinkedNumbers siteId={c.siteId} part="traffic" />
            <WebsiteVisits siteId={c.siteId} siteUrl={c.siteUrl} />
            {/* Leads by page + Clarity moved to Conversions (Dec 15); one line here links to it. */}
            <LeadsSummary siteId={c.siteId} />
          </>
        )}
        {tab === 'local' && (
          <div className="grid grid-cols-2 items-start gap-4 [@media(max-width:760px)]:grid-cols-1">
            <MapGridCard siteId={c.siteId} />
            <GbpCard siteId={c.siteId} />
          </div>
        )}
        {tab === 'progress' && (
          <>
            <ThisWeekCard siteId={c.siteId} siteUrl={c.siteUrl} />
            <NextMovesCard siteId={c.siteId} />
            <BaselineCompare siteId={c.siteId} />
            <NotesPreview client={c} />
          </>
        )}
      </div>
    </>
  )
}

/** Overview tabs (Angel, Dec 4): one group of cards at a time instead of one long page. The pick is remembered in this browser. */
const TABS = [
  { key: 'search', label: 'Search' },
  { key: 'traffic', label: 'Traffic' },
  { key: 'local', label: 'Local' },
  { key: 'progress', label: 'Progress' },
] as const
type Tab = (typeof TABS)[number]['key']

/** Remembered in this browser (src/lib/overviewTab.ts); Needs you saves one there before opening the Overview. */
function readTab(): Tab {
  try {
    const v = localStorage.getItem(OVERVIEW_TAB_KEY)
    return TABS.some((t) => t.key === v) ? (v as Tab) : 'search'
  } catch {
    return 'search'
  }
}

function OverviewTabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const pick = (t: Tab) => {
    setTab(t)
    saveOverviewTab(t)
  }
  // Arrow keys move between tabs, like any tab list.
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null
    if (n === null) return
    e.preventDefault()
    const t = TABS[(n + TABS.length) % TABS.length]!
    pick(t.key)
    document.getElementById(`ov-tab-${t.key}`)?.focus()
  }
  return (
    <div role="tablist" aria-label="Overview" className="-mb-px flex max-w-full gap-1 overflow-x-auto">
      {TABS.map((t, i) => {
        const on = t.key === tab
        return (
          <button
            key={t.key}
            id={`ov-tab-${t.key}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`ov-panel-${t.key}`}
            tabIndex={on ? 0 : -1}
            onClick={() => pick(t.key)}
            onKeyDown={(e) => onKey(e, i)}
            className={`min-h-11 flex-none cursor-pointer border-0 border-b-[3px] border-solid bg-transparent px-4 font-body text-[15px] ${on ? 'border-vv-purple font-bold text-vv-ink' : 'border-transparent font-semibold text-vv-body hover:border-vv-field-line hover:text-vv-ink'}`}
          >
            {t.label}
          </button>
        )
      })}
    </div>
  )
}

/** Search Console or GA4 numbers, once Google is linked for this client. */
function LinkedNumbers({ siteId, part }: { siteId: string; part: 'search' | 'traffic' }) {
  const link = useGoogleSetup(siteId).data?.link
  return link && (link.gscProperty || link.ga4Property) ? <GoogleNumbers siteId={siteId} part={part} /> : null
}

const KIND_PILL: Record<NoteKind, string> = {
  rule: 'bg-vv-pill-red text-vv-pill-red-ink',
  decision: 'bg-vv-lavender-100 text-vv-purple-ink',
  note: 'bg-vv-st-todo text-vv-st-todo-ink',
}

/** The newest notes (this client's + agency rules), real. */
function NotesPreview({ client: c }: { client: ClientDetail }) {
  const q = useNotes(c.siteId)
  const notes = q.data?.notes.slice(0, 3) ?? []
  return (
    <Panel
      title="Notes"
      right={
        <Link to={clientPath(c.siteId, 'notes')} className="text-[13px] font-semibold text-vv-purple-deep">
          All notes &amp; links ›
        </Link>
      }
    >
      {q.isPending && <Spinner />}
      {q.isSuccess && notes.length === 0 && <p className="m-0 text-[13px] text-vv-body">No notes yet. Rules and decisions the team needs to remember go in Notes &amp; links.</p>}
      {notes.map((n) => (
        <div key={n.id} className="flex gap-2.5 text-[13px]">
          <span className={`${PILL} !px-2 !py-0.5 !text-[11px] h-fit flex-none ${KIND_PILL[n.kind]}`}>{NOTE_KIND_LABEL[n.kind]}</span>
          <div className="min-w-0">
            <p className="m-0 line-clamp-3 whitespace-pre-wrap break-words">{n.body}</p>
            <span className="text-[12px] text-vv-body">{[n.agency ? 'Agency rule' : '', n.author ?? '', n.day !== null ? stepDay(n.day) : ''].filter(Boolean).join(' · ')}</span>
          </div>
        </div>
      ))}
    </Panel>
  )
}

