import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import HeaderTools from '../components/layout/HeaderTools'
import { Bone } from '../components/ui/Loading'
import { useClients } from '../hooks/useClients'
import { useReviewQueue } from '../hooks/useReviewQueue'
import { agencyDate } from '../lib/agencyTime'
import { CARD, FIELD, PILL, PILL_TODO, siteLabel } from '../lib/ui'
import type { ClientSummary, ReviewQueueItem } from '../types/seo'

// Review queue (/review): every "Ready to review" suggestion or Claude draft, all clients, newest first.
// Open only (Angel, Dec 4): approving / discarding stays on the client page that owns it, so its rules live in one place.

type Group = 'keywords' | 'pages' | 'gbp' | 'reports'
type Filter = 'all' | Group

/** What each kind is called and the client page where it's reviewed. */
const KINDS: Record<string, { label: string; group: Group; path: string }> = {
  setup_services: { label: 'Services (client setup)', group: 'keywords', path: 'strategy/uploads' },
  setup_areas: { label: 'Areas (client setup)', group: 'keywords', path: 'strategy/uploads' },
  setup_kickoff: { label: 'Kickoff answers', group: 'keywords', path: 'strategy/uploads' },
  roles: { label: 'Keyword roles', group: 'keywords', path: 'strategy/uploads' },
  services: { label: 'Keyword services', group: 'keywords', path: 'strategy/uploads' },
  services_ai: { label: 'Keyword services', group: 'keywords', path: 'strategy/uploads' },
  intent: { label: 'Search intent', group: 'keywords', path: 'strategy/uploads' },
  triage: { label: 'Keyword triage', group: 'keywords', path: 'strategy/uploads' },
  scope: { label: 'Out-of-scope keywords', group: 'keywords', path: 'strategy/uploads' },
  matrix: { label: 'Matrix picks', group: 'keywords', path: 'strategy/uploads' },
  clusters: { label: 'Clusters', group: 'keywords', path: 'strategy/uploads' },
  hotspots: { label: 'Hotspot drafts', group: 'pages', path: 'strategy/pages' },
  brandscript: { label: 'BrandScript draft', group: 'pages', path: 'strategy/briefs' },
  page_copy: { label: 'Page copy drafts', group: 'pages', path: 'strategy/briefs' },
  map_competitors: { label: 'Maps competitors (screenshot)', group: 'gbp', path: 'strategy/gbp' },
  gbp_products: { label: 'GBP product descriptions', group: 'gbp', path: 'strategy/gbp-care' },
  gbp_posts: { label: 'GBP posts', group: 'gbp', path: 'strategy/gbp-care' },
  gbp_screenshot: { label: 'GBP numbers (screenshot)', group: 'gbp', path: '' },
  map_screenshot: { label: 'Map grid (screenshot)', group: 'gbp', path: '' },
  report_notes: { label: 'Report notes', group: 'reports', path: 'results' },
}
const OTHER = { label: 'Suggestion', group: 'keywords' as Group, path: 'strategy/uploads' }

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'keywords', label: 'Keywords' },
  { value: 'pages', label: 'Pages' },
  { value: 'gbp', label: 'GBP' },
  { value: 'reports', label: 'Reports' },
]

