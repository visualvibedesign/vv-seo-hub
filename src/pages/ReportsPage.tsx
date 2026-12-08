import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import HeaderTools from '../components/layout/HeaderTools'
import { Bone } from '../components/ui/Loading'
import Select from '../components/ui/Select'
import { useClients } from '../hooks/useClients'
import { useReportsOverview } from '../hooks/useReports'
import { agencyDate } from '../lib/agencyTime'
import { CARD, FIELD, PILL_DONE, PILL_PROGRESS, PILL_REVIEW, PILL_TODO, PILL_WAITING, siteLabel } from '../lib/ui'
import type { ClientSummary, ReportsOverview } from '../types/seo'

// Reports (/reports): every client's monthly report for one month (last month by default), from seo_reports +
// the current baselines. Reads only: creating, editing and sending stay on each client's Results page.

type Group = 'todo' | 'sent' | 'later'
type Filter = 'all' | Group
type Row = ReportsOverview['rows'][number]
type State = { label: string; pill: string; group: Group; order: number; action: string; to: string }

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All reports' },
  { value: 'todo', label: 'To do' },
  { value: 'sent', label: 'Sent' },
  { value: 'later', label: 'Can’t start yet' },
]

const TILES: { group: Group; label: string; hint: string; tone: string }[] = [
  { group: 'todo', label: 'To do', hint: 'Create, review or send', tone: 'bg-vv-orange-100 text-vv-orange-ink' },
  { group: 'sent', label: 'Sent', hint: 'Done for this month', tone: 'bg-vv-green-100 text-vv-green-ink' },
  { group: 'later', label: 'Can’t start yet', hint: 'No baseline or starts later', tone: 'bg-vv-lavender-100 text-vv-muted' },
]

