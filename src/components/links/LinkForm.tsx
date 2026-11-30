import { useState } from 'react'
import { useLinksWrite } from '../../hooks/useLinks'
import { ApiError } from '../../lib/api'
import { BTN_GHOST, BTN_LIME, BTN_LINK, FIELD, LABEL } from '../../lib/ui'
import ConfirmDialog from '../ui/ConfirmDialog'
import { Spinner } from '../ui/Loading'
import Modal from '../ui/Modal'

// Phase 4c · one popup form for every row on the Links screen (citation, opportunity, premier link, sponsorship,
// search, authority check, settings). Fields are listed by the caller; the server does the checks.

type Value = string | boolean | string[]
export type LinkField =
  | { key: string; label: string; type: 'text' | 'number' | 'date'; required?: boolean; max?: number; hint?: string; half?: boolean }
  | { key: string; label: string; type: 'select'; options: [string, string][]; half?: boolean }
  | { key: string; label: string; type: 'check'; hint?: string }
  | { key: string; label: string; type: 'multi'; options: [string, string][] }

export type LinkFormSpec = { title: string; intro?: string; op: string; fields: LinkField[]; values: Record<string, unknown>; extra?: Record<string, unknown>; prepare?: (v: Record<string, unknown>) => Record<string, unknown>; removeKind?: string; removeName?: string }

// eslint-disable-next-line react-refresh/only-export-components
export const linksErr = (e: unknown, fallback = 'Couldn’t save.') => (e instanceof ApiError && e.detail ? e.detail : fallback)

const start = (f: LinkField, v: unknown): Value => (f.type === 'check' ? v === true : f.type === 'multi' ? (Array.isArray(v) ? (v as string[]) : []) : v === null || v === undefined ? '' : String(v))

export default function LinkForm({ siteId, spec, onClose }: { siteId: string; spec: LinkFormSpec; onClose: () => void }) {
  const save = useLinksWrite(siteId)
  const del = useLinksWrite(siteId)
  const [asking, setAsking] = useState(false)
  const [v, setV] = useState<Record<string, Value>>(() => Object.fromEntries(spec.fields.map((f) => [f.key, start(f, spec.values[f.key])])))
  const set = (k: string, x: Value) => setV({ ...v, [k]: x })
  const busy = save.isPending || del.isPending
  const id = spec.values.id as string | undefined
  return (
    <Modal open wide title={spec.title} onClose={() => !busy && onClose()}>
      <form
        className="flex max-h-[72vh] flex-col gap-3 overflow-y-auto px-0.5 outline-none"
        onSubmit={(e) => {
          e.preventDefault()
          const out = Object.fromEntries(spec.fields.map((f) => [f.key, typeof v[f.key] === 'string' && v[f.key] === '' ? null : v[f.key]]))
          save.mutate({ ...spec.extra, ...(spec.prepare ? spec.prepare(out) : out), ...(id ? { id } : {}), op: spec.op }, { onSuccess: onClose })
        }}
      >
        {spec.intro && <p className="m-0 text-[13px] text-vv-body">{spec.intro}</p>}
        <div className="grid grid-cols-2 gap-3 phone-sm:grid-cols-1">
          {spec.fields.map((f) => {
            if (f.type === 'check')
              return (
                <label key={f.key} className="col-span-full flex items-start gap-2.5 text-[14px] text-vv-ink">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#7C5CE6]" checked={v[f.key] === true} onChange={(e) => set(f.key, e.target.checked)} />
                  <span>
                    {f.label}
                    {f.hint && <span className="block text-[12px] text-vv-body">{f.hint}</span>}
                  </span>
                </label>
              )
            if (f.type === 'multi')
              return (
                <fieldset key={f.key} className="col-span-full m-0 flex flex-wrap gap-x-4 gap-y-1.5 border-0 p-0 text-[14px] text-vv-ink">
                  <legend className="mb-1 p-0 text-[13px] font-semibold text-vv-body">{f.label}</legend>
                  {f.options.map(([k, label]) => {
                    const list = v[f.key] as string[]
                    return (
                      <label key={k} className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 accent-[#7C5CE6]" checked={list.includes(k)} onChange={(e) => set(f.key, e.target.checked ? [...list, k] : list.filter((x) => x !== k))} />
                        {label}
                      </label>
                    )
                  })}
                </fieldset>
              )
            return (
              <label key={f.key} className={`${LABEL} ${f.half ? '' : 'col-span-full'}`}>
                {f.label}
                {f.type === 'select' ? (
                  <select className={FIELD} value={v[f.key] as string} onChange={(e) => set(f.key, e.target.value)}>
                    {f.options.map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input className={FIELD} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' ? 'numeric' : undefined} required={f.required} maxLength={f.max} placeholder={f.hint} value={v[f.key] as string} onChange={(e) => set(f.key, e.target.value)} />
                )}
              </label>
            )
          })}
        </div>
        {(save.error || del.error) && <p role="alert" className="m-0 text-[13px] font-semibold text-vv-red">{linksErr(save.error ?? del.error)}</p>}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 bg-vv-surface pt-2">
          {id && spec.removeKind && (
            <button type="button" className={`${BTN_GHOST} mr-auto !min-h-10 !px-4 text-vv-red`} disabled={busy} onClick={() => setAsking(true)}>
              Remove
            </button>
          )}
          <button type="button" className={`${BTN_LINK} px-3`} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={BTN_LIME} disabled={busy}>
            {save.isPending && <Spinner />}
            Save
          </button>
        </div>
      </form>
      <ConfirmDialog open={asking} title={`Remove ${spec.removeName ?? 'this row'}?`} confirmLabel="Remove" busy={del.isPending} onCancel={() => setAsking(false)} onConfirm={() => del.mutate({ op: 'remove', kind: spec.removeKind, id }, { onSuccess: onClose, onError: () => setAsking(false) })} />
    </Modal>
  )
}
