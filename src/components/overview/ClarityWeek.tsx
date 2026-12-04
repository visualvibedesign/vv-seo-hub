import { useSiteData } from '../../hooks/useSiteData'
import { Panel } from './OverviewParts'

// Client Overview › Traffic: Microsoft Clarity's week, as the site sent it with its Vibe SEO check-in
// (`weekly.clarity`). Only for sites with Clarity connected; otherwise the card doesn't show. Pages are paths only;
// Clarity's own error text is never kept, only that there is one.

const n = (x: number) => x.toLocaleString('en-US')

const pageHref = (siteUrl: string, path: string) => {
  try {
    return new URL(path, siteUrl).href
  } catch {
    return null
  }
}

export default function ClarityWeek({ siteId, siteUrl }: { siteId: string; siteUrl: string }) {
  const c = useSiteData(siteId, 'live').data?.clarity
  if (!c) return null
  return (
    <Panel title="Clarity this week" sub={`${c.days === null ? 'This week' : `${c.days} day${c.days === 1 ? '' : 's'} of Clarity data`} · from the site`}>
      {c.problem && <p className="m-0 rounded-[14px] bg-vv-orange-100 px-3.5 py-2.5 text-[13px] text-vv-orange-ink">Clarity reports a problem on the site, so these numbers may be missing or low. Check Clarity in the site’s Vibe Admin settings.</p>}
      <p className="m-0 text-[14px] text-vv-body">
        <strong className="font-display text-[22px] font-semibold text-vv-ink tabular-nums">{c.sessions === null ? '—' : n(c.sessions)}</strong> session{c.sessions === 1 ? '' : 's'} recorded
      </p>
      <div className="flex flex-col">
        <span className="pb-1 text-[11px] font-bold uppercase tracking-[0.06em] text-vv-purple-ink">What frustrated visitors</span>
        {c.top.length === 0 ? (
          <span className="text-[13px] text-vv-body">Nothing stood out this week.</span>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
            {c.top.map((t, i) => {
              const href = pageHref(siteUrl, t.path)
              return (
                <li key={i} className="flex items-baseline justify-between gap-3 border-0 border-t border-solid border-vv-line py-2 first:border-t-0">
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <strong className="text-vv-ink">{t.issue}</strong> on{' '}
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-vv-ink hover:text-vv-purple-deep">
                        {t.path}
                      </a>
                    ) : (
                      t.path
                    )}
                  </span>
                  <span className="flex-none text-[12px] text-vv-body tabular-nums">
                    {n(t.sessions)} session{t.sessions === 1 ? '' : 's'}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="m-0 text-[12px] text-vv-body">Watch a few Clarity recordings of these pages to see what visitors were trying to do.</p>
    </Panel>
  )
}
