import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import HeaderTools from '../components/layout/HeaderTools'
import { Bone } from '../components/ui/Loading'
import { useClients } from '../hooks/useClients'
import { useSiteOverview } from '../hooks/useSiteData'
import { agencyDateTime } from '../lib/agencyTime'
import { scoreTone } from '../lib/siteData'
import { CARD, FIELD, PILL, PILL_DONE, PILL_TODO, PILL_WAITING, siteLabel } from '../lib/ui'
import type { ClientSummary, ConnectionState, SiteOverviewRow } from '../types/seo'

// Site connections (/connections): every client's live site and its Vibe SEO check-ins, in one list.
// Reads the hub's site overview only (no new data). A client with no site row has never had a key: "Not connected".
// Rows that need you come first; a row opens that client's Site connection page.

type Group = 'attention' | 'connected' | 'off'
type Filter = 'all' | Group

const PILL_BAD = `${PILL} bg-vv-pink-100 text-vv-pink-ink`

const STATE: Record<ConnectionState | 'none', { label: string; pill: string; group: Group; order: number }> = {
  refused: { label: 'Check-in refused', pill: PILL_BAD, group: 'attention', order: 0 },
  locked: { label: 'Key can’t be opened', pill: PILL_BAD, group: 'attention', order: 1 },
  moved: { label: 'Site URL changed', pill: PILL_WAITING, group: 'attention', order: 2 },
  silent: { label: 'Stopped checking in', pill: PILL_WAITING, group: 'attention', order: 3 },
  waiting: { label: 'Waiting for first check-in', pill: PILL_WAITING, group: 'attention', order: 4 },
  setup: { label: 'Server not set up', pill: PILL_BAD, group: 'attention', order: 5 },
  connected: { label: 'Connected', pill: PILL_DONE, group: 'connected', order: 6 },
  no_key: { label: 'Not connected', pill: PILL_TODO, group: 'off', order: 7 },
  none: { label: 'Not connected', pill: PILL_TODO, group: 'off', order: 7 },
  disconnected: { label: 'Disconnected', pill: PILL_TODO, group: 'off', order: 8 },
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'attention', label: 'Needs you' },
  { value: 'connected', label: 'Connected' },
  { value: 'off', label: 'Not connected' },
]

type Row = { c: ClientSummary; s: SiteOverviewRow | undefined; st: (typeof STATE)[keyof typeof STATE] }

