import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import SettingsTabs from '../../components/client/SettingsTabs'
import { SiteSwitch, StagingNote } from '../../components/client/SiteSwitch'
import { useClientContext } from '../../components/layout/ClientLayout'
import { LilacTable, PageHead, Panel, Soon } from '../../components/overview/OverviewParts'
import ConfirmDialog from '../../components/ui/ConfirmDialog'
import Icon, { type IconName } from '../../components/ui/Icon'
import { Bone, Spinner } from '../../components/ui/Loading'
import { useConnection, useDisconnect, useMakeKey } from '../../hooks/useConnection'
import { useSiteKind } from '../../hooks/useSiteKind'
import { agencyDateTime } from '../../lib/agencyTime'
import { ApiError } from '../../lib/api'
import { logText, openRefusal, whyNot } from '../../lib/siteConnection'
import { BTN_GHOST, BTN_LIME, CARD, FIELD, PILL, PILL_DONE, siteLabel } from '../../lib/ui'
import type { ClientDetail, SiteConnection, SiteKind } from '../../types/seo'

// Client › Settings › Site connection (/clients/{site id}/site; in the Settings side menu since Angel, Dec 5): the per-site SEO Hub key (shown once), whether the Vibe
// SEO plugin is checking in, and the check-in log. Design: docs/design/overview/Connection.dc.html. "Ask for a
// check-in" and the work log come with pushes (later).

const STEPS = [
  { t: 'Make a key', d: 'SEO Hub makes a key for this site. It’s shown once, so copy it.' },
  { t: 'Paste it in WordPress', d: 'Settings › Vibe SEO › SEO Hub key. This screen comes with Vibe SEO 1.3.0.' },
  { t: 'Add the SEO Hub address', d: 'Same screen: SEO Hub address.' },
  { t: 'Save', d: 'Saving sends the first check-in. This page turns green.' },
]
const INBOUND = ['Every published page’s title, meta, keyphrase + score', 'Missing alt text, orphan pages', 'Form entry + visitor counts', 'QA scan summary', 'What changed this week']
const OUTBOUND = ['Approved titles + metas', 'Focus keyphrases', 'Redirects', 'Target keyword in the WP pages list']

const when = (iso: string) => `${agencyDateTime(iso)} (Manila)`
const message = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

export default function ConnectionPage() {
  const c = useClientContext()
  const { kind, url, setKind } = useSiteKind(c)
  const site = siteLabel(url)
  return (
    <>
      <PageHead lead="Client" accent="settings." sub={`Site connection via Vibe SEO: the plugin on ${site} checks in once a day. Nothing is pushed to the site without your OK.`}>
        {c.staging && <SiteSwitch kind={kind} onChange={setKind} />}
      </PageHead>
      <SettingsTabs siteId={c.siteId}>
        {kind === 'staging' && <StagingNote />}
        {/* Another client or site starts clean: a key just made for one can't stay on screen. */}
        <Connection key={`${c.siteId} ${url}`} client={c} site={site} kind={kind} />
        {!c.staging && (
          <p className="m-0 text-[13px] text-vv-body">
            Building a new site? Add its staging address in{' '}
            <Link to={`/clients/${c.siteId}/strategy/setup`} className="font-semibold text-vv-purple-deep">
              Client setup
            </Link>{' '}
            to connect it too.
          </p>
        )}
      </SettingsTabs>
    </>
  )
}

