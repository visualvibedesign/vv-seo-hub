import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useGoogleSetup } from '../../hooks/useGoogle'
import { ApiError, saveGoogleLink } from '../../lib/api'
import { BTN_GHOST, BTN_LIME, BTN_LINK, CARD, FIELD, LABEL, PILL } from '../../lib/ui'
import type { ClientDetail, GoogleSetup } from '../../types/seo'
import { Spinner } from '../ui/Loading'
import Select from '../ui/Select'

// Client Overview › Connect Search Console + GA4 (phase 2a). The agency's service account reads both (read-only);
// its email is added once per client. Here: pick the properties, Save the ids.
// The numbers themselves (daily pull, tiles, charts) come in step 2b.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

export default function ConnectGoogle({ client: c, open, setOpen }: { client: ClientDetail; open: boolean; setOpen: (v: boolean) => void }) {
  const q = useGoogleSetup(c.siteId)
  const s = q.data
  const linked = !!(s?.link?.gscProperty || s?.link?.ga4Property)

  // Linked: nothing here (the Sources button shows the properties; its Change opens this panel).
  if (linked && !open) return null

  return (
    <section className={`${CARD} !rounded-[20px] !border-dashed !border-vv-lavender !gap-2.5 !p-8 phone:!p-5 items-start`} aria-labelledby="ov-google">
      <span className={`${PILL} ${linked ? 'bg-vv-green-100 text-vv-green-ink' : 'bg-vv-lavender-100 text-vv-purple-ink'}`}>Search Console + GA4 · {linked ? 'linked' : 'not connected'}</span>
      <h2 id="ov-google" className="m-0 font-display text-[26px] font-semibold leading-tight">
        {linked ? 'Google is linked. The numbers arrive with the daily pull.' : 'Connect Google to see searches, clicks and CTR here.'}
      </h2>
      {linked && s?.link && (
        <p className="m-0 text-[14px] text-vv-body">
          Search Console: <strong>{s.link.gscProperty ?? '—'}</strong> · GA4: <strong>{s.link.ga4Property ?? '—'}</strong>
          {s.link.queryWords.length ? ` · local query words: ${s.link.queryWords.join(', ')}` : ''}
        </p>
      )}
      {!linked && (
        <p className="m-0 max-w-[640px] text-[15px] leading-normal text-vv-body">
          Impressions, clicks, CTR, average position, top searches, top pages and organic sessions come from the free Google APIs, read-only, through the agency’s service account.
        </p>
      )}
      {!open ? (
        <span className="flex flex-wrap items-center gap-3">
          <button type="button" className={linked ? BTN_GHOST : BTN_LIME} onClick={() => setOpen(true)} disabled={q.isPending}>
            {q.isPending && <Spinner />}
            {linked ? 'Change' : 'Connect Search Console + GA4'}
          </button>
        </span>
      ) : s ? (
        <Panel client={c} setup={s} onClose={() => setOpen(false)} />
      ) : (
        <p className="m-0 text-[14px] font-semibold text-vv-red">{errText(q.error, 'Couldn’t load the Google setup.')}</p>
      )}
    </section>
  )
}

/**
 * Inline "Change the GA4 property" under the GA4 no-data warning: GA4 data that stops usually means the site moved
 * to a new property. Pick or type it, Save: the Search Console property and query words stay; then it pulls.
 */
export function Ga4PropertyFix({ siteId, onSaved }: { siteId: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <button type="button" className={`${BTN_GHOST} min-h-10 self-start px-4 text-[13px]`} onClick={() => setOpen(true)}>
        Change the GA4 property
      </button>
    )
  return <Ga4FixForm siteId={siteId} onSaved={onSaved} onClose={() => setOpen(false)} />
}