const kindOf = (k: string) => KINDS[k] ?? OTHER
const linkOf = (i: ReviewQueueItem) => {
  const k = kindOf(i.kind)
  const base = `/clients/${i.siteId}${k.path ? `/${k.path}` : ''}`
  return i.reportId ? `${base}?report=${i.reportId}` : base
}
/** "Nov 28 · 3 days ago" */
function waiting(at: string): string {
  const days = Math.floor((Date.now() - Date.parse(at)) / 86_400_000)
  return `${agencyDate(at)} · ${days <= 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`}`
}
/** The stored summary without its "· Ready to review" ending (the whole page is "ready to review"). */
const detail = (s: string) => s.replace(/\s*·\s*Ready to review\s*$/i, '')

const SOURCE: Record<ReviewQueueItem['source'], { label: string; pill: string }> = {
  claude: { label: 'Claude', pill: `${PILL} bg-vv-lavender-100 text-vv-purple-ink` },
  rules: { label: 'Rules', pill: PILL_TODO },
}

export default function ReviewQueuePage() {
  const q = useReviewQueue()
  const clients = useClients()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const all = useMemo(() => {
    const byId = new Map((clients.data ?? []).map((c) => [c.siteId, c]))
    return (q.data ?? []).flatMap((i) => {
      const c = byId.get(i.siteId)
      return c ? [{ i, c, k: kindOf(i.kind) }] : []
    })
  }, [q.data, clients.data])

  const count = (g: Filter) => (g === 'all' ? all.length : all.filter((x) => x.k.group === g).length)
  const term = search.trim().toLowerCase()
  const shown = all.filter((x) => (filter === 'all' || x.k.group === filter) && (!term || [x.c.name, siteLabel(x.c.siteUrl), x.k.label, x.i.summary].some((v) => v.toLowerCase().includes(term))))
  const pending = q.isPending || clients.isPending
  const failed = q.isError || clients.isError

  return (
    <>
      <span className="text-[15px] text-vv-muted">
        <Link to="/" className="text-vv-muted no-underline hover:text-vv-purple-deep">
          SEO Hub
        </Link>{' '}
        <span aria-hidden="true">›</span> <strong className="text-vv-ink">Review queue</strong>
      </span>

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
          <h1 className="m-0 font-display text-[50px] font-semibold leading-none tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            Review <em className="font-medium text-vv-purple">queue.</em>
          </h1>
          <p className="m-0 max-w-[680px] text-[17px] leading-normal text-vv-body">Every suggestion and Claude draft waiting for you, all clients. Open one to approve or discard it on its own page.</p>
        </div>
        <HeaderTools />
      </header>

      <div role="search" className="box-border flex flex-wrap items-center gap-3 rounded-[22px] border border-solid border-vv-line bg-vv-surface p-3.5 shadow-[0_14px_30px_-24px_rgba(91,63,208,0.45)] dark:shadow-[0_18px_40px_-28px_rgba(0,0,0,.7)] phone:gap-2.5 phone:p-3">
        <label className="relative block min-w-0 flex-[1_1_280px] phone:basis-full">
          <span className="sr-only">Search by client or what it is</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-vv-muted">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" className={`${FIELD} min-h-11 rounded-full pl-11`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by client or what it is" />
        </label>
        <div role="radiogroup" aria-label="Type" className="flex flex-none flex-wrap items-center gap-1 rounded-full bg-vv-lavender-50 p-1 phone:basis-full">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border-0 px-4 font-body text-[14px] font-semibold phone:flex-1 phone:justify-center phone:px-2 ${
                filter === f.value ? 'bg-vv-lavender text-vv-ink shadow-[0_4px_10px_-6px_rgba(91,63,208,0.6)]' : 'bg-transparent text-vv-body hover:bg-vv-lavender-100'
              }`}
            >
              {f.label}
              {q.data && <span className="text-[12px] font-bold text-vv-muted tabular-nums">{count(f.value)}</span>}
            </button>
          ))}
        </div>
      </div>

      {pending && (
        <div aria-busy="true" className={CARD}>
          <span role="status" className="sr-only">
            Loading the review queue
          </span>
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
      )}
      {failed && (
        <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">
          Couldn’t load the review queue. Try again in a moment.
        </p>
      )}

      {!pending && !failed && (
        <section className={`${CARD} !gap-0 !p-3.5`} aria-label="Waiting for review">
          {shown.length === 0 ? (
            <div className="flex flex-col gap-1 p-4">
              <h2 className="m-0 font-display text-[22px] font-semibold">{all.length === 0 ? 'All caught up' : 'Nothing matches'}</h2>
              <p className="m-0 text-[15px] text-vv-body">{all.length === 0 ? 'No suggestions or drafts are waiting for review.' : 'Try another type or search.'}</p>
            </div>
          ) : (
            <>
              {/* Desktop: table */}
              <div className="overflow-x-auto phone:hidden">
                <table className="w-full border-collapse text-left text-[15px]">
                  <thead>
                    <tr className="bg-vv-lavender-50 text-xs font-bold uppercase tracking-[0.1em] text-vv-body">
                      {['Client', 'What', 'From', 'Waiting since', ''].map((h, n, a) => (
                        <th key={n} scope="col" className={`whitespace-nowrap px-4 py-3.5 font-bold ${n === 0 ? 'rounded-l-xl' : ''} ${n === a.length - 1 ? 'rounded-r-xl' : ''}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ i, c, k }) => (
                      <tr key={`${i.kind}-${i.id}`} onClick={(e) => !(e.target as HTMLElement).closest('a') && navigate(linkOf(i))} className="cursor-pointer border-0 border-b border-solid border-vv-line last:border-b-0 hover:bg-vv-lavender-50">
                        <td className="px-4 py-3">
                          <Name c={c} />
                        </td>
                        <td className="px-4 py-3">
                          <span className="block font-semibold">{k.label}</span>
                          <span className="block text-sm text-vv-muted">{detail(i.summary)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={SOURCE[i.source].pill}>{SOURCE[i.source].label}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-vv-body">{waiting(i.createdAt)}</td>
                        <td className="px-4 py-3 text-right">
                          <Link to={linkOf(i)} className="whitespace-nowrap text-sm font-bold text-vv-purple-deep no-underline hover:underline">
                            Open ›
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Phones: cards */}
              <ul className="m-0 hidden list-none flex-col gap-2 p-0 phone:flex">
                {shown.map(({ i, c, k }) => (
                  <li key={`${i.kind}-${i.id}`}>
                    <Link to={linkOf(i)} className="flex flex-col gap-1.5 rounded-2xl border border-solid border-vv-line p-3.5 text-vv-ink no-underline hover:bg-vv-lavender-50">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{k.label}</span>
                          <span className="block truncate text-sm text-vv-muted">{c.name}</span>
                        </span>
                        <span className={SOURCE[i.source].pill}>{SOURCE[i.source].label}</span>
                      </span>
                      <span className="text-sm text-vv-body">{detail(i.summary)}</span>
                      <span className="text-xs text-vv-muted">{waiting(i.createdAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>

              <p className="m-0 px-2 pb-1 pt-4 text-[15px] text-vv-body">
                Showing {shown.length} of {all.length}
              </p>
            </>
          )}
        </section>
      )}
    </>
  )
}

function Name({ c }: { c: ClientSummary }) {
  return (
    <>
      <span className="font-bold text-vv-ink">{c.name}</span>
      <span className="block text-sm text-vv-muted">{siteLabel(c.siteUrl)}</span>
    </>
  )
}