function Connection({ client: c, site, kind }: { client: ClientDetail; site: string; kind: SiteKind }) {
  const q = useConnection(c.siteId, kind)
  const make = useMakeKey(c.siteId, kind)
  const off = useDisconnect(c.siteId, kind)
  const [newKey, setNewKey] = useState<string | null>(null)
  const [askNew, setAskNew] = useState(false)
  const [askOff, setAskOff] = useState(false)

  if (q.isPending) return <Bone className="h-[220px] w-full rounded-[24px]" />
  if (!q.data)
    return (
      <section className={`${CARD} items-start`}>
        <p role="alert" className="m-0 text-[14px] font-semibold text-vv-red">
          {message(q.error, 'Couldn’t load the connection.')}
        </p>
        <button type="button" className={BTN_GHOST} onClick={() => void q.refetch()}>
          Try again
        </button>
      </section>
    )
  const s = q.data
  const busy = make.isPending || off.isPending
  const makeKey = () => {
    off.reset()
    setNewKey(null)
    make.mutate(s.version, {
      onSuccess: (r) => setNewKey(r.key),
      onSettled: () => setAskNew(false),
    })
  }
  const disconnect = () => {
    make.reset()
    off.mutate(s.version, { onSuccess: () => setNewKey(null), onSettled: () => setAskOff(false) })
  }
  const error = make.error ? message(make.error, 'Couldn’t make a key. Try again.') : off.error ? message(off.error, 'Couldn’t disconnect. Try again.') : ''

  return (
    <>
      {newKey && (
        <NewKey
          key={newKey}
          value={newKey}
          site={site}
          onDone={() => {
            setNewKey(null)
            make.reset()
          }}
        />
      )}
      {error && (
        <p role="alert" className="m-0 rounded-[14px] border border-solid border-vv-error-line px-4 py-3 text-[14px] font-semibold text-vv-red">
          {error}
        </p>
      )}
      <Status s={s} site={site} busy={busy} making={make.isPending} onMake={makeKey} />

      <div className="grid grid-cols-2 items-start gap-4 [@media(max-width:1000px)]:grid-cols-1">
        <Panel title="Connection key">
          {s.hasKey ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-vv-lavender-50 p-3.5">
              <div className="min-w-0">
                <div className="font-mono text-[15px] tracking-[2px]">
                  <span aria-hidden="true">••••••••••••</span>
                  <span className="sr-only">Key ending in </span>
                  {s.last4}
                </div>
                {s.keyMadeAt && <div className="text-[12px] text-vv-body">Made {when(s.keyMadeAt)} · never shown again</div>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${BTN_GHOST} min-h-11 px-4 text-[13px]`} disabled={busy || !s.ready} onClick={() => setAskNew(true)}>
                  Make a new key
                </button>
                <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-solid border-vv-error-line bg-vv-surface px-4 text-[13px] font-semibold text-vv-red disabled:opacity-60" disabled={busy} onClick={() => setAskOff(true)}>
                  Disconnect
                </button>
              </div>
            </div>
          ) : (
            <p className="m-0 rounded-[14px] bg-vv-lavender-50 p-3.5 text-[13px] text-vv-body">No key.</p>
          )}
          <p className="m-0 text-[13px] leading-relaxed text-vv-body">One key per site, shown once and stored encrypted. A new key stops the old one right away; paste the new one in WordPress › Settings › Vibe SEO › SEO Hub key. It isn’t Vibe Admin’s hub key: that one is shared by every site and stays as it is.</p>
        </Panel>
        <Panel title="What syncs">
          <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
            <SyncLane label="Site → SEO Hub" items={INBOUND} live />
            <SyncLane label="SEO Hub → site" items={OUTBOUND} />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] items-start gap-4 [@media(max-width:1000px)]:grid-cols-1">
        {s.log.length ? (
          <CheckinLog log={s.log} />
        ) : (
          <Panel title="Check-in log">
            <p className="m-0 text-[13px] text-vv-body">No check-ins yet. Each one is listed here: when, pages seen and what changed on the site.</p>
          </Panel>
        )}
        <Panel title="Work log" right={<Soon>Later</Soon>}>
          <p className="m-0 text-[13px] leading-relaxed text-vv-body">Every title, meta or keyphrase pushed from SEO Hub shows here: before → after, who and when. Pushes wait for your confirm first.</p>
        </Panel>
      </div>

      <ConfirmDialog
        open={askNew}
        title="Make a new key?"
        body={`The current key (ending in ${s.last4 ?? '—'}) stops working right away. ${site} can’t check in until the new key is pasted in WordPress.`}
        confirmLabel="Make a new key"
        cancelLabel="Keep this key"
        busy={make.isPending}
        onConfirm={makeKey}
        onCancel={() => setAskNew(false)}
      />
      <ConfirmDialog
        open={askOff}
        title={`Disconnect ${site}?`}
        body="Its key is removed and check-ins stop right away. Everything the site already sent stays. To connect again, make a new key."
        confirmLabel="Disconnect"
        cancelLabel="Keep it"
        busy={off.isPending}
        onConfirm={disconnect}
        onCancel={() => setAskOff(false)}
      />
    </>
  )
}

function Status({ s, site, busy, making, onMake }: { s: SiteConnection; site: string; busy: boolean; making: boolean; onMake: () => void }) {
  const on = s.state === 'connected'
  const refusal = openRefusal(s)
  const last = s.lastCheckinAt ? `Last check-in ${when(s.lastCheckinAt)}` : 'No check-in yet'
  const openSite = (
    <a href={s.siteUrl} target="_blank" rel="noopener noreferrer" className={`${BTN_GHOST} min-h-11 px-[18px] text-[13px]`}>
      Open site ↗
    </a>
  )
  const refused = refusal && (
    <p className="m-0 text-[13px] font-semibold text-vv-orange-ink">
      A check-in was refused on {when(refusal.at)}: {refusal.why}.{on && ' The site itself is still connected.'}
    </p>
  )
  if (on)
    return (
      <section className="flex flex-col gap-3.5 rounded-[24px] bg-vv-green-100 px-6 py-[22px] phone:p-5" aria-label="Connection status">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4" role="status">
            <span className="flex h-[52px] w-[52px] flex-none items-center justify-center rounded-full bg-vv-surface" aria-hidden="true">
              <span className="h-[18px] w-[18px] rounded-full bg-vv-green" />
            </span>
            <div className="min-w-0">
              <h2 className="m-0 font-display text-[28px] font-semibold leading-tight">Connected</h2>
              <div className="text-[13px] text-vv-body">{last}</div>
            </div>
          </div>
          {openSite}
        </div>
        <Versions s={s} />
        {refused}
      </section>
    )
  return (
    <section className={`${CARD} !gap-4 !rounded-[24px] !border-dashed !border-vv-lavender !p-6 phone:!p-5`} aria-label="Connection status">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3" role="status">
          <span className={`${PILL} bg-vv-pink-100 text-vv-pink-ink`}>Not connected</span>
          <span className="text-[13px] text-vv-body">{last}</span>
        </div>
        {openSite}
      </div>
      <p className="m-0 text-[15px] font-semibold">{whyNot(s.state)}</p>
      {refused}
      {s.lastCheckinAt && <Versions s={s} />}
      {s.state !== 'silent' && s.state !== 'setup' && (
        <>
          <h2 className="m-0 font-display text-[26px] font-semibold leading-tight [overflow-wrap:anywhere]">Connect {site} in 4 steps</h2>
          <ol className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3 p-0">
            {STEPS.map((x, i) => (
              <li key={x.t} className="flex flex-col gap-1.5 rounded-[18px] bg-vv-lavender-50 p-4">
                <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-vv-purple font-bold text-white" aria-hidden="true">
                  {i + 1}
                </span>
                <strong>{x.t}</strong>
                <span className="text-[13px] leading-normal text-vv-body">{x.d}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      {!s.hasKey && (
        <button type="button" className={`${BTN_LIME} self-start`} disabled={busy || !s.ready} onClick={onMake}>
          {making && <Spinner />}
          Generate SEO Hub key
        </button>
      )}
    </section>
  )
}

type LogRow = SiteConnection['log'][number]
type LogFilter = 'all' | 'changes' | 'quiet'
const hasChanges = (l: LogRow) => l.seen !== null && !!(l.added || l.changed || l.gone)
const LOG_FILTERS: { v: LogFilter; icon: IconName; label: string }[] = [
  { v: 'all', icon: 'list', label: 'All check-ins' },
  { v: 'changes', icon: 'file-diff', label: 'Only check-ins with page changes' },
  { v: 'quiet', icon: 'minus', label: 'Only check-ins with no changes' },
]

/** Check-in log. Past 5 rows it gets icon-only filters: all / with changes / no changes. */
function CheckinLog({ log }: { log: LogRow[] }) {
  const [filter, setFilter] = useState<LogFilter>('all')
  const long = log.length > 5
  const rows = filter === 'all' ? log : log.filter((l) => (filter === 'changes' ? hasChanges(l) : !hasChanges(l)))
  const filters = long && (
    <div role="group" aria-label="Filter the check-in log" className="flex gap-1 rounded-full bg-vv-lavender-50 p-1">
      {LOG_FILTERS.map((f) => {
        const on = filter === f.v
        return (
          <button
            key={f.v}
            type="button"
            aria-label={f.label}
            title={f.label}
            aria-pressed={on}
            onClick={() => setFilter(f.v)}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${on ? 'bg-vv-lavender text-vv-ink' : 'text-vv-body hover:bg-vv-surface'}`}
          >
            <Icon name={f.icon} className="h-4 w-4" />
          </button>
        )
      })}
    </div>
  )
  const sub = filter === 'all' ? `The latest ${log.length}, Manila time` : `${rows.length} of the latest ${log.length}, Manila time`
  return (
    <Panel title="Check-in log" sub={sub} right={filters} flush>
      {rows.length ? (
        <LilacTable
          minWidth={480}
          head={['When', 'Result', 'Pages', 'What changed on the site']}
          rows={rows.map((l) => [
            <span key="w" className="whitespace-nowrap">
              {agencyDateTime(l.at)}
            </span>,
            <span key="r" className={PILL_DONE}>
              OK
            </span>,
            l.seen ?? '—',
            logText(l),
          ])}
        />
      ) : (
        <p className="m-0 px-5 pb-5 text-[13px] text-vv-body">{filter === 'changes' ? 'No check-ins with page changes.' : 'Every check-in had page changes.'}</p>
      )}
    </Panel>
  )
}

