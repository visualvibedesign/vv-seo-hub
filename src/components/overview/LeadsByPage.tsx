import { Link } from 'react-router'
import { useSiteData } from '../../hooks/useSiteData'
import { clientPath } from '../../lib/clientSetup'
import { BTN_GHOST } from '../../lib/ui'
import type { SiteLeads } from '../../types/seo'
import { Bone } from '../ui/Loading'
import { LilacTable, Panel } from './OverviewParts'

// Client Conversions (moved from Overview › Traffic, Dec 15): which pages bring leads, last 30 days, as the site worked it out (Vibe SEO's monthly
// report, `weekly.cro`). Leads = Fluent Forms entries only, counted for the page the form was sent from. Numbers are
// exactly what the site sent; nothing sent = an honest empty state, never 0.

const n = (x: number) => x.toLocaleString('en-US')
const pc = (x: number) => `${x.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`

const pageHref = (siteUrl: string, path: string) => {
  try {
    return new URL(path, siteUrl).href
  } catch {
    return null
  }
}

function PageLink({ siteUrl, path, title }: { siteUrl: string; path: string | null; title: string | null }) {
  const href = path ? pageHref(siteUrl, path) : null
  const name = title || path || 'Untitled'
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-vv-ink no-underline hover:text-vv-purple-deep hover:underline">
      {name}
    </a>
  ) : (
    <>{name}</>
  )
}

/** Clarity columns, % of the page's Clarity sessions. Red from the plugin's own "hot" marks (SEO → Monthly report). */
const CLARITY_COLS: { key: 'scroll' | 'rage' | 'dead' | 'quick'; label: string; hot: number | null }[] = [
  { key: 'scroll', label: 'Scroll', hot: null },
  { key: 'rage', label: 'Rage', hot: 5 },
  { key: 'dead', label: 'Dead', hot: 10 },
  { key: 'quick', label: 'Quick back', hot: 15 },
]

const TIP_TONE: Record<SiteLeads['tips'][number]['level'], { bg: string; ink: string; label: string }> = {
  bad: { bg: 'bg-vv-pink-100', ink: 'text-vv-pink-ink', label: 'Fix' },
  warn: { bg: 'bg-vv-orange-100', ink: 'text-vv-orange-ink', label: 'Check' },
  info: { bg: 'bg-vv-lavender-100', ink: 'text-vv-purple-ink', label: 'Note' },
  good: { bg: 'bg-vv-green-100', ink: 'text-vv-green-ink', label: 'Model page' },
}

/** `counterNew`: the visit counter had no views in the 30 days before (`days30.views[1]` is 0, same as Site check's "too new to tell"). */
function Body({ l, siteUrl, counterNew, withTips }: { l: SiteLeads; siteUrl: string; counterNew: boolean; withTips: boolean }) {
  const forms = l.leads !== null
  const traffic = l.clarity ? 'Sessions' : 'Page views'
  return (
    <>
      {forms ? (
        <p className="m-0 text-[14px] text-vv-body">
          <strong className="font-display text-[22px] font-semibold text-vv-ink tabular-nums">{n(l.leads!)}</strong> lead{l.leads === 1 ? '' : 's'} in the last {l.days ?? 30} days
          {l.conv !== null && <> · {pc(l.conv)} of {l.clarity ? 'sessions' : 'page views'}</>}
          {!!l.unknown && (
            <>
              {' '}
              · {n(l.unknown)} didn’t record {l.unknown === 1 ? 'its page' : 'their page'}
            </>
          )}
        </p>
      ) : (
        <p className="m-0 rounded-[14px] bg-vv-lavender-50 px-3.5 py-2.5 text-[13px] text-vv-body">Leads are counted from Fluent Forms. It isn’t active on this site.</p>
      )}
      {forms && counterNew && !l.clarity && (
        <p className="m-0 rounded-[14px] bg-vv-orange-100 px-3.5 py-2.5 text-[13px] text-vv-orange-ink">The visit counter started less than 30 days ago, so page views are low and conversion rates look high for now. Leads are counted for the full 30 days.</p>
      )}
      {l.clarityProblem && <p className="m-0 rounded-[14px] bg-vv-orange-100 px-3.5 py-2.5 text-[13px] text-vv-orange-ink">Clarity reports a problem on the site, so session numbers may be missing. Check Clarity in the site’s Vibe Admin settings.</p>}

      {l.pages.length > 0 ? (
        <div className="-mx-5">
          <LilacTable
            minWidth={l.clarity ? 720 : 460}
            right={l.clarity ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3]}
            head={['Page', traffic, 'Leads', 'Conv.', ...(l.clarity ? CLARITY_COLS.map((c) => c.label) : [])]}
            rows={l.pages.map((p) => [
              <span key="p" className="block max-w-[340px] truncate">
                <PageLink siteUrl={siteUrl} path={p.path} title={p.title} />
              </span>,
              <span key="t" className="tabular-nums">{p.traffic === null ? '—' : n(p.traffic)}</span>,
              <span key="l" className={`tabular-nums ${p.leads ? 'font-semibold text-vv-green-ink' : ''}`}>{p.leads === null ? '—' : n(p.leads)}</span>,
              <span key="c" className="tabular-nums">{p.conv === null ? '—' : pc(p.conv)}</span>,
              ...(l.clarity
                ? CLARITY_COLS.map((c) => {
                    const v = p[c.key]
                    return (
                      <span key={c.key} className={`tabular-nums ${v !== null && c.hot !== null && v >= c.hot ? 'font-semibold text-vv-red' : ''}`}>
                        {v === null ? '—' : pc(v)}
                      </span>
                    )
                  })
                : []),
            ])}
          />
        </div>
      ) : (
        <p className="m-0 text-[13px] text-vv-body">No page visits in the last {l.days ?? 30} days.</p>
      )}

      {withTips && l.tips.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-vv-purple-ink">What the site suggests</span>
          <TipList tips={l.tips} siteUrl={siteUrl} />
        </div>
      )}
    </>
  )
}

