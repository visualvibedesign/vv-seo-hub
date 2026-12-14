import { useState } from 'react'
import { useNotes, useSaveLink } from '../../hooks/useNotes'
import { ApiError } from '../../lib/api'
import { BTN_GHOST, BTN_LIME, FIELD } from '../../lib/ui'
import Modal from '../ui/Modal'

// Site plan header: the client's Figma design, if there is one (Angel, Dec 15: "in case I have something in the Figma
// design"). Stored as one of the client's links (Notes & links), so it shows there too: no new table. The first
// figma.com link the client has is the one shown; "Change" edits that link.

const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : fallback)

/** https://figma.com/… or https://www.figma.com/… only. */
function isFigma(url: string): boolean {
  try {
    const u = new URL(url.trim())
    return u.protocol === 'https:' && (u.hostname === 'figma.com' || u.hostname.endsWith('.figma.com'))
  } catch {
    return false
  }
}

export default function FigmaLink({ siteId }: { siteId: string }) {
  const q = useNotes(siteId)
  const save = useSaveLink(siteId)
  const link = q.data?.links.find((l) => isFigma(l.url)) ?? null
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const ok = isFigma(url)

  const start = () => {
    setUrl(link?.url ?? '')
    save.reset()
    setOpen(true)
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ok) return
    save.mutate({ id: link?.id, label: link?.label ?? 'Figma design', url: url.trim(), note: link?.note ?? 'Site plan / page designs' }, { onSuccess: () => setOpen(false) })
  }

  if (q.isPending) return null
  return (
    <>
      {link ? (
        <span className="flex items-center gap-1">
          <a href={link.url} target="_blank" rel="noopener noreferrer" className={`${BTN_GHOST} no-underline`}>
            Figma design ↗
          </a>
          <button type="button" onClick={start} className="cursor-pointer border-0 bg-transparent px-1.5 font-body text-[12px] font-semibold text-vv-purple-deep hover:underline">
            Change
          </button>
        </span>
      ) : (
        <button type="button" onClick={start} className={BTN_GHOST}>
          + Figma link
        </button>
      )}
      <Modal open={open} title={link ? 'Change the Figma link' : 'Add the Figma link'} onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
            Figma file or frame link
            <input type="url" autoFocus required className={FIELD} placeholder="https://www.figma.com/design/…" value={url} onChange={(e) => setUrl(e.target.value)} />
          </label>
          {url.trim() && !ok && <p className="m-0 text-[13px] text-vv-red">That isn’t a figma.com link.</p>}
          <p className="m-0 text-[13px] text-vv-body">It’s saved with the client’s links, so it shows on Notes &amp; links too.</p>
          {save.error && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(save.error, 'Couldn’t save the link.')}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className={BTN_GHOST} onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" className={BTN_LIME} disabled={!ok || save.isPending}>
              {save.isPending ? 'Saving…' : 'Save link'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}
