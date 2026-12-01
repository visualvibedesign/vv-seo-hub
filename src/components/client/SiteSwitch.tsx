import type { SiteKind } from '../../types/seo'
import { PILL } from '../../lib/ui'

// Live | Staging, on pages that show what a site sent (Site connection, Site check, Sitemap). Only for a client with a
// staging site. The choice is in the address (?on=staging, src/hooks/useSiteKind.ts), so links and Back keep it.

export function StagingPill() {
  return <span className={`${PILL} bg-vv-orange-100 text-vv-orange-ink`}>Staging</span>
}

export function SiteSwitch({ kind, onChange }: { kind: SiteKind; onChange: (k: SiteKind) => void }) {
  return (
    <span className="inline-flex rounded-full border border-solid border-vv-field-line bg-vv-surface p-1" role="group" aria-label="Which site">
      {(['live', 'staging'] as const).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={k === kind}
          onClick={() => onChange(k)}
          className={`min-h-9 rounded-full border-0 px-4 text-[13px] font-semibold ${k !== kind ? 'bg-transparent text-vv-body' : k === 'live' ? 'bg-vv-purple text-white' : 'bg-vv-orange-100 text-vv-orange-ink'}`}
        >
          {k === 'live' ? 'Live' : 'Staging'}
        </button>
      ))}
    </span>
  )
}

/** Said once on every page that shows the staging site. */
export function StagingNote() {
  return (
    <p className="m-0 flex flex-wrap items-center gap-2 rounded-[14px] border border-solid border-vv-line bg-vv-surface px-4 py-2.5 text-[13px] text-vv-body">
      <StagingPill /> This is the staging site, not what Google sees. It never counts in scores, reports or Needs you.
    </p>
  )
}
