import { useState } from 'react'
import { useSaveAccount } from '../../hooks/useClients'
import { ApiError } from '../../lib/api'
import { ACCOUNTS, ACCOUNT_STATUS_LABEL, accountOpenUrl } from '../../lib/clientSetup'
import { BTN_LINK, CARD, CARD_TITLE, FIELD } from '../../lib/ui'
import type { AccountStatus, ClientAccount, ClientDetail } from '../../types/seo'
import { Spinner } from '../ui/Loading'
import Select from '../ui/Select'
import { LinkEditor, OpenButton } from './AccountParts'

// Client › Settings › Accounts (moved off the Overview, Angel Dec 4): the tools the agency needs access to, links and
// status only. Set by hand: Ready / Pending / N/A, the client's own link, a next step.

/** The 6 core accounts (count toward "pending" + the guide tick), then "More accounts", both always shown. Each row opens the tool. */
export default function AccountsCard({ client: c }: { client: ClientDetail }) {
  const rows = (core: boolean) =>
    ACCOUNTS.filter((d) => d.core === core).flatMap((def) => {
      const a = c.accounts.find((x) => x.kind === def.kind)
      return a ? [<AccountRow key={def.kind} siteId={c.siteId} siteUrl={c.siteUrl} account={a} label={def.label} />] : []
    })
  const core = c.accounts.filter((a) => ACCOUNTS.find((d) => d.kind === a.kind)?.core)
  const ready = core.filter((a) => a.status === 'ready').length
  const counted = core.filter((a) => a.status !== 'n_a').length
  const more = rows(false)
  return (
    <section className={CARD} aria-labelledby="ov-accounts">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ov-accounts" className={CARD_TITLE}>
          Accounts
        </h2>
        <span className={`text-sm font-semibold ${ready === counted ? 'text-vv-green-ink' : 'text-vv-orange-ink'}`}>
          {ready} of {counted} ready
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">{rows(true)}</ul>
      {more.length > 0 && (
        <div className="flex flex-col border-0 border-t border-solid border-vv-line pt-3">
          <h3 className="m-0 text-[14px] font-bold text-vv-ink">More accounts ({more.length})</h3>
          <p className="m-0 pb-1 text-[12px] text-vv-muted">Optional. They don’t count toward “accounts pending”.</p>
          <ul className="m-0 flex list-none flex-col p-0">{more}</ul>
        </div>
      )}
      <p className="m-0 text-[13px] text-vv-muted">Links and status only. Never usernames or passwords.</p>
    </section>
  )
}

const STATUS_STYLE: Record<AccountStatus, string> = {
  ready: 'border-vv-green-100 bg-vv-green-100 text-vv-green-ink',
  pending: 'border-vv-st-waiting bg-vv-st-waiting text-vv-st-waiting-ink',
  n_a: 'border-vv-st-todo bg-vv-st-todo text-vv-st-todo-ink',
}

const STATUS_OPTIONS = (Object.keys(ACCOUNT_STATUS_LABEL) as AccountStatus[]).map((s) => ({ value: s, label: ACCOUNT_STATUS_LABEL[s] }))

/** Name + Open (client link, else the tool's main page) + status pill, a client-link field, and a "next step" line for anything not ready. */
function AccountRow({ siteId, siteUrl, account, label }: { siteId: string; siteUrl: string; account: ClientAccount; label: string }) {
  const save = useSaveAccount(siteId)
  const [next, setNext] = useState(account.nextAction ?? '')
  const [open, setOpen] = useState(false)
  const send = (status: AccountStatus, nextAction: string, link?: string) => save.mutate({ kind: account.kind, status, nextAction, note: account.note ?? '', ...(link !== undefined ? { link } : {}) })
  const showNext = account.status !== 'ready' && (open || !!next)
  const saveError = save.error instanceof ApiError && save.error.detail ? save.error.detail : ''

  return (
    <li className="flex flex-col gap-1.5 border-0 border-t border-solid border-vv-line py-2 first:border-t-0">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug">{label}</span>
        <span className="flex flex-none items-center gap-2">
          <OpenButton url={accountOpenUrl(account.kind, account.link, siteUrl)} label={label} />
          <span className="w-4 text-vv-muted" aria-live="polite">
            {save.isPending ? <Spinner /> : save.isError ? <span title="Couldn’t save" className="font-bold text-vv-red">!</span> : null}
          </span>
          {/* House-style dropdown (not the browser's grey list); same width on every row so the pills line up. */}
          <Select<AccountStatus>
            label={`${label} status`}
            value={account.status}
            onChange={(s) => s !== account.status && send(s, next)}
            options={STATUS_OPTIONS}
            wrapClassName="w-[118px]"
            className={`min-h-9 rounded-full border border-solid px-3.5 font-body text-[13px] font-bold ${STATUS_STYLE[account.status]}`}
          />
        </span>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-4">
        <LinkEditor value={account.link ?? ''} label={label} busy={save.isPending} onSave={(link) => send(account.status, next, link)} />
        {account.status !== 'ready' && !showNext && (
          <button type="button" onClick={() => setOpen(true)} aria-label={`Add a next step for ${label}`} className={`${BTN_LINK} min-h-6 flex-none text-[12px]`}>
            + Next step
          </button>
        )}
      </div>
      {showNext ? (
        <input
          aria-label={`${label} next step`}
          autoFocus={open && !next}
          className={`${FIELD} min-h-9 py-1.5 text-[13px]`}
          value={next}
          placeholder="Next step…"
          onChange={(e) => setNext(e.target.value)}
          onBlur={() => {
            if (next !== (account.nextAction ?? '')) send(account.status, next)
            if (!next) setOpen(false)
          }}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      ) : null}
      {saveError && <span className="text-[12px] font-semibold text-vv-red">{saveError}</span>}
    </li>
  )
}

