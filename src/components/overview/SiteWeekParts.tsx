import { Link } from 'react-router'
import { useSiteData } from '../../hooks/useSiteData'
import { clientPath } from '../../lib/clientSetup'
import type { SiteData, SiteWeek } from '../../types/seo'
import { Bone } from '../ui/Loading'
import Icon from '../ui/Icon'
import { Panel } from './OverviewParts'

// What the Vibe SEO check-in already stores but no screen showed (Dec 4): the plugin's To do list (SEO → Overview),
// the checklist + score trend, and the site's week. Numbers are exactly what the site sent; a field it never sent
// is "—", never 0. Each line's link to the site's admin is left out on purpose (the hub keeps no admin links).

type Summary = NonNullable<SiteData['summary']>

/** The plugin's To do lines, in its order and words: [field, one, many, all done]. */
const TODO: [keyof Summary, string, string, string][] = [
  ['noMeta', 'page without a meta description', 'pages without a meta description', 'Every page has a meta description'],
  ['noKeyphrase', 'page without a focus keyphrase', 'pages without a focus keyphrase', 'Every page has a focus keyphrase'],
  ['dupKw', 'keyphrase used on more than one page', 'keyphrases used on more than one page', 'Every keyphrase is unique'],
  ['longTitle', 'SEO title longer than 60 characters', 'SEO titles longer than 60 characters', 'SEO titles fit in Google'],
  ['noAlt', 'image missing alt text', 'images missing alt text', 'Every image has alt text'],
  ['noImage', 'page without a featured image', 'pages without a featured image', 'Every page has a featured image'],
  ['orphans', 'page with no links pointing to it', 'pages with no links pointing to them', 'Every page has links pointing to it'],
  ['stale', 'page not updated in over a year', 'pages not updated in over a year', 'Every page updated in the last year'],
]

const n = (x: number) => x.toLocaleString('en-US')