const monthName =(m: string) => new Date(`${m}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function stateOf(r: Row, month: string): State {
  const base = `/clients/${r.siteId}`
  const rep = r.report
  if (rep?.status === 'sent') return { label: `Sent${rep.sentOn ? ` ${agencyDate(rep.sentOn)}` : ''}`, pill: PILL_DONE, group: 'sent', order: 5, action: 'Open', to: `${base}/results?report=${rep.id}` }
  if (rep?.hasDraft) return { label: 'Notes to review', pill: PILL_REVIEW, group: 'todo', order: 0, action: 'Review', to: `${base}/results?report=${rep.id}` }
  if (rep) return { label: 'Draft', pill: PILL_PROGRESS, group: 'todo', order: 2, action: 'Open', to: `${base}/results?report=${rep.id}` }
  if (!r.hasBaseline) return { label: 'No baseline yet', pill: PILL_TODO, group: 'later', order: 3, action: 'Baseline', to: `${base}/baseline` }
  if (r.firstMonth && month < r.firstMonth) return { label: `Starts ${monthName(r.firstMonth)}`, pill: PILL_TODO, group: 'later', order: 4, action: 'Results', to: `${base}/results` }
  return { label: 'Not started', pill: PILL_WAITING, group: 'todo', order: 1, action: 'Create', to: `${base}/results` }
}

export default function ReportsPage() {
  const [month, setMonth] = useState<string | null>(null)
  const q = useReportsOverview(month)
  const clients = useClients()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const all = useMemo(() => {
    const byId = new Map((clients.data ?? []).map((c) => [c.siteId, c]))
    const m = q.data?.month ?? ''
    return (q.data?.rows ?? [])
      .flatMap((r) => {
        const c = byId.get(r.siteId)
        return c ? [{ r, c, st: stateOf(r, m) }] : []
      })
      .sort((a, b) => a.st.order - b.st.order || a.c.name.localeCompare(b.c.name))
  }, [q.data, clients.data])

  const count = (g: Group) => all.filter((x) => x.st.group === g).length
  const term = search.trim().toLowerCase()
  const shown = all.filter((x) => (filter === 'all' || x.st.group === filter) && (!term || [x.c.name, siteLabel(x.c.siteUrl)].some((v) => v.toLowerCase().includes(term))))
  const pending = q.isPending || clients.isPending
  const failed = q.isError || clients.isError

  return (
    <>
      <span className="text-[15px] text-vv-muted">
        <Link to="/" className="text-vv-muted no-underline hover:text-vv-purple-deep">
          SEO Hub
        </Link>{' '}
        <span aria-hidden="true">›</span> <strong className="text-vv-ink">Reports</strong>
      </span>

      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-2.5">
          <h1 className="m-0 font-display text-[50px] font-semibold leading-none tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            Monthly <em className="font-medium text-vv-purple">reports.</em>
          </h1>
          <p className="m-0 max-w-[680px] text-[17px] leading-normal text-vv-body">Who still needs a report for the month. Create, review and send each one on the client’s Results page.</p>
        </div>
        <HeaderTools />
      </header>

      {q.data && !failed && (
        <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
          {TILES.map((t) => (
            <Tile key={t.group} {...t} value={count(t.group)} active={filter === t.group} onClick={() => setFilter(filter === t.group ? 'all' : t.group)} />
          ))}
        </div>
      )}

      <div role="search" className="box-border flex flex-wrap items-center gap-3 rounded-[22px] border border-solid border-vv-line bg-vv-surface p-3.5 shadow-[0_14px_30px_-24px_rgba(91,63,208,0.45)] dark:shadow-[0_18px_40px_-28px_rgba(0,0,0,.7)] phone:gap-2.5 phone:p-3">
        <label className="relative block min-w-0 flex-[1_1_280px] phone:basis-full">
          <span className="sr-only">Search by name or site</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-vv-muted">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" className={`${FIELD} min-h-11 rounded-full pl-11`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or site" />
        </label>
        {/* Show = dropdown like Month (Angel, Dec 8: was All / To do / Sent / Can't start yet pills). */}
        <Select<Filter>
          label="Show"
          value={filter}
          onChange={setFilter}
          options={FILTERS}
          className={`${FIELD} min-h-11 rounded-full`}
          wrapClassName="w-[190px] flex-none phone:w-auto phone:flex-1"
        />
        {q.data && (
          <Select
            label="Month"
            value={q.data.month}
            onChange={setMonth}
            options={q.data.months.map((m) => ({ value: m.month, label: m.title }))}
            className={`${FIELD} min-h-11 rounded-full`}
            wrapClassName="w-[200px] flex-none phone:w-auto phone:flex-1"
          />
        )}
      </div>

      {pending && (
        <div aria-busy="true" className={CARD}>
          <span role="status" className="sr-only">
            Loading reports
          </span>
          {[0, 1, 2, 3].map((i) => (
            <Bone key={i} className="h-10 w-full rounded-xl" />
          ))}
        </div>
      )}
      {failed && (
        <p role="alert" className="m-0 text-[15px] font-semibold text-vv-red">
          Couldn’t load the reports. Try again in a moment.
        </p>
      )}

      {q.data && !pending && !failed && (
        <section className={`${CARD} !gap-0 !p-3.5`} aria-label={q.data.title}>
          {shown.length === 0 ? (
            <p className="m-0 p-4 text-[15px] text-vv-body">{all.length === 0 ? 'No clients yet.' : 'No client matches.'}</p>
          ) : (
            <>
              {/* Desktop: table */}
              <div className="overflow-x-auto phone:hidden">
                <table className="w-full border-collapse text-left text-[15px]">
                  <thead>
                    <tr className="bg-vv-lavender-50 text-xs font-bold uppercase tracking-[0.1em] text-vv-body">
                      {['Client', q.data.title, 'Dates', ''].map((h, i, a) => (
                        <th key={i} scope="col" className={`whitespace-nowrap px-4 py-3.5 font-bold ${i === 0 ? 'rounded-l-xl' : ''} ${i === a.length - 1 ? 'rounded-r-xl' : ''}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(({ r, c, st }) => (
                      <tr key={c.siteId} onClick={(e) => !(e.target as HTMLElement).closest('a') && navigate(st.to)} className="cursor-pointer border-0 border-b border-solid border-vv-line last:border-b-0 hover:bg-vv-lavender-50">
                        <td className="px-4 py-3">
                          <Name c={c} />
                        </td>
                        <td className="px-4 py-3">
                          <span className={st.pill}>{st.label}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-vv-body">{r.report?.dates ?? <span className="text-vv-muted">—</span>}</td>
                        <td className="px-4 py-3 text-right">
                          <Link to={st.to} className="text-sm font-bold text-vv-purple-deep no-underline hover:underline">
                            {st.action} ›
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Phones: cards */}
              <ul className="m-0 hidden list-none flex-col gap-2 p-0 phone:flex">
                {shown.map(({ r, c, st }) => (
                  <li key={c.siteId}>
                    <Link to={st.to} className="flex flex-col gap-1.5 rounded-2xl border border-solid border-vv-line p-3.5 text-vv-ink no-underline hover:bg-vv-lavender-50">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{c.name}</span>
                          <span className="block truncate text-sm text-vv-muted">{siteLabel(c.siteUrl)}</span>
                        </span>
                        <span className={st.pill}>{st.label}</span>
                      </span>
                      {r.report?.dates && <span className="text-sm text-vv-body">{r.report.dates}</span>}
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

/** A count that is also a filter: click to show only that group, click again for All. */
function Tile({ label, hint, value, tone, active, onClick }: { label: string; hint: string; value: number; tone: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`box-border flex min-h-[84px] cursor-pointer items-center gap-3.5 rounded-[22px] border border-solid px-5 py-4 text-left font-body shadow-[0_14px_30px_-24px_rgba(91,63,208,0.45)] transition-colors dark:shadow-[0_18px_40px_-28px_rgba(0,0,0,.7)] ${
        active ? 'border-vv-purple bg-vv-lavender-50' : 'border-vv-line bg-vv-surface hover:bg-vv-lavender-50'
      }`}
    >
      <span className={`flex h-10 w-10 flex-none items-center justify-center rounded-full ${tone}`} aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-current" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[15px] font-bold text-vv-ink">{label}</span>
        <span className="text-[13px] leading-snug text-vv-muted">{hint}</span>
      </span>
      <span className="ml-auto pl-2 font-display text-[34px] font-semibold leading-none tabular-nums text-vv-ink">{value}</span>
    </button>
  )
}