/** Fix first, model page last (Conversions page order). */
const TIP_ORDER: Record<SiteLeads['tips'][number]['level'], number> = { bad: 0, warn: 1, info: 2, good: 3 }

function TipList({ tips, siteUrl }: { tips: SiteLeads['tips']; siteUrl: string }) {
  const sorted = [...tips].sort((a, b) => TIP_ORDER[a.level] - TIP_ORDER[b.level])
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {sorted.map((t, i) => {
        const tone = TIP_TONE[t.level]
        return (
          <li key={i} className={`rounded-[14px] px-3.5 py-2.5 text-[13px] ${tone.bg}`}>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className={`text-[11px] font-bold uppercase tracking-[0.05em] ${tone.ink}`}>{tone.label}</span>
              <strong className="text-vv-ink">{t.title}</strong>
            </span>
            {t.text && <span className="block text-vv-body">{t.text}</span>}
            {t.path && (
              <span className="block text-[12px]">
                <PageLink siteUrl={siteUrl} path={t.path} title={t.path} />
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Conversions › "What to fix": the site's own tips (Vibe SEO monthly report), fix first, the model page last. */
export function LeadTips({ siteId, siteUrl }: { siteId: string; siteUrl: string }) {
  const l = useSiteData(siteId, 'live').data?.leads ?? null
  if (!l) return null // Leads by page already says why there's no data
  return (
    <Panel title="What to fix" sub="Written by the site (Vibe SEO). A page needs 20+ visits before it gets a tip.">
      {l.tips.length === 0 ? <p className="m-0 text-[13px] text-vv-body">Nothing to fix right now.</p> : <TipList tips={l.tips} siteUrl={siteUrl} />}
    </Panel>
  )
}

/** Overview › Traffic: one line with the 30-day leads, linking to Conversions for the details. */
export function LeadsSummary({ siteId }: { siteId: string }) {
  const d = useSiteData(siteId, 'live').data
  const l = d?.leads ?? null
  return (
    <Panel
      title="Leads"
      right={
        <Link to={clientPath(siteId, 'conversions')} className="text-[13px] font-semibold text-vv-purple-deep">
          Conversions ›
        </Link>
      }
    >
      <div className="text-[14px] text-vv-body">
        {!d ? (
          <Bone className="h-5 w-48 rounded-full" />
        ) : !l ? (
          'Leads by page, what to fix and Clarity are on the Conversions page.'
        ) : l.leads === null ? (
          'Leads are counted from Fluent Forms. It isn’t active on this site.'
        ) : (
          <>
            <strong className="font-display text-[22px] font-semibold text-vv-ink tabular-nums">{n(l.leads)}</strong> lead{l.leads === 1 ? '' : 's'} in the last {l.days ?? 30} days
            {l.conv !== null && <> · {pc(l.conv)} of {l.clarity ? 'sessions' : 'page views'}</>}
          </>
        )}
      </div>
    </Panel>
  )
}

export default function LeadsByPage({ siteId, siteUrl, withTips = true }: { siteId: string; siteUrl: string; withTips?: boolean }) {
  const q = useSiteData(siteId, 'live')
  const d = q.data
  const l = d?.leads ?? null
  return (
    <Panel
      title="Leads by page"
      sub={l ? `Last ${l.days ?? 30} days · worked out by the site (Vibe SEO monthly report)` : 'Which pages bring form leads, from the site’s Vibe SEO check-in'}
      right={
        d && !l ? (
          <Link to={clientPath(siteId, 'site')} className={`${BTN_GHOST} min-h-10 px-4 text-[13px] no-underline`}>
            Site connection
          </Link>
        ) : undefined
      }
    >
      {q.isPending && <Bone className="h-[160px] w-full rounded-[18px]" />}
      {q.isError && <p className="m-0 text-[14px] font-semibold text-vv-red">Couldn’t load the site’s leads. Try again in a moment.</p>}
      {d && l && <Body l={l} siteUrl={siteUrl} counterNew={d.visitsMonth?.views?.before === 0} withTips={withTips} />}
      {d && !l && (
        <p className="m-0 text-[13px] text-vv-body">
          {!d.lastCheckinAt ? (
            'Connect the site to see which pages bring leads.'
          ) : !d.week ? (
            <>
              Turn on <strong>“Include in the weekly SEO report”</strong> on the site (<strong>SEO → Overview</strong>), then click <strong>“Check in now”</strong> in <strong>Settings → Vibe SEO</strong>.
            </>
          ) : (
            <>
              No leads data yet. It comes with the site’s next check-in (click <strong>“Check in now”</strong> in <strong>Settings → Vibe SEO</strong>). If it still doesn’t show, the site’s Vibe SEO monthly report isn’t set up.
            </>
          )}
        </p>
      )}
    </Panel>
  )
}
