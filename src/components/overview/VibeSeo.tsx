import { useState } from 'react'
import { Link } from 'react-router'
import { useRunVibeSummary, useVibeSummary, useVibeSummaryEstimate } from '../../hooks/useVibeSummary'
import { formatUsd } from '../../lib/aiModels'
import { agencyDateTime } from '../../lib/agencyTime'
import { ApiError } from '../../lib/api'
import { clientPath } from '../../lib/clientSetup'
import { BTN_GHOST, BTN_LIME, BTN_LINK, PILL_DONE, PILL_PROGRESS, PILL_TODO, PILL_WAITING } from '../../lib/ui'
import { VIBE_PAGES, type VibeAreaStatus, type VibeStepStatus, type VibeSummary } from '../../lib/vibeSummary'
import { Spinner } from '../ui/Loading'
import Modal from '../ui/Modal'
import { Panel } from './OverviewParts'

// Client Overview › Vibe SEO tab: Claude reads everything this client has in SEO Hub and writes a summary (what's in
// the data, where Sam's steps stand, next moves with a link to the page). Read-only on client data: running it only
// saves the summary (the last one is replaced). Cost shown before every run; every call is logged.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

const AREA_PILL: Record<VibeAreaStatus, [string, string]> = {
  good: [PILL_DONE, 'Good'],
  partial: [PILL_PROGRESS, 'Partial'],
  missing: [PILL_WAITING, 'Missing'],
}
const STEP_PILL: Record<VibeStepStatus, [string, string]> = {
  done: [PILL_DONE, 'Done'],
  in_progress: [PILL_PROGRESS, 'In progress'],
  not_started: [PILL_TODO, 'Not started'],
}

export default function VibeSeo({ siteId }: { siteId: string }) {
  const q = useVibeSummary(siteId)
  const run = useRunVibeSummary(siteId)
  const [asking, setAsking] = useState(false)
  const s = q.data
  const open = () => {
    run.reset()
    setAsking(true)
  }
  return (
    <>
      <Panel
        title={
          <>
            Vibe <em className="font-display italic text-vv-purple">SEO</em>
          </>
        }
        sub="Claude’s read of everything in this client: keywords, pages, GBP, links, numbers and Sam’s steps."
        right={
          s?.summary && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[12px] text-vv-muted">
                Made {s.createdAt ? agencyDateTime(s.createdAt) : ''}
                {s.costUsd !== null && ` · ${formatUsd(s.costUsd)}`}
              </span>
              <button type="button" className={`${BTN_GHOST} !min-h-10 px-4 text-[13px]`} onClick={open}>
                Refresh
              </button>
            </div>
          )
        }
      >
        {q.isPending && <Spinner />}
        {q.isError && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(q.error, 'Couldn’t load the summary.')}</p>}
        {q.isSuccess && !s?.summary && (
          <div className="flex flex-col items-start gap-3">
            <p className="m-0 max-w-[640px] text-[14px] text-vv-body">
              No summary yet. Vibe SEO reads what this client has so far and tells you what’s there, what’s missing, where the strategy stands and what to do next. It never changes anything.
            </p>
            <button type="button" className={BTN_LIME} onClick={open}>
              Summarize this client
            </button>
          </div>
        )}
        {s?.summary && <SummaryView siteId={siteId} summary={s.summary} unknownNumbers={s.unknownNumbers} />}
      </Panel>
      <RunDialog siteId={siteId} open={asking} busy={run.isPending} error={run.error} onClose={() => setAsking(false)} onRun={() => run.mutate(undefined, { onSuccess: () => setAsking(false) })} />
    </>
  )
}

