import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useSiteData } from '../../hooks/useSiteData'
import { agencyDateTime } from '../../lib/agencyTime'
import { clientPath } from '../../lib/clientSetup'
import { BTN_GHOST } from '../../lib/ui'
import type { SiteVisits } from '../../types/seo'
import { Bone } from '../ui/Loading'
import { Panel, Tile } from './OverviewParts'

// Website visits on the client Overview: the site's own visit counter (Vibe Admin), sent with each Vibe SEO
// check-in: last 7 days vs the 7 before, and (Vibe SEO 1.4.0+, `weekly.days30`) last 30 days vs the period before. No Google account needed. Numbers are exactly what the site sent;
// nothing sent = an honest empty state, never sample numbers.

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

type Span = 7 | 30
const PREV: Record<Span, string> = { 7: 'last week', 30: 'the 30 days before' }
const cap = (t: string) => t[0].toUpperCase() + t.slice(1)

// The visit counter sends some sources as short codes (utm_source=ig…): show the full name. Unknown names stay as sent.
const SOURCE_NAMES: Record<string, string> = { ig: 'Instagram', fb: 'Facebook', li: 'LinkedIn', yt: 'YouTube', tt: 'TikTok', pin: 'Pinterest', gbp: 'Google Business Profile' }
const sourceName = (name: string) => SOURCE_NAMES[name.trim().toLowerCase()] ?? name

function Change({ n, span }: { n: { now: number; before: number | null }; span: Span }) {
  const prev = PREV[span]
  if (n.before === null) return <>{cap(prev)}: —</>
  if (n.before === 0) return <>{cap(prev)}: 0</>
  const p = Math.round(((n.now - n.before) / n.before) * 100)
  if (p === 0) return <>Same as {prev} ({n.before})</>
  return (
    <>
      <span className={`font-semibold ${p > 0 ? 'text-vv-green-ink' : 'text-vv-red'}`}>{`${p > 0 ? '+' : '−'}${Math.abs(p)}%`}</span> vs {prev} ({n.before})
    </>
  )
}

function List({ head, items }: { head: string; items: { key: string; label: ReactNode; n: number }[] }) {
  if (!items.length) return null
  return (
    <div className="flex min-w-0 flex-col">
      <span className="pb-1 text-[11px] font-bold uppercase tracking-[0.06em] text-vv-purple-ink">{head}</span>
      {items.map((i) => (
        <div key={i.key} className="flex items-center justify-between gap-3 border-0 border-t border-solid border-vv-line py-2 text-[13px] first:border-t-0">
          <span className="min-w-0 truncate">{i.label}</span>
          <span className="flex-none font-semibold tabular-nums">{i.n}</span>
        </div>
      ))}
    </div>
  )
}

/** A page's link on the live site (path only, never a query). */
const pageHref = (siteUrl: string, path: string) => {
  try {
    return new URL(path, siteUrl).href
  } catch {
    return null
  }
}

/** "12 visits from AI assistants (ChatGPT 9, Perplexity 3), up from 5". 30 days only; nothing when not sent. */
function AiLine({ ai }: { ai: NonNullable<SiteVisits['ai']> }) {
  const now = ai.reduce((s, a) => s + a.now, 0)
  const known = ai.every((a) => a.before !== null)
  const before = ai.reduce((s, a) => s + (a.before ?? 0), 0)
  const by = ai.filter((a) => a.now > 0).sort((a, b) => b.now - a.now)
  const prev = !known || !ai.length ? '' : before === now ? `, same as the 30 days before` : now === 0 ? ` (${before} in the 30 days before)` : `, ${now > before ? 'up' : 'down'} from ${before}`
  return (
    <p className="m-0 rounded-[14px] bg-vv-lavender-50 px-3.5 py-2.5 text-[13px] text-vv-body">
      {now === 0 ? (
        <>No visits from AI assistants{prev}.</>
      ) : (
        <>
          <strong className="text-vv-ink">
            {now} visit{now === 1 ? '' : 's'} from AI assistants
          </strong>{' '}
          ({by.map((a) => `${a.name} ${a.now}`).join(', ')}){prev}.
        </>
      )}{' '}
      <span className="text-[12px]">ChatGPT, Perplexity, Claude and Gemini.</span>
    </p>
  )
}