export default function ConnectionsPage() {
  const clients = useClients()
  const sites = useSiteOverview()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const all = useMemo<Row[]>(() => {
    const list = (clients.data ?? []).filter((c) => c.status !== 'archived')
    return list
      .map((c) => {
        const s = sites.data?.get(c.siteId)
        return { c, s, st: STATE[s?.state ?? 'none'] }
      })
      .sort((a, b) => a.st.order - b.st.order || a.c.name.localeCompare(b.c.name))
  }, [clients.data, sites.data])

  const count = (g: Group) => all.filter((r) => r.st.group === g).length
  const term = search.trim().toLowerCase()
  const shown = all.filter((r) => (filter === 'all' || r.st.group === filter) && (!term || [r.c.name, siteLabel(r.c.siteUrl)].some((v) => v.toLowerCase().includes(term))))
  const pending = clients.isPending || sites.isPending
  const failed = clients.isError || sites.isError

  return (
    <>
      <span className="text-[15px] text-vv-muted">
        <Link to="/" className="text-vv-muted no-underline hover:text-vv-purple-deep">
          SEO Hub
        </Link>{' '}
        <span aria-hidden="true">›</span> <strong className="text-vv-ink">Site connections</strong>
      </span>

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
          <h1 className="m-0 font-display text-[50px] font-semibold leading-none tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            Site <em className="font-medium text-vv-purple">connections.</em>
          </h1>
          <p className="m-0 max-w-[680px] text-[17px] leading-normal text-vv-body">Every client’s site and its Vibe SEO check-ins. Anything that needs you is at the top.</p>
        </div>
        <HeaderTools />
      </header>

      {!pending && !failed && (
        <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
          <Tile label="Connected" value={count('connected')} dot="bg-vv-green" />
          <Tile label="Needs you" value={count('attention')} dot="bg-vv-orange" />
          <Tile label="Not connected" value={count('off')} dot="bg-vv-muted" />
        </div>
      )}

      <div role="search" className="box-border flex flex-wrap items-center gap-3 rounded-[22px] border border-solid border-vv-line bg-vv-surface p-3.5 shadow-[0_14px_30px_-24px_rgba(91,63,208,0.45)] dark:shadow-[0_18px_40px_-28px_rgba(0,0,0,.7)] phone:gap-2.5 phone:p-3">
        <label className="relative block min-w-0 flex-[1_1_320px] phone:basis-full">
          <span className="sr-only">Search by name or site</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-vv-muted">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" className={`${FIELD} min-h-11 rounded-full pl-11`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or site" />
        </label>
        <div role="radiogroup" aria-label="Show" className="flex flex-none items-center gap-1 rounded-full bg-vv-lavender-50 p-1 phone:basis-full">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="radio"
              aria-checked={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={`min-h-9 cursor-pointer whitespace-nowrap rounded-full border-0 px-4 font-body text-[14px] font-semibold phone:flex-1 phone:px-2 ${
                filter === f.value ? 'bg-vv-lavender text-vv-ink shadow-[0_4px_10px_-6px_rgba(91,63,208,0.6)]' : 'bg-transparent text-vv-body hover:bg-vv-lavender-100'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {pending && (
        <div aria-busy="true" className={CARD}>
          <span role="status" className="sr-only">
            Loading site connections
          </span>
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
      )}
      {failed && (
        <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">
          Couldn’t load the site connections. Try again in a moment.
        </p>
      )}

      {!pending && !failed && (
        <section className={`${CARD} !gap-0 !p-3.5`} aria-label="Site connections">
          {shown.length === 0 ? (
            <p className="m-0 p-4 text-[15px] text-vv-body">{all.length === 0 ? 'No clients yet.' : 'No site matches.'}</p>
          ) : (
            <>
              {/* Desktop: table */}
              <div className="overflow-x-auto phone:hidden">
                <table className="w-full border-collapse text-left text-[15px]">
                  <thead>
                    <tr className="bg-vv-lavender-50 text-xs font-bold uppercase tracking-[0.1em] text-vv-body">
                      {['Client', 'Status', 'Last check-in', 'Vibe SEO', 'Vibe Admin', 'SEO score'].map((h, i, a) => (
                        <th key={h} scope="col" className={`whitespace-nowrap px-4 py-3.5 font-bold ${i === 0 ? 'rounded-l-xl' : ''} ${i === a.length - 1 ? 'rounded-r-xl' : ''}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ c, s, st }) => (
                      <tr
                        key={c.siteId}
                        onClick={(e) => !(e.target as HTMLElement).closest('a') && navigate(`/clients/${c.siteId}/site`)}
                        className="cursor-pointer border-0 border-b border-solid border-vv-line last:border-b-0 hover:bg-vv-lavender-50"
                      >
                        <td className="px-4 py-3">
                          <Link to={`/clients/${c.siteId}/site`} className="font-bold text-vv-ink no-underline hover:underline">
                            {c.name}
                          </Link>
                          <span className="block text-sm text-vv-muted">{siteLabel(c.siteUrl)}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={st.pill}>{st.label}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-vv-body">{s?.lastCheckinAt ? agencyDateTime(s.lastCheckinAt) : <Dash />}</td>
                        <td className="px-4 py-3 tabular-nums">{s?.vibeSeo ?? <Dash />}</td>
                        <td className="px-4 py-3 tabular-nums">{s?.vibeAdmin ?? <Dash />}</td>
                        <td className="px-4 py-3">
                          <Score s={s} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Phones: cards */}
              <ul className="m-0 hidden list-none flex-col gap-2 p-0 phone:flex">
                {shown.map(({ c, s, st }) => (
                  <li key={c.siteId}>
                    <Link to={`/clients/${c.siteId}/site`} className="flex flex-col gap-1.5 rounded-2xl border border-solid border-vv-line p-3.5 text-vv-ink no-underline hover:bg-vv-lavender-50">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{c.name}</span>
                          <span className="block truncate text-sm text-vv-muted">{siteLabel(c.siteUrl)}</span>
                        </span>
                        <span className={st.pill}>{st.label}</span>
                      </span>
                      <span className="text-sm text-vv-body">
                        {s?.lastCheckinAt ? `Last check-in ${agencyDateTime(s.lastCheckinAt)}` : 'No check-in yet'}
                        {s?.vibeSeo ? ` · Vibe SEO ${s.vibeSeo}` : ''}
                      </span>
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

function Tile({ label, value, dot }: { label: string; value: number; dot: string }) {
  return (
    <div className="box-border flex items-center gap-3 rounded-[22px] border border-solid border-vv-line bg-vv-surface px-5 py-4">
      <span className={`h-2.5 w-2.5 flex-none rounded-full ${dot}`} aria-hidden="true" />
      <span className="text-[15px] font-semibold text-vv-body">{label}</span>
      <span className="ml-auto font-display text-[30px] font-semibold leading-none tabular-nums">{value}</span>
    </div>
  )
}

/** Grey when the site isn't connected now (the last score it sent). */
function Score({ s }: { s: SiteOverviewRow | undefined }) {
  if (!s || s.score === null) return <Dash />
  return <span className={`${PILL} ${s.state === 'connected' ? scoreTone(s.score) : 'bg-vv-st-todo text-vv-st-todo-ink'}`}>{s.score}</span>
}

function Dash() {
  return (
    <span aria-label="None" className="text-vv-muted">
      —
    </span>
  )
}