/** One line per check: green with a tick at 0, red with the count, grey "—" when the site never sent it. */
export function TodoList({ s }: { s: SiteData['summary'] }) {
  return (
    <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
      {TODO.map(([key, one, many, done]) => {
        const v = s?.[key] ?? null
        return (
          <li key={key} className="flex items-start gap-2.5 border-0 border-t border-solid border-vv-line py-2 first:border-t-0 first:pt-0">
            {v === null ? (
              <>
                <span aria-hidden="true" className="mt-[5px] h-2.5 w-2.5 flex-none rounded-full bg-vv-lavender" />
                <span className="text-vv-body">
                  — {many} <span className="text-[12px]">(not sent by the site)</span>
                </span>
              </>
            ) : v === 0 ? (
              <>
                <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-vv-green-ink" />
                <span className="font-semibold text-vv-green-ink">{done}</span>
              </>
            ) : (
              <>
                <span aria-hidden="true" className="mt-[5px] h-2.5 w-2.5 flex-none rounded-full bg-vv-red" />
                <span>
                  <strong className="tabular-nums text-vv-red">{n(v)}</strong> {v === 1 ? one : many}
                </span>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** "Checklist: 8 of 20 done", or nothing when the site never sent it. */
export function Checklist({ s }: { s: SiteData['summary'] | undefined }) {
  if (!s || s.checklistDone === null || s.checklistTotal === null) return null
  return (
    <span className="font-semibold text-vv-ink">
      Checklist: {s.checklistDone} of {s.checklistTotal} done
    </span>
  )
}

/** Score now vs 7 days ago, from the site's week. null = not sent. */
export function ScoreTrend({ score }: { score: SiteWeek['score'] | undefined }) {
  if (!score || score.before === null) return null
  const d = score.now - score.before
  if (d === 0) return <span>Same as last week</span>
  return (
    <span>
      <span className={`font-semibold ${d > 0 ? 'text-vv-green-ink' : 'text-vv-red'}`}>
        {d > 0 ? '▲' : '▼'} {Math.abs(d)}
      </span>{' '}
      vs last week ({score.before})
    </span>
  )
}

const HEAD = 'text-[11px] font-bold uppercase tracking-[0.05em] text-vv-purple-ink'

const day = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** A page's link on the site (path only). */
const pageHref = (siteUrl: string, path: string) => {
  try {
    return new URL(path, siteUrl).href
  } catch {
    return null
  }
}

function Stat({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-[14px] bg-vv-lavender-50 px-3 py-2.5">
      <span className="font-display text-[22px] font-semibold leading-none tabular-nums text-vv-ink">{value}</span>
      <span className="text-[12px] leading-tight text-vv-body">{label}</span>
      {note && <span className="text-[11px] leading-tight text-vv-body">{note}</span>}
    </div>
  )
}

/** The week's numbers + what changed. `w` null = the site doesn't send its week: say how to turn it on. */
export function WeekBody({ w, siteUrl, checkedIn }: { w: SiteWeek | null; siteUrl: string; checkedIn: boolean }) {
  if (!w)
    return (
      <p className="m-0 text-[13px] text-vv-body">
        {checkedIn ? (
          <>
            Turn on <strong>“Include in the weekly SEO report”</strong> on the site (<strong>SEO → Overview</strong>), then click <strong>“Check in now”</strong> in <strong>Settings → Vibe SEO</strong>.
          </>
        ) : (
          'Connect the site to see its week here.'
        )}
      </p>
    )
  const forms = w.forms
  const care = w.care
  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid grid-cols-3 gap-2 [@media(max-width:520px)]:grid-cols-1">
        <Stat label="Form entries" value={forms ? n(forms.now) : '—'} note={forms ? (forms.before === null ? 'Last week: —' : `Last week: ${n(forms.before)}`) : null} />
        <Stat label="Redirects added" value={w.redirects === null ? '—' : n(w.redirects)} />
        <div className="flex min-w-0 flex-col gap-1 rounded-[14px] bg-vv-lavender-50 px-3 py-2.5">
          <span className="font-display text-[22px] font-semibold leading-none tabular-nums text-vv-ink">{care ? `${care.done}/${care.total}` : '—'}</span>
          <span className="text-[12px] leading-tight text-vv-body">Weekly care done</span>
          {care && care.total > 0 && (
            <span className="h-1.5 w-full overflow-hidden rounded-full bg-vv-lavender-100" role="img" aria-label={`${care.done} of ${care.total} done`}>
              <span className="block h-full rounded-full bg-vv-purple" style={{ width: `${Math.min(100, Math.round((care.done / care.total) * 100))}%` }} />
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col">
        <span className={`${HEAD} pb-1`}>What changed</span>
        {w.changed === null ? (
          <span className="text-[13px] text-vv-body">—</span>
        ) : w.changed.length === 0 ? (
          <span className="text-[13px] text-vv-body">No pages added or updated this week.</span>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
            {w.changed.map((c, i) => {
              const href = c.path ? pageHref(siteUrl, c.path) : null
              const name = c.title || c.path || 'Untitled'
              return (
                <li key={`${c.path ?? ''}-${i}`} className="flex items-center gap-2 border-0 border-t border-solid border-vv-line py-2 first:border-t-0">
                  <span className={`flex-none rounded-full px-2 py-0.5 text-[11px] font-bold ${c.kind === 'new' ? 'bg-vv-green-100 text-vv-green-ink' : 'bg-vv-lavender-100 text-vv-purple-ink'}`}>{c.kind === 'new' ? 'New' : 'Updated'}</span>
                  <span className="min-w-0 flex-1 truncate">
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-vv-ink no-underline hover:text-vv-purple-deep hover:underline">
                        {name}
                      </a>
                    ) : (
                      name
                    )}
                  </span>
                  {c.on && <span className="flex-none text-[12px] text-vv-body">{day(c.on)}</span>}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

/** The site's quick wins + internal link ideas, as its weekly report wrote them (admin links left out). */
export function NextMovesBody({ w }: { w: SiteWeek }) {
  if (w.wins === null && w.links === null) return <p className="m-0 text-[13px] text-vv-body">Quick wins and link ideas come with the site’s next check-in.</p>
  const more = w.linksTotal !== null && w.links ? w.linksTotal - w.links.length : 0
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <span className={HEAD}>Quick wins</span>
        {!w.wins?.length ? (
          <span className="text-[13px] text-vv-body">{w.wins ? 'No quick wins this week.' : '—'}</span>
        ) : (
          <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-[13px]">
            {w.wins.map((x, i) => (
              <li key={i} className="pl-1">
                <strong className="text-vv-ink">{x.title}</strong>
                {x.text && <span className="block text-vv-body">{x.text}</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-col gap-2 border-0 border-t border-solid border-vv-line pt-3.5">
        <span className={HEAD}>Link ideas</span>
        {!w.links?.length ? (
          <span className="text-[13px] text-vv-body">{w.links ? 'No link ideas right now.' : '—'}</span>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0 text-[13px]">
            {w.links.map((l, i) => (
              <li key={i} className="border-0 border-t border-solid border-vv-line py-2 first:border-t-0 first:pt-0">
                On <strong className="text-vv-ink">{l.from}</strong>, link <em className="font-semibold not-italic text-vv-purple-deep">“{l.anchor}”</em> to <strong className="text-vv-ink">{l.to}</strong>
              </li>
            ))}
            {more > 0 && (
              <li className="pt-1 text-[12px] text-vv-body">
                +{more} more on the site’s <strong>SEO → Links</strong>
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  )
}

/** Client Overview › Progress: next moves for the live site. Hidden until the site sends its week (the This week card says how). */
export function NextMovesCard({ siteId }: { siteId: string }) {
  const q = useSiteData(siteId, 'live')
  const w = q.data?.week
  if (!w) return null
  return (
    <Panel title="Next moves from the site" sub="Quick wins and link ideas from the site’s weekly report">
      <NextMovesBody w={w} />
    </Panel>
  )
}

/** Client Overview › Progress: the live site's week. */
export default function ThisWeekCard({ siteId, siteUrl }: { siteId: string; siteUrl: string }) {
  const q = useSiteData(siteId, 'live')
  const d = q.data
  return (
    <Panel
      title="This week on the site"
      sub="From the site’s Vibe SEO check-in"
      right={
        <Link to={clientPath(siteId, 'site-check')} className="text-[13px] font-semibold text-vv-purple-deep">
          Site check
        </Link>
      }
    >
      {q.isPending && <Bone className="h-[120px] w-full rounded-[18px]" />}
      {q.isError && <p className="m-0 text-[14px] font-semibold text-vv-red">Couldn’t load the site’s week. Try again in a moment.</p>}
      {d && <WeekBody w={d.week} siteUrl={siteUrl} checkedIn={Boolean(d.lastCheckinAt)} />}
    </Panel>
  )
}