function Body({ v, span, siteUrl }: { v: SiteVisits; span: Span; siteUrl: string }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 [@media(max-width:520px)]:grid-cols-1">
        <Tile tone="purple" label="Visitors" value={v.visitors ? v.visitors.now : '—'} note={v.visitors ? <Change n={v.visitors} span={span} /> : 'Not sent'} />
        <Tile tone="green" label="Page views" value={v.views ? v.views.now : '—'} note={v.views ? <Change n={v.views} span={span} /> : 'Not sent'} />
      </div>
      {span === 30 && v.ai && <AiLine ai={v.ai} />}
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 [@media(max-width:760px)]:grid-cols-1">
        <List
          head="Top pages"
          items={v.top.map((t, i) => {
            const href = t.path ? pageHref(siteUrl, t.path) : null
            const name = t.title || t.path || 'Untitled'
            return {
              key: `${t.path ?? ''}-${i}`,
              n: t.views,
              label: href ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="text-vv-ink no-underline hover:text-vv-purple-deep hover:underline">
                  {name}
                </a>
              ) : (
                name
              ),
            }
          })}
        />
        <List head="Where visitors came from" items={v.sources.map((s) => ({ key: s.name, label: sourceName(s.name), n: s.visits }))} />
      </div>
    </>
  )
}

function SpanSwitch({ span, onChange }: { span: Span; onChange: (s: Span) => void }) {
  return (
    <span className="inline-flex rounded-full border border-solid border-vv-field-line bg-vv-surface p-1" role="group" aria-label="How many days">
      {([7, 30] as const).map((s) => (
        <button key={s} type="button" aria-pressed={s === span} onClick={() => onChange(s)} className={`min-h-9 rounded-full border-0 px-4 text-[13px] font-semibold ${s === span ? 'bg-vv-purple text-white' : 'bg-transparent text-vv-body'}`}>
          {s} days
        </button>
      ))}
    </span>
  )
}

export default function WebsiteVisits({ siteId, siteUrl }: { siteId: string; siteUrl: string }) {
  const q = useSiteData(siteId, 'live')
  const d = q.data
  const [pick, setPick] = useState<Span>(7)
  // 30 days only once the site sends it (Vibe SEO 1.4.0+); until then the card is the week, with no switch.
  const span: Span = pick === 30 && d?.visitsMonth ? 30 : 7
  const v = (span === 30 ? d?.visitsMonth : d?.visits) ?? null
  // 30 days always reads "Last 30 days" (it's 31 calendar days, like the client's own Vibe Admin box); the week shows its dates.
  const range = span === 7 && v?.from && v.to ? `${day(v.from)} – ${day(v.to)}` : `Last ${span} days`
  const siteLink = (
    <Link to={clientPath(siteId, 'site')} className={`${BTN_GHOST} min-h-10 px-4 text-[13px] no-underline`}>
      Site connection
    </Link>
  )
  return (
    <Panel title="Website visits" sub={v ? `${range} · the site’s own counter (Vibe Admin)` : 'From the site’s own counter (Vibe Admin), no Google account needed'} right={
        v && (d?.visitsMonth || d?.state !== 'connected') ? (
          <span className="flex flex-wrap items-center gap-2">
            {d?.visitsMonth && <SpanSwitch span={span} onChange={setPick} />}
            {d?.state !== 'connected' && siteLink}
          </span>
        ) : undefined
      }
    >
      {q.isPending && <Bone className="h-[160px] w-full rounded-[18px]" />}
      {q.isError && <p className="m-0 text-[14px] font-semibold text-vv-red">Couldn’t load the site’s visits. Try again in a moment.</p>}
      {d && v && d.state !== 'connected' && d.lastCheckinAt && (
        <p className="m-0 rounded-[14px] bg-vv-orange-100 px-3.5 py-2.5 text-[13px] text-vv-orange-ink">Not connected right now. This is what the site last sent, on {agencyDateTime(d.lastCheckinAt)} (Manila).</p>
      )}
      {d && v && <Body v={v} span={span} siteUrl={siteUrl} />}
      {d && !v && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-vv-body">
          {d.lastCheckinAt ? (
            <div className="min-w-0 flex-1">
              <p className="m-0">The site checks in but doesn’t send visits yet. On the site:</p>
              <ol className="m-0 mt-1.5 flex list-decimal flex-col gap-1 pl-5">
                <li>Update Vibe SEO to 1.4.0 or newer.</li>
                <li>
                  Turn on “SEO client”: go to <strong>SEO → Overview</strong> and tick <strong>“Include in the weekly SEO report”</strong>. Or in the setup wizard
                  (<strong>Settings → Vibe Admin → Agency → Run the SEO setup</strong>), tick <strong>“This is an SEO client”</strong>. Visits are only sent when this is on.
                </li>
                <li>Keep Vibe Admin’s visit counter on.</li>
                <li>Click <strong>“Check in now”</strong> in <strong>Settings → Vibe SEO</strong> (or wait for the daily check-in), then reload this page.</li>
              </ol>
            </div>
          ) : (
            <span>Connect the site to see its visits here.</span>
          )}
          {siteLink}
        </div>
      )}
    </Panel>
  )
}