/** One direction of "What syncs": live (site → hub, every check-in) or later (hub → site, with pushes). */
function SyncLane({ label, items, live = false }: { label: string; items: string[]; live?: boolean }) {
  return (
    <div className={`flex flex-col gap-3 rounded-[16px] p-4 ${live ? 'bg-vv-green-100' : 'border border-dashed border-vv-lavender bg-vv-lavender-50'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`text-[11px] font-bold uppercase tracking-[0.05em] ${live ? 'text-vv-green-ink' : 'text-vv-purple-ink'}`}>{label}</span>
        {live ? <span className={`${PILL} !px-2.5 !py-0.5 !text-[11px] bg-vv-surface text-vv-green-ink`}>Every check-in</span> : <Soon>Later</Soon>}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {items.map((x) => (
          <li key={x} className={`flex items-start gap-2.5 text-[13px] leading-snug ${live ? '' : 'text-vv-body'}`}>
            {live ? (
              <span className="mt-px flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full bg-vv-green text-white" aria-hidden="true">
                <Icon name="check" className="h-3 w-3" />
              </span>
            ) : (
              <span className="mt-[3px] h-3 w-3 flex-none rounded-full border-2 border-solid border-vv-purple" aria-hidden="true" />
            )}
            {x}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What the last check-in said the site runs. "—" = it didn't say. */
function Versions({ s }: { s: SiteConnection }) {
  const items: [string, string | null][] = [
    ['Vibe SEO', s.vibeSeo],
    ['Vibe Admin', s.vibeAdmin],
    ['SEO plugin', s.seoPlugin],
  ]
  return (
    <dl className="m-0 flex flex-wrap gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="flex items-baseline gap-1.5 rounded-full border border-solid border-vv-line bg-vv-surface px-3.5 py-1.5 text-[13px]">
          <dt className="text-vv-body">{k}</dt>
          <dd className="m-0 font-bold">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The key, this once. It's only in this page's memory: leaving or Done removes it. */
function NewKey({ value, site, onDone }: { value: string; site: string; onDone: () => void }) {
  const box = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState<'' | 'yes' | 'no'>('')
  useEffect(() => {
    box.current?.focus({ preventScroll: true })
    box.current?.scrollIntoView({ block: 'center' })
  }, [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied('yes')
    } catch {
      box.current?.select()
      setCopied('no')
    }
  }
  return (
    <section className={`${CARD} !gap-3 !rounded-[24px] !border-2 !border-vv-purple !p-6 phone:!p-5`} aria-label="Your new key">
      <h2 className="m-0 font-display text-[24px] font-semibold leading-tight [overflow-wrap:anywhere]">Copy the key for {site} now</h2>
      <p className="m-0 text-[14px] text-vv-body">It’s shown only this once. If you lose it, make a new one.</p>
      <div className="flex flex-wrap items-center gap-3">
        <input ref={box} readOnly value={value} aria-label="SEO Hub key" autoComplete="off" spellCheck={false} onFocus={(e) => e.target.select()} className={`${FIELD} min-w-0 flex-[1_1_280px] !font-mono !text-[14px]`} />
        <button type="button" className={BTN_LIME} onClick={() => void copy()}>
          {copied === 'yes' ? 'Copied ✓' : 'Copy'}
        </button>
        <button type="button" className={BTN_GHOST} onClick={onDone}>
          Done, hide it
        </button>
      </div>
      <p role="status" className="m-0 min-h-[18px] text-[13px] text-vv-body">
        {copied === 'yes' ? 'Copied. Paste it in WordPress, then press Done.' : copied === 'no' ? 'The browser blocked Copy. The key is selected: press Ctrl+C.' : ''}
      </p>
    </section>
  )
}
