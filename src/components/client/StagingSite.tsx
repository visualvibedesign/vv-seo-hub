import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ApiError, checkRemoveStaging, removeStaging, setStaging } from '../../lib/api'
import { useSiteCheck } from '../../lib/clientForm'
import { BTN_GHOST, BTN_LINK, CARD, CARD_TITLE, FIELD, LABEL, siteLabel } from '../../lib/ui'
import type { ClientDetail } from '../../types/seo'
import { Bone, Spinner } from '../ui/Loading'
import Modal from '../ui/Modal'
import { StagingPill } from './SiteSwitch'

// Client setup › Staging site (optional). Its own address, key and check-ins; saved on its own (not with the form).
// Removing asks each time: keep what it sent, hidden (the default), or clear it.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

/** The client, and everything that shows its staging site. */
function useRefresh(siteId: string) {
  const qc = useQueryClient()
  return async () => {
    qc.removeQueries({ queryKey: ['connection', siteId, 'staging'] })
    qc.removeQueries({ queryKey: ['site-data', siteId, 'staging'] })
    await qc.invalidateQueries({ queryKey: ['client', siteId] })
  }
}

export default function StagingSite({ client: c }: { client: ClientDetail }) {
  const [removing, setRemoving] = useState(false)
  // Folded by default (Angel, Dec 4): the header still says whether there's a staging site.
  const [open, setOpen] = useState(false)
  return (
    <section className={CARD} aria-labelledby="f-staging">
      {/* The whole header row folds / unfolds (mouse); the arrow is the real button (keyboard, screen readers). */}
      <div className="-m-2 flex cursor-pointer items-start justify-between gap-3 rounded-2xl p-2 hover:bg-vv-lavender-50" onClick={() => setOpen((o) => !o)}>
        <span className="flex min-w-0 flex-col gap-1">
          <h2 id="f-staging" className={CARD_TITLE}>
            Staging site <span className="font-body text-[14px] font-normal text-vv-muted">optional</span>
          </h2>
          {c.staging ? (
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <StagingPill />
              <span className="font-semibold text-vv-body [overflow-wrap:anywhere]">{siteLabel(c.staging.siteUrl)}</span>
            </span>
          ) : (
            <span className="text-sm text-vv-muted">None added</span>
          )}
        </span>
        <button
          type="button"
          aria-label={open ? 'Fold the staging site' : 'Open the staging site'}
          aria-expanded={open}
          aria-controls="f-staging-body"
          className={`mt-1 inline-flex h-9 w-9 flex-none items-center justify-center rounded-full border-0 bg-transparent text-vv-purple-deep transition-transform ${open ? 'rotate-180' : ''}`}
          onClick={(e) => {
            e.stopPropagation()
            setOpen((o) => !o)
          }}
        >
          <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      </div>
      {open && (
        <div id="f-staging-body" className="flex flex-col gap-4">
          <p className="m-0 text-sm text-vv-muted">Where the new site is built. It gets its own key and check-ins, and never counts in scores, reports or Needs you. Google numbers are always the live site’s.</p>
          {c.staging ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-vv-lavender-50 p-3.5">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="flex flex-wrap items-center gap-2">
              <StagingPill />
              <a href={c.staging.siteUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-vv-purple-deep [overflow-wrap:anywhere]">
                {siteLabel(c.staging.siteUrl)} ↗
              </a>
            </span>
            <span className="text-[13px] text-vv-body">
              Site id <code className="break-all font-mono text-[12px] text-vv-purple-ink">{c.staging.siteId}</code>
            </span>
          </div>
          <span className="flex flex-wrap gap-2">
            <Link to={`/clients/${c.siteId}/site?on=staging`} className={`${BTN_GHOST} min-h-11 px-4 text-[13px]`}>
              Its connection
            </Link>
            <button type="button" className="inline-flex min-h-11 items-center rounded-full border border-solid border-vv-error-line bg-vv-surface px-4 text-[13px] font-semibold text-vv-red" onClick={() => setRemoving(true)}>
              Remove
            </button>
          </span>
        </div>
      ) : (
        <AddStaging client={c} />
          )}
        </div>
      )}
      {removing && c.staging && <RemoveStaging client={c} address={c.staging.siteId} onClose={() => setRemoving(false)} />}
    </section>
  )
}

