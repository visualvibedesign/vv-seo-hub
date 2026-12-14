import { useState } from 'react'
import { useClientContext } from '../../components/layout/ClientLayout'
import HeaderTools from '../../components/layout/HeaderTools'
import AddPageDialog from '../../components/pages/AddPageDialog'
import SitePlanMap from '../../components/pages/SitePlanMap'
import FigmaLink from '../../components/pages/FigmaLink'
import SitePlanList from '../../components/pages/SitePlanList'
import { usePlanMoves } from '../../components/pages/usePlanMoves'
import { Bone, Spinner } from '../../components/ui/Loading'
import { usePages, useRedirectStatus } from '../../hooks/usePages'
import { ApiError } from '../../lib/api'
import { NEXT_REDIRECT, REDIRECT_LABEL, REDIRECT_TONE } from '../../lib/pages'
import { BTN_GHOST, BTN_LIME, CARD, PILL } from '../../lib/ui'
import type { PagesState, PageType, SiteRedirect } from '../../types/seo'

// Strategy Builder › Day 5 · Site plan (/clients/{site id}/strategy/plan). Design: docs/design/SitePlan.png (the List
// view); the Map view (default on desktop, Dec 15) follows the Vibe SEO plugin's site plan: src/components/pages/SitePlanMap.tsx.
// The redirects queue sits under the plan at full width.
// How the pages connect: the tree for the client's structure (Home → service / location pages → children → supporting),
// each page can be put under another ("Move under"), and the redirects queue that fills itself when a live page's URL
// changes on Sitemap + hotspots. Statuses Queued → Sent to site → Live are moved by hand: sending to the site needs
// the Vibe SEO update (phase 5); Vibe Admin does the real redirect. "Start from a website" comes later.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

/** The groups under Home, in the order the structure puts them. Pages with a parent sit under that parent instead. */
function groups(s: PagesState): { label: string; types: PageType[] }[] {
  if (s.structure === 'location_first') return [{ label: 'Location pages', types: ['location'] }, { label: 'Service pages', types: ['service'] }, { label: 'Supporting', types: ['supporting'] }]
  if (s.structure === 'flat') return [{ label: 'Pages', types: ['service', 'location'] }, { label: 'Supporting', types: ['supporting'] }]
  return [{ label: 'Service pages', types: ['service'] }, { label: 'Location pages', types: ['location'] }, { label: 'Supporting', types: ['supporting'] }]
}

export default function SitePlanPage() {
  const c = useClientContext()
  const q = usePages(c.siteId)
  const [adding, setAdding] = useState(false)
  const [view, setViewState] = useState<View>(readView)
  const setView = (v: View) => {
    setViewState(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {
      /* private mode: just not remembered */
    }
  }
  const s = q.data
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
          <h1 className="m-0 font-display text-[50px] font-semibold leading-none tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            Site <em className="font-medium text-vv-purple">plan.</em>
          </h1>
          <p className="m-0 text-[17px] leading-normal text-vv-body">How the pages connect · URL changes go to the redirects queue</p>
        </div>
        <HeaderTools>
          <FigmaLink siteId={c.siteId} />
          <span className={`${BTN_GHOST} pointer-events-none opacity-60`} title="Reading an existing website's pages comes later">
            Start from a website <span className={`${PILL} !py-0 !text-[11px] bg-vv-st-todo text-vv-st-todo-ink`}>Later</span>
          </span>
          <button type="button" className={BTN_LIME} onClick={() => setAdding(true)} disabled={!s}>
            + Add page
          </button>
        </HeaderTools>
      </header>

      {q.isPending && <Bone className="h-[420px] w-full rounded-[22px]" />}
      {q.isError && <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">{errText(q.error, 'Couldn’t load the pages. Try again in a moment.')}</p>}

      {s && (
        <>
          <Plan siteId={c.siteId} s={s} view={view} setView={setView} />
          <Redirects siteId={c.siteId} s={s} />
        </>
      )}

      {adding && s && <AddPageDialog siteId={c.siteId} state={s} onClose={() => setAdding(false)} onAdded={() => setAdding(false)} />}
    </>
  )
}

const TOOL = 'min-h-9 cursor-pointer rounded-full border border-solid border-vv-line bg-vv-surface px-3.5 font-body text-[13px] font-semibold text-vv-ink hover:border-vv-field-line disabled:cursor-default disabled:opacity-45'

/** The view switch, Undo / Redo (one history for Map and List), then the Map or the List. */
function Plan({ siteId, s, view, setView }: { siteId: string; s: PagesState; view: View; setView: (v: View) => void }) {
  const moves = usePlanMoves(siteId, s)
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <ViewSwitch view={view} setView={setView} />
        <button type="button" onClick={moves.undo} disabled={!moves.undoTitle || moves.pending} className={TOOL} title={moves.undoTitle ?? 'Nothing to undo'}>
          ↶ Undo
        </button>
        <button type="button" onClick={moves.redo} disabled={!moves.redoTitle || moves.pending} className={TOOL} title={moves.redoTitle ?? 'Nothing to redo'}>
          ↷ Redo
        </button>
        {moves.pending ? (
          <span className="flex items-center gap-1.5 text-[12px] text-vv-muted">
            <Spinner /> Moving…
          </span>
        ) : (
          moves.lastMoved && <span className="text-[12px] text-vv-muted">Last move: {moves.lastMoved}</span>
        )}
      </div>
      {/* Map on desktop (Angel, Dec 15: boxes like the Vibe SEO plugin). Phones always get the List, which drags by
          touch too (a sideways canvas doesn't work well on a phone). */}
      {view === 'map' && (
        <div className="phone:hidden">
          <SitePlanMap siteId={siteId} s={s} moves={moves} />
        </div>
      )}
      <div className={view === 'map' ? 'hidden phone:block' : ''}>
        <SitePlanList siteId={siteId} s={s} moves={moves} groups={groups(s)} />
      </div>
    </>
  )
}

