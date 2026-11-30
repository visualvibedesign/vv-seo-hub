import { useState } from 'react'
import { useLinksPaste } from '../../hooks/useLinks'
import { BTN_GHOST, BTN_LIME, BTN_LINK, FIELD } from '../../lib/ui'
import { Spinner } from '../ui/Loading'
import Modal from '../ui/Modal'
import { linksErr } from './LinkForm'

// Phase 4c · paste (or pick a .csv of) the BrightLocal list / Semrush Backlink Gap. Preview first: nothing is saved
// until "Add". Changing the text drops the preview, so what's added is always what was previewed.

type Row = { rowNo?: number; wave?: number; name?: string; domain: string | null; domainAuthority?: number | null; verification?: string | null; authorityScore?: number | null; matches?: number | null; matchesOf?: number | null; competitors?: string[] }
const dash = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v))

export default function PasteDialog({ siteId, kind, onClose }: { siteId: string; kind: 'citations' | 'gap'; onClose: () => void }) {
  const paste = useLinksPaste<Row>(siteId, kind === 'citations' ? 'citations-paste' : 'gap-paste')
  const [text, setText] = useState('')
  const [fileError, setFileError] = useState<string | null>(null)
  const plan = paste.data && !paste.data.state ? paste.data : null
  const change = (t: string) => {
    setText(t)
    setFileError(null)
    paste.reset()
  }
  const pick = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 1_500_000) return setFileError('That file is over 1.5 MB.')
    try {
      change(await f.text())
    } catch {
      setFileError('That file couldn’t be read.')
    }
  }
  const cit = kind === 'citations'
  return (
    <Modal open wide="xl" title={cit ? 'Import the BrightLocal list' : 'Import Backlink Gap rows'} onClose={() => !paste.isPending && onClose()}>
      <p className="m-0 text-[13px] text-vv-body">
        {cit
          ? 'One directory per line, in list order: name, domain, Domain Authority, verification. Rows are numbered after the last one; wave 1 = 1, 4, 7… · wave 2 = 2, 5, 8… · wave 3 = 3, 6, 9…'
          : 'Paste with the header line (Domain, Authority Score, Matches…). Set all domains to root domain in Semrush. Numbers stay as exported; a domain already here is updated.'}
      </p>
      <label className={`${BTN_GHOST} !min-h-10 w-fit cursor-pointer !px-4 !text-[13px]`}>
        Pick a .csv file
        <input type="file" accept=".csv,.tsv,.txt,text/csv" className="sr-only" disabled={paste.isPending} onChange={(e) => void pick(e.target.files?.[0])} />
      </label>
      <textarea className={`${FIELD} min-h-[130px] !text-[13px]`} aria-label="Pasted rows" placeholder="…or paste the rows here" value={text} disabled={paste.isPending} onChange={(e) => change(e.target.value)} />
      {plan && (
        <div className="flex max-h-[34vh] flex-col gap-2 overflow-auto rounded-2xl bg-vv-lavender-50 p-3 text-[13px] text-vv-ink">
          <strong>
            {plan.rows.length} row{plan.rows.length === 1 ? '' : 's'} to add or update · {plan.skipped.length} skipped
          </strong>
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="text-vv-body">{(cit ? ['#', 'Wave', 'Directory', 'Domain', 'DA', 'Verification'] : ['Domain', 'AS', 'Semrush matches', 'Competitors']).map((h) => <th key={h} className="py-1 pr-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {plan.rows.slice(0, 100).map((r, i) => (
                <tr key={i} className="border-0 border-t border-solid border-vv-line">
                  {(cit ? [r.rowNo, r.wave, r.name, r.domain, r.domainAuthority, r.verification] : [r.domain, r.authorityScore, r.matches, r.matchesOf ? `${r.competitors?.length ?? 0} of ${r.matchesOf}${r.competitors?.length ? ` (${r.competitors.join(', ')})` : ''}` : null]).map((x, j) => (
                    <td key={j} className="py-1 pr-3">
                      {dash(x)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {plan.rows.length > 100 && <span className="text-vv-body">…and {plan.rows.length - 100} more</span>}
          {plan.skipped.map((x, i) => (
            <span key={i} className="text-vv-body">
              Skipped ({x.why}): {x.why.includes('address') ? 'line hidden' : x.line.slice(0, 90)}
            </span>
          ))}
        </div>
      )}
      {(fileError || paste.error) && <p role="alert" className="m-0 text-[13px] font-semibold text-vv-red">{fileError ?? linksErr(paste.error, 'Couldn’t read the rows.')}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={`${BTN_LINK} px-3`} disabled={paste.isPending} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={BTN_LIME} disabled={paste.isPending || !text.trim() || (!!plan && !plan.rows.length)} onClick={() => paste.mutate({ text, apply: !!plan }, { onSuccess: (r) => r.state && onClose() })}>
          {paste.isPending && <Spinner />}
          {plan ? `Add ${plan.rows.length} row${plan.rows.length === 1 ? '' : 's'}` : 'Preview'}
        </button>
      </div>
    </Modal>
  )
}
