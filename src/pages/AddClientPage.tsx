import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { NoAddressNote, SiteIdNote } from '../components/client/ClientFormParts'
import { useSiteCheck } from '../lib/clientForm'
import HeaderTools from '../components/layout/HeaderTools'
import { Spinner } from '../components/ui/Loading'
import { useAddClient } from '../hooks/useClients'
import { ApiError } from '../lib/api'
import { clientPath } from '../lib/clientSetup'
import { BTN_GHOST, BTN_LIME, CARD, CARD_TITLE, FIELD, LABEL } from '../lib/ui'

// Add client (/clients/new): only what's needed to make the client (Angel, Dec 4): business name + website home URL
// (its site id is the client's address), city + state optional. Template, services, areas and accounts are filled in
// on Client setup and Settings › Accounts; it lands on the client's Overview (Angel, Dec 4). Was the 4-step wizard of docs/design/NewClient.png.
// There is NO address field on purpose.
export default function AddClientPage() {
  const navigate = useNavigate()
  const add = useAddClient()
  const [f, setF] = useState({ name: '', siteUrl: '', city: '', state: '' })
  const [error, setError] = useState('')
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }))
  const site = useSiteCheck(f.siteUrl)

  const problem = (): string => {
    if (!f.name.trim()) return 'Add the business name.'
    if (!f.siteUrl.trim()) return 'Add the website home URL.'
    if (site.busy || (!site.check && !site.error)) return 'Hold on, the site id is still being worked out.'
    if (site.error) return site.error
    if (site.check?.takenBy) return `${site.check.takenBy} already uses this site.`
    return ''
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (add.isPending) return
    const p = problem()
    if (p) return setError(p)
    setError('')
    try {
      const res = await add.mutateAsync(f)
      navigate(clientPath(res.siteId))
    } catch (err) {
      setError(err instanceof ApiError && err.detail ? err.detail : 'Couldn’t save. Check your connection and try again.')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <span className="text-[15px] text-vv-muted">
        <Link to="/clients" className="text-vv-muted no-underline hover:text-vv-purple-deep">
          Clients
        </Link>{' '}
        <span aria-hidden="true">›</span> <strong className="text-vv-ink">Add client</strong>
      </span>
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 flex-col gap-2.5">
          <h1 className="m-0 font-display text-[50px] font-semibold leading-none tracking-[-0.02em] phone:text-[36px] phone-sm:text-[32px]">
            New client, <em className="font-medium text-vv-purple">head start.</em>
          </h1>
          <p className="m-0 text-[17px] text-vv-body">Name and website. Then it opens the client’s Overview: services and areas go in Client setup, accounts in Settings.</p>
        </div>
        <HeaderTools />
      </header>

      <section className={`${CARD} max-w-[880px]`} aria-labelledby="add-h">
        <h2 id="add-h" className={CARD_TITLE}>
          The site
        </h2>
        <label className={LABEL}>
          Business name
          <input className={FIELD} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="New client" autoFocus required />
        </label>
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>
            Website home URL
            <input
              className={FIELD}
              value={f.siteUrl}
              onChange={(e) => set('siteUrl', e.target.value)}
              placeholder="https://example.com/"
              inputMode="url"
              autoComplete="off"
              required
            />
          </label>
          <SiteIdNote site={site} />
        </div>
        <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4 phone:grid-cols-1">
          <label className={LABEL}>
            <span>
              Main city <span className="font-normal text-vv-muted">(optional)</span>
            </span>
            <input className={FIELD} value={f.city} onChange={(e) => set('city', e.target.value)} placeholder="City" />
          </label>
          <label className={LABEL}>
            <span>
              State <span className="font-normal text-vv-muted">(optional)</span>
            </span>
            <input className={FIELD} value={f.state} onChange={(e) => set('state', e.target.value)} placeholder="ST" />
          </label>
        </div>
        <NoAddressNote />
      </section>

      {error && (
        <p role="alert" className="m-0 max-w-[880px] rounded-2xl bg-vv-red-100 px-4 py-3 text-[15px] font-semibold text-vv-red">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Link to="/clients" className={BTN_GHOST}>
          Cancel
        </Link>
        <button type="submit" className={BTN_LIME} disabled={add.isPending}>
          {add.isPending ? (
            <>
              <Spinner /> Adding…
            </>
          ) : (
            'Add client ›'
          )}
        </button>
      </div>
    </form>
  )
}