function SummaryView({ siteId, summary: s, unknownNumbers }: { siteId: string; summary: VibeSummary; unknownNumbers: string[] }) {
  return (
    <div className="flex flex-col gap-5">
      {s.headline && <p className="m-0 rounded-2xl bg-vv-lavender-50 px-4 py-3 text-[15px] leading-relaxed text-vv-ink">{s.headline}</p>}

      {unknownNumbers.length > 0 && (
        <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] text-vv-orange-ink">
          Check these numbers: <strong>{unknownNumbers.join(', ')}</strong> {unknownNumbers.length === 1 ? 'isn’t' : 'aren’t'} in the client’s data as written (could be rounded or a mistake).
        </p>
      )}

      {s.suggestions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="m-0 text-[12px] font-bold uppercase tracking-[0.05em] text-vv-body">Next moves</h3>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {s.suggestions.map((x, i) => (
              <li key={i} className="flex gap-3 rounded-2xl border border-solid border-vv-line px-4 py-3">
                <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-vv-lavender-100 text-[13px] font-bold text-vv-purple-ink">{i + 1}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <strong className="text-[14px] text-vv-ink">{x.title}</strong>
                  <span className="text-[13px] text-vv-body">{x.why}</span>
                  <Link to={clientPath(siteId, VIBE_PAGES[x.page].path)} className={`${BTN_LINK} hidden w-fit text-[13px] phone:inline-flex phone:items-center`}>
                    {VIBE_PAGES[x.page].label} ›
                  </Link>
                </div>
                <Link to={clientPath(siteId, VIBE_PAGES[x.page].path)} className={`${BTN_LINK} flex-none self-center whitespace-nowrap text-[13px] phone:hidden`}>
                  {VIBE_PAGES[x.page].label} ›
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="grid grid-cols-2 items-start gap-5 [@media(max-width:900px)]:grid-cols-1">
        <StatusList title="What’s in the data" rows={s.inData.map((x) => ({ label: x.area, text: x.text, pill: AREA_PILL[x.status] }))} />
        <StatusList title="Strategy check" rows={s.strategy.map((x) => ({ label: x.step, text: x.text, pill: STEP_PILL[x.status] }))} />
      </div>

      <p className="m-0 text-[12px] text-vv-muted">Claude’s read of the data, not a fact check: look before acting. Making a summary never changes the client.</p>
    </div>
  )
}

function StatusList({ title, rows }: { title: string; rows: { label: string; text: string; pill: [string, string] }[] }) {
  if (!rows.length) return null
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h3 className="m-0 text-[12px] font-bold uppercase tracking-[0.05em] text-vv-body">{title}</h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-col gap-1 border-0 border-b border-solid border-vv-line py-2.5 last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-[14px] text-vv-ink">{r.label}</strong>
              <span className={`${r.pill[0]} !px-2.5 !py-0.5 !text-[11px]`}>{r.pill[1]}</span>
            </div>
            <span className="text-[13px] text-vv-body">{r.text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Cost first, then the call. */
function RunDialog({ siteId, open, busy, error, onClose, onRun }: { siteId: string; open: boolean; busy: boolean; error: unknown; onClose: () => void; onRun: () => void }) {
  const est = useVibeSummaryEstimate(siteId, open)
  return (
    <Modal open={open} title="Summarize this client" onClose={busy ? () => {} : onClose}>
      <p className="m-0 text-[13px] text-vv-body">
        Claude reads the setup, keywords, matrix, clusters, pages and briefs, GBP check and care, links, Search Console + GA4, rankings, baseline, reports and site check. Never the address, emails, phone numbers, account links or notes.
      </p>
      <div className="rounded-xl bg-vv-lavender-50 px-3 py-2.5 text-[13px]">
        {est.isPending ? (
          <span className="flex items-center gap-2 text-vv-body">
            <Spinner /> Working out the cost…
          </span>
        ) : est.isError || !est.data ? (
          <span className="font-semibold text-vv-red">{errText(est.error, 'Couldn’t work out the cost.')}</span>
        ) : (
          <span>
            <strong>{est.data.model}</strong> · about {est.data.inputTokens.toLocaleString('en-US')} tokens in, up to {est.data.outputTokens.toLocaleString('en-US')} out · about <strong>{formatUsd(est.data.costUsd)}</strong>
          </span>
        )}
      </div>
      <p className="m-0 text-[12px] text-vv-muted">Replaces the last summary. Logged in Settings › Claude usage. Takes up to a minute.</p>
      {error !== null && error !== undefined && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(error, 'Claude couldn’t write the summary.')}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={`${BTN_LINK} px-3`} onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className={BTN_LIME} onClick={onRun} disabled={busy || est.isPending || est.isError}>
          {busy && <Spinner />}
          {busy ? 'Reading…' : 'Summarize now'}
        </button>
      </div>
    </Modal>
  )
}