type View = 'map' | 'list'
const VIEW_KEY = 'seo-hub:site-plan-view'

function readView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'map'
  } catch {
    return 'map'
  }
}

/** Map | List, the house segmented pill. Hidden on phones (always the list there). */
function ViewSwitch({ view, setView }: { view: View; setView: (v: View) => void }) {
  return (
    <div role="group" aria-label="Site plan view" className="flex w-fit gap-1 rounded-full border border-solid border-vv-line bg-vv-surface p-1 phone:hidden">
      {(['map', 'list'] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => setView(v)}
          className={`min-h-9 cursor-pointer rounded-full border-0 px-4 font-body text-[14px] font-semibold ${view === v ? 'bg-vv-lavender text-vv-ink' : 'bg-transparent text-vv-body hover:text-vv-ink'}`}
        >
          {v === 'map' ? 'Map' : 'List'}
        </button>
      ))}
    </div>
  )
}

function Redirects({ siteId, s }: { siteId: string; s: PagesState }) {
  const move = useRedirectStatus(siteId)
  const [busy, setBusy] = useState<string | null>(null)
  const click = (r: SiteRedirect) => {
    setBusy(r.id)
    move.mutate({ id: r.id, status: NEXT_REDIRECT[r.status] }, { onSettled: () => setBusy(null) })
  }
  return (
    <section className={`${CARD} !gap-4`} aria-labelledby="redirects-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="redirects-title" className="m-0 font-display text-[24px] font-semibold">
          Redirects queue
        </h2>
        <span className="text-[13px] text-vv-body">Added automatically when a live page’s URL changes</span>
      </div>
      {s.redirects.length === 0 ? (
        <p className="m-0 text-[14px] text-vv-body">No redirects. Changing a live page’s URL on Sitemap + hotspots adds one here (old URL → new URL).</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-solid border-vv-line">
          <table className="w-full min-w-[520px] border-collapse text-[13px]">
            <thead>
              <tr className="bg-vv-lavender-50 text-left text-[11px] uppercase tracking-[0.05em] text-vv-purple-ink">
                <th className="px-3 py-2.5 font-bold">Old URL</th>
                <th className="px-3 py-2.5 font-bold">New URL</th>
                <th className="px-3 py-2.5 font-bold">Why</th>
                <th className="px-3 py-2.5 font-bold">Status</th>
              </tr>
            </thead>
            <tbody>
              {s.redirects.map((r) => (
                <tr key={r.id} className="border-0 border-t border-solid border-vv-line align-top">
                  <td className="break-all px-3 py-2.5 text-vv-body">{r.oldUrl}</td>
                  <td className="break-all px-3 py-2.5 font-semibold">{r.newUrl}</td>
                  <td className="px-3 py-2.5 text-vv-body">{r.why ?? (r.pageName ? `${r.pageCode ?? ''} ${r.pageName}` : '—')}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => click(r)}
                      disabled={move.isPending}
                      title={`Move to ${REDIRECT_LABEL[NEXT_REDIRECT[r.status]]}`}
                      className={`${PILL} cursor-pointer border-0 font-body ${REDIRECT_TONE[r.status]}`}
                    >
                      {busy === r.id && <Spinner />}
                      {REDIRECT_LABEL[r.status]}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-vv-body">
        <span className={`${PILL} ${REDIRECT_TONE.queued}`}>Queued</span>→<span className={`${PILL} ${REDIRECT_TONE.sent}`}>Sent to site</span>→<span className={`${PILL} ${REDIRECT_TONE.live}`}>Live</span>
        <span>· click a status to move it on</span>
      </div>
      {move.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(move.error, 'Couldn’t move the redirect.')}</p>}
      <p className="m-0 rounded-[16px] border border-dashed border-vv-lavender px-4 py-3 text-[13px] text-vv-body">Today redirects reach the site through the agency hub’s check-in reply. For SEO Hub to send them, Vibe SEO needs an update (phase 5). Vibe Admin keeps doing the actual redirect.</p>
    </section>
  )
}
