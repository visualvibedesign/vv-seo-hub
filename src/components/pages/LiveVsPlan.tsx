import { HIDDEN, plainText, textLength, type FieldCompare, type PlanState } from '../../lib/siteData'
import { PILL } from '../../lib/ui'
import type { SiteKind } from '../../types/seo'

// Live page next to the plan: shared by Site check and Sitemap + hotspots (design: docs/design/overview/SiteCheck.dc.html).

/** A text from the site. Hidden = it looked like an address, so it was never stored. Unknown is "—", never a guess. */
export function LiveText({ value, missing = false }: { value: string | null; missing?: boolean }) {
  if (value === HIDDEN) return <span className="italic text-vv-body">hidden: looks like an address</span>
  if (value === null) return missing ? <span className="font-semibold text-vv-red">Missing on the site</span> : <span className="text-vv-muted">—</span>
  return <span className="[overflow-wrap:anywhere]">{plainText(value)}</span>
}

const PLAN: Record<PlanState, { text: string; cls: string }> = {
  matches: { text: 'Matches', cls: 'bg-vv-st-done text-vv-st-done-ink' },
  partly: { text: 'Matches (partly)', cls: 'bg-vv-st-done text-vv-st-done-ink' },
  differs: { text: 'Differs', cls: 'bg-vv-orange-100 text-vv-orange-ink' },
  nothing: { text: 'Nothing to compare', cls: 'bg-vv-st-todo text-vv-st-todo-ink' },
  unplanned: { text: 'Not in the plan', cls: 'bg-vv-st-todo text-vv-st-todo-ink' },
  notfound: { text: 'Not found on the site', cls: 'bg-vv-pink-100 text-vv-pink-ink' },
  planned: { text: 'Not live yet', cls: 'bg-vv-st-waiting text-vv-st-waiting-ink' },
}

export function PlanPill({ state, kind = 'live' }: { state: PlanState; kind?: SiteKind }) {
  const p = kind === 'staging' && (state === 'planned' || state === 'notfound') ? { text: 'Not on staging yet', cls: PLAN.planned.cls } : PLAN[state]
  return <span className={`${PILL} !px-2.5 !py-0.5 ${p.cls}`}>{p.text}</span>
}

const size = (f: FieldCompare, v: string | null) => (v && (f.key === 'title' || f.key === 'meta') ? ` · ${textLength(v)} characters` : '')

export function LiveVsPlan({ fields, kind = 'live' }: { fields: FieldCompare[]; kind?: SiteKind }) {
  return (
    <div className="flex flex-col gap-3.5">
      {fields.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-vv-purple-ink">{f.label}</span>
            {f.state === 'differs' && <span className={`${PILL} !px-2 !py-0 !text-[11px] bg-vv-orange-100 text-vv-orange-ink`}>Differs</span>}
            {f.state === 'same' && <span className={`${PILL} !px-2 !py-0 !text-[11px] bg-vv-st-done text-vv-st-done-ink`}>Same</span>}
          </div>
          <div className="rounded-[14px] bg-vv-pink-100 px-3 py-2.5 text-[13px]">
            <span className="block text-[11px] font-bold text-vv-pink-ink">{kind === 'staging' ? 'STAGING' : 'LIVE'}{size(f, f.live)}</span>
            <LiveText value={f.live} missing={f.missing} />
          </div>
          <div className="rounded-[14px] bg-vv-lavender-100 px-3 py-2.5 text-[13px]">
            <span className="block text-[11px] font-bold text-vv-purple-ink">PLAN{size(f, f.plan)}</span>
            {f.plan ? <span className="[overflow-wrap:anywhere]">{f.plan}</span> : <span className="text-vv-muted">{f.key === 'keyphrase' && f.live ? 'Not planned yet' : '—'}</span>}
          </div>
        </div>
      ))}
    </div>
  )
}