function Ga4FixForm({ siteId, onSaved, onClose }: { siteId: string; onSaved: () => void; onClose: () => void }) {
  const qc = useQueryClient()
  const q = useGoogleSetup(siteId)
  const s = q.data
  const current = s?.link?.ga4Property ?? ''
  const [ga4, setGa4] = useState('')
  const [copied, setCopied] = useState(false)
  const save = useMutation({
    mutationFn: () => saveGoogleLink(siteId, { gscProperty: s?.link?.gscProperty ?? '', ga4Property: ga4.trim(), queryWords: s?.link?.queryWords ?? [] }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['google', siteId] })
      onClose()
      onSaved()
    },
  })
  if (q.isPending) return <Spinner />
  if (!s) return <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(q.error, 'Couldn’t load the GA4 properties.')}</p>
  const others = s.ga4Properties.filter((p) => p.property !== current)
  const same = ga4.trim() === current || ga4.trim() === current.replace('properties/', '')
  return (
    <form
      className="flex flex-col gap-2.5 rounded-2xl bg-vv-lavender-50 p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ga4.trim() && !same) save.mutate()
      }}
    >
      <span className="text-[13px] text-vv-body">
        Now: <strong className="text-vv-ink">{current ? current.replace('properties/', '') : '—'}</strong>
      </span>
      <ol className="m-0 flex flex-col gap-2 pl-5 text-[13px] leading-relaxed text-vv-body">
        <li>
          Copy this account:
          {s.serviceEmail ? (
            <span className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded-md bg-vv-surface px-2 py-1 font-mono text-[12px] text-vv-purple-ink [overflow-wrap:anywhere]">{s.serviceEmail}</code>
              <button type="button" className={`${BTN_GHOST} min-h-8 px-3 text-[12px]`} onClick={() => void navigator.clipboard?.writeText(s.serviceEmail!).then(() => setCopied(true))}>
                {copied ? 'Copied' : 'Copy'}
              </button>
            </span>
          ) : (
            <span className="font-semibold text-vv-red"> the service account isn’t set up on the server (GOOGLE_SERVICE_ACCOUNT_JSON).</span>
          )}
        </li>
        <li>
          In the new property: <strong className="text-vv-ink">GA4 › Admin › Property access management › +</strong> › Add users. Paste the account, role <strong className="text-vv-ink">Viewer</strong>, untick “Notify”, Add.
        </li>
        <li>
          Find its number: <strong className="text-vv-ink">GA4 › Admin › Property details</strong> (top right, “Property ID”).
        </li>
        <li>
          Pick it below (
          <button type="button" className={`${BTN_LINK} text-[13px]`} onClick={() => void q.refetch()} disabled={q.isFetching}>
            {q.isFetching ? 'reloading…' : 'reload the list'}
          </button>
          {' '}after step 2) or type the number, then Save and pull.
        </li>
      </ol>
      <div className="flex flex-wrap items-start gap-2.5">
        {others.length > 0 && (
          <Select
            label="GA4 property"
            value={others.some((p) => p.property === ga4) ? ga4 : ''}
            onChange={setGa4}
            options={[{ value: '', label: 'Pick a property…' }, ...others.map((p) => ({ value: p.property, label: `${p.name} · ${p.property.replace('properties/', '')}${p.account ? ` (${p.account})` : ''}` }))]}
            className={FIELD}
            wrapClassName="min-w-0 flex-[1_1_240px]"
          />
        )}
        <input aria-label="GA4 property number" inputMode="numeric" className={`${FIELD} min-w-0 flex-[1_1_200px]`} value={ga4} placeholder="e.g. 123456789" onChange={(e) => setGa4(e.target.value)} />
      </div>
      {!others.length && <span className="text-[12px] text-vv-muted">No other properties visible yet: do step 2, then reload the list, or type the number.</span>}
      {same && ga4.trim() !== '' && (
        <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] text-vv-orange-ink">
          That’s the property saved now, and Google reads it fine: it just has no organic data after the date above. The site is probably sending to a different property. In WordPress › Site Kit › Settings › Analytics (or GA4 › Admin › Data streams on each property), find the property whose stream is this site, then use that number.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={BTN_LIME} disabled={save.isPending || !ga4.trim() || same}>
          {save.isPending && <Spinner />}
          Save and pull
        </button>
        <button type="button" className={`${BTN_LINK} text-[13px]`} onClick={onClose}>
          Cancel
        </button>
      </div>
      {save.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(save.error, 'Couldn’t save.')}</p>}
    </form>
  )
}

