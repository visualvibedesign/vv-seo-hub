import { useState } from 'react'
import { useRunSearchSummary, useSearchSummary, useSearchSummaryEstimate } from '../../hooks/useSearchSummary'
import { formatUsd } from '../../lib/aiModels'
import { agencyDateTime } from '../../lib/agencyTime'
import { ApiError } from '../../lib/api'
import type { SearchBulletKind } from '../../lib/searchSummary'
import { TONE, type Tone } from '../../lib/tones'
import { BTN_GHOST, BTN_LIME, BTN_LINK, PILL } from '../../lib/ui'
import type { MetricRange } from '../../types/seo'
import { Spinner } from '../ui/Loading'
import Modal from '../ui/Modal'
import { Panel } from './OverviewParts'

// Overview › Search · Claude's 3–6 bullets on this range's Search Console numbers (wins, drops, opportunities, checks).
// Only runs when asked (cost shown first); saved per range, the last one replaced. Never changes client data.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

const KIND: Record<SearchBulletKind, { label: string; tone: Tone }> = {
  win: { label: 'Win', tone: 'green' },
  drop: { label: 'Drop', tone: 'pink' },
  opportunity: { label: 'Opportunity', tone: 'purple' },
  check: { label: 'Check', tone: 'orange' },
}

export default function SearchSummary({ siteId, range, rangeWords }: { siteId: string; range: MetricRange; rangeWords: string }) {
  const q = useSearchSummary(siteId, range, true)
  const run = useRunSearchSummary(siteId, range)
  const [asking, setAsking] = useState(false)
  const s = q.data
  const open = () => {
    run.reset()
    setAsking(true)
  }
  return (
    <>
      <Panel
        title="Search summary"
        sub={`Claude · Search Console · ${rangeWords}${s?.from && s.to ? ` (${shortDay(s.from)} – ${shortDay(s.to)})` : ''}`}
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 max-w-[640px] text-[14px] text-vv-body">No summary for {rangeWords} yet. Claude reads the numbers below and picks out the wins, drops and easy opportunities.</p>
            <button type="button" className={BTN_LIME} onClick={open}>
              Summarize
            </button>
          </div>
        )}
        {s?.summary && (
          <>
            {s.unknownNumbers.length > 0 && (
              <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] text-vv-orange-ink">
                Check these numbers: <strong>{s.unknownNumbers.join(', ')}</strong> {s.unknownNumbers.length === 1 ? 'isn’t' : 'aren’t'} in the Search Console data as written.
              </p>
            )}
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {s.summary.bullets.map((b, i) => {
                const k = KIND[b.kind]
                return (
                  <li key={i} className="flex items-start gap-3 border-0 border-b border-solid border-vv-line pb-2 last:border-b-0 last:pb-0">
                    <span className={`${PILL} !px-2.5 !py-0.5 !text-[11px] mt-0.5 w-[92px] flex-none justify-center ${TONE[k.tone].bg} ${TONE[k.tone].ink}`}>{k.label}</span>
                    <span className="min-w-0 text-[14px] leading-relaxed text-vv-ink">{b.text}</span>
                  </li>
                )
              })}
            </ul>
            <p className="m-0 text-[12px] text-vv-muted">Claude’s read of the numbers, not a fact check: look before acting.</p>
          </>
        )}
      </Panel>
      <RunDialog
        siteId={siteId}
        range={range}
        rangeWords={rangeWords}
        open={asking}
        busy={run.isPending}
        error={run.error}
        onClose={() => setAsking(false)}
        onRun={() => run.mutate(undefined, { onSuccess: () => setAsking(false) })}
      />
    </>
  )
}

/** Cost first, then the call. */
function RunDialog({ siteId, range, rangeWords, open, busy, error, onClose, onRun }: { siteId: string; range: MetricRange; rangeWords: string; open: boolean; busy: boolean; error: unknown; onClose: () => void; onRun: () => void }) {
  const est = useSearchSummaryEstimate(siteId, range, open)
  return (
    <Modal open={open} title="Summarize search numbers" onClose={busy ? () => {} : onClose}>
      <p className="m-0 text-[13px] text-vv-body">Claude reads the Search Console numbers for {rangeWords}: totals vs the period before, top searches and top pages. Nothing else about the client.</p>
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
      <p className="m-0 text-[12px] text-vv-muted">Replaces the last summary for {rangeWords}. Logged in Settings › Claude usage.</p>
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