function AddStaging({ client: c }: { client: ClientDetail }) {
  const [url, setUrl] = useState('')
  const site = useSiteCheck(url)
  const refresh = useRefresh(c.siteId)
  const add = useMutation({ mutationFn: () => setStaging(c.siteId, url.trim()), onSuccess: refresh })
  const same = site.check?.siteId === c.siteId
  const blocked = !url.trim() || site.busy || !site.check || same || !!site.check.takenBy || add.isPending
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className={`${LABEL} flex-[1_1_280px]`}>
          Staging home URL
          <input
            className={FIELD}
            value={url}
            inputMode="url"
            autoComplete="off"
            placeholder="https://staging.example.com"
            onChange={(e) => {
              setUrl(e.target.value)
              add.reset()
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault() // not the whole form
              if (!blocked) add.mutate()
            }}
          />
        </label>
        <button type="button" className={BTN_GHOST} disabled={blocked} onClick={() => add.mutate()}>
          {add.isPending && <Spinner />}
          Add staging site
        </button>
      </div>
      <div className="min-h-[18px] text-[13px]" aria-live="polite">
        {site.busy ? (
          <span className="text-vv-muted">Checking the address…</span>
        ) : same ? (
          <span role="alert" className="font-semibold text-vv-red">That’s the live site’s address. The staging site needs its own.</span>
        ) : site.check?.takenBy ? (
          <span role="alert" className="font-semibold text-vv-red">{site.check.takenBy} already uses this address.</span>
        ) : site.error ? (
          <span className="font-semibold text-vv-red">{site.error}</span>
        ) : site.check ? (
          <span className="text-vv-body">
            Site id <code className="break-all font-mono text-[12px] text-vv-purple-ink">{site.check.siteId}</code>. It’s added right away, without Save changes.
          </span>
        ) : null}
        {add.error && (
          <span role="alert" className="block font-semibold text-vv-red">
            {errText(add.error, 'Couldn’t add it. Try again.')}
          </span>
        )}
      </div>
    </div>
  )
}

function RemoveStaging({ client: c, address, onClose }: { client: ClientDetail; address: string; onClose: () => void }) {
  const [clear, setClear] = useState(false)
  const refresh = useRefresh(c.siteId)
  const check = useQuery({ queryKey: ['staging-check', c.siteId], queryFn: () => checkRemoveStaging(c.siteId), gcTime: 0 })
  const remove = useMutation({
    mutationFn: () => removeStaging(c.siteId, address, clear),
    onSuccess: async () => {
      onClose()
      await refresh()
    },
  })
  const n = check.data
  const what = n ? `${n.pages} page${n.pages === 1 ? '' : 's'} and ${n.checkins} check-in${n.checkins === 1 ? '' : 's'}` : ''
  const choice = (v: boolean, title: string, text: string) => (
    <label className={`flex cursor-pointer items-start gap-3 rounded-[14px] border border-solid p-3.5 ${clear === v ? 'border-vv-purple bg-vv-lavender-50' : 'border-vv-line'}`}>
      <input type="radio" name="staging-remove" className="mt-1 h-4 w-4 flex-none accent-vv-purple" checked={clear === v} onChange={() => setClear(v)} />
      <span className="flex flex-col">
        <span className="text-[15px] font-semibold text-vv-ink">{title}</span>
        <span className="text-[13px] text-vv-body">{text}</span>
      </span>
    </label>
  )
  return (
    <Modal open title="Remove the staging site?" onClose={() => !remove.isPending && onClose()}>
      <p className="m-0 text-[14px] text-vv-body [overflow-wrap:anywhere]">
        {c.staging && siteLabel(c.staging.siteUrl)}: its key stops working right away. The client and its live site aren’t touched.
      </p>
      {check.isPending ? (
        <Bone className="h-28 w-full rounded-xl" />
      ) : check.isError ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-vv-red">
          {errText(check.error, 'Couldn’t check what it sent. Try again.')}
        </p>
      ) : (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="What it sent">
          {choice(false, 'Keep what it sent (hidden)', `Its ${what} stay saved. Adding the same address again brings them back.`)}
          {choice(true, 'Clear what it sent', `Its ${what} are deleted. This can’t be undone.`)}
        </div>
      )}
      {remove.error && (
        <p role="alert" className="m-0 text-[13px] font-semibold text-vv-red">
          {errText(remove.error, 'Couldn’t remove it. Try again.')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={`${BTN_LINK} px-3`} disabled={remove.isPending} onClick={onClose}>
          Cancel
        </button>
        <button type="button" disabled={!n || remove.isPending} onClick={() => remove.mutate()} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-0 bg-vv-red px-5 text-sm font-bold text-white disabled:opacity-60">
          {remove.isPending && <Spinner />}
          {clear ? 'Remove and clear' : 'Remove, keep hidden'}
        </button>
      </div>
    </Modal>
  )
}