function Panel({ client: c, setup: s, onClose }: { client: ClientDetail; setup: GoogleSetup; onClose: () => void }) {
  const qc = useQueryClient()
  const [gsc, setGsc] = useState(s.link?.gscProperty ?? '')
  const [ga4, setGa4] = useState(s.link?.ga4Property ?? '')
  const [words, setWords] = useState((s.link?.queryWords ?? []).join(', '))
  const [copied, setCopied] = useState(false)
  const save = useMutation({
    mutationFn: () => saveGoogleLink(c.siteId, { gscProperty: gsc.trim(), ga4Property: ga4.trim(), queryWords: words.split(',').map((w) => w.trim()).filter(Boolean) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['google', c.siteId] })
      onClose()
    },
  })

  if (!s.serviceEmail)
    return (
      <div className="flex w-full flex-col gap-2 rounded-2xl bg-vv-red-100 p-4 text-[14px] text-vv-red">
        <strong>Google isn’t set up on the server yet.</strong>
        <span>Add the service account key as GOOGLE_SERVICE_ACCOUNT_JSON (in .env.local and Vercel, server only), then reload.</span>
        <button type="button" className={`${BTN_LINK} self-start text-[13px]`} onClick={onClose}>
          Close
        </button>
      </div>
    )

  return (
    <div className="flex w-full flex-col gap-4">
      {/* The steps fold away (closed by default): click "How to connect" to open them. */}
      <details className="rounded-2xl bg-vv-lavender-50 px-4 py-3 text-[14px] text-vv-body">
        <summary className="cursor-pointer select-none font-semibold text-vv-ink marker:text-vv-purple">How to connect (4 steps)</summary>
        <ul className="m-0 mt-2.5 flex flex-col gap-1.5 pl-5">
          <li>
            Copy the service account email:{' '}
            <button
              type="button"
              className="rounded-md border-0 bg-vv-lavender-100 px-1.5 py-0.5 font-mono text-[13px] text-vv-purple-ink"
              title="Copy"
              onClick={() => void navigator.clipboard?.writeText(s.serviceEmail!).then(() => setCopied(true))}
            >
              {s.serviceEmail}
            </button>
            {copied && <span className="ml-1.5 text-[12px] text-vv-green-ink">copied</span>}
          </li>
          <li>
            Add it in <strong>Search Console › Settings › Users and permissions</strong> (Restricted is enough).
          </li>
          <li>
            Add it in <strong>GA4 › Admin › Property access management</strong> (Viewer).
          </li>
          <li>Pick the two properties below (or type them), then Save.</li>
        </ul>
      </details>
      {!s.tableReady && <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] font-semibold text-vv-orange-ink">Migration 0016 hasn’t been run yet: Save needs it.</p>}
      {s.listErrors.map((e) => (
        <p key={e} className="m-0 text-[13px] text-vv-orange-ink">
          {e}
        </p>
      ))}
      <div className="grid grid-cols-2 gap-3 phone:grid-cols-1">
        <label className={LABEL}>
          Search Console property
          <input className={FIELD} list="gsc-sites" value={gsc} placeholder="sc-domain:example.com" onChange={(e) => setGsc(e.target.value)} />
          <datalist id="gsc-sites">
            {s.gscSites.map((x) => (
              <option key={x.property} value={x.property}>
                {x.permission}
              </option>
            ))}
          </datalist>
          <span className="text-[12px] font-normal text-vv-muted">{s.gscSites.length ? `${s.gscSites.length} the service account can see` : 'None visible yet: add the email first, or type it'}</span>
        </label>
        <label className={LABEL}>
          GA4 property
          <Select
            label="GA4 property"
            value={s.ga4Properties.some((p) => p.property === ga4) ? ga4 : ''}
            onChange={setGa4}
            options={[
              { value: '', label: s.ga4Properties.length ? 'Pick a property…' : 'None visible yet' },
              ...s.ga4Properties.map((p) => ({ value: p.property, label: `${p.name} · ${p.property.replace('properties/', '')}${p.account ? ` (${p.account})` : ''}` })),
            ]}
            className={FIELD}
            wrapClassName="w-full"
          />
          <input className={`${FIELD} mt-1`} value={ga4} placeholder="or type the property number, e.g. 123456789" onChange={(e) => setGa4(e.target.value)} />
        </label>
      </div>
      <label className={LABEL}>
        Local query words (optional)
        <input className={FIELD} value={words} placeholder="the city + main service words, comma-separated" onChange={(e) => setWords(e.target.value)} />
        <span className="text-[12px] font-normal text-vv-muted">City + service words for the “local searches” view (comma-separated).</span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BTN_LIME} disabled={save.isPending || !s.tableReady} onClick={() => save.mutate()}>
          {save.isPending && <Spinner />}
          Save
        </button>
        <button type="button" className={`${BTN_LINK} text-[13px]`} onClick={onClose}>
          Cancel
        </button>
      </div>
      {save.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(save.error, 'Couldn’t save.')}</p>}
    </div>
  )
}

