import { useEffect, useEffectEvent, useState, type DragEvent } from 'react'
import { useGbpShotEstimate, useReadGbpShot } from '../../hooks/useLocal'
import { formatUsd } from '../../lib/aiModels'
import { ApiError } from '../../lib/api'
import { ImageError, shrinkImage, type ShrunkImage } from '../../lib/imageShrink'
import { BTN_GHOST, BTN_LIME, BTN_LINK } from '../../lib/ui'
import type { GbpScreenshotRead } from '../../types/seo'
import { Spinner } from '../ui/Loading'
import Modal from '../ui/Modal'

// 2g · GBP card › "Read a screenshot": paste (Ctrl+V), drop or pick up to 4 screenshots of one GBP › Performance page
// (top, bottom…). The browser shrinks each, the cost shows, then Claude reads them together once. The result is saved
// as one "Ready to review" (nothing counts yet); the images stay in this browser only (for the review) and are never stored.

const MAX = 4 // same limit as the server
const errText = (e: unknown, fallback: string) => (e instanceof ApiError && e.detail ? e.detail : e instanceof ImageError ? e.message : fallback)
const isImage = (f: File) => /^image\/(png|jpeg|webp)$/.test(f.type)

export default function GbpShotDialog({ siteId, open, onClose, onRead }: { siteId: string; open: boolean; onClose: () => void; onRead: (read: GbpScreenshotRead, previewUrls: string[]) => void }) {
  const [imgs, setImgs] = useState<ShrunkImage[]>([])
  const [prepError, setPrepError] = useState<unknown>(null)
  const [preparing, setPreparing] = useState(0)
  const [dragging, setDragging] = useState(false)
  const estimate = useGbpShotEstimate(siteId)
  const read = useReadGbpShot(siteId)
  const busy = preparing > 0 || read.isPending
  const { mutate: estimateFor, reset: resetEstimate } = estimate

  // The cost is for the whole set: worked out again whenever a screenshot is added or removed.
  useEffect(() => {
    if (imgs.length) estimateFor(imgs.map((i) => ({ mediaType: i.mediaType, data: i.data })))
    else resetEstimate()
  }, [imgs, estimateFor, resetEstimate])

  const add = async (files: File[]) => {
    if (read.isPending) return
    setPrepError(null)
    read.reset()
    const room = MAX - imgs.length - preparing
    const images = files.filter(isImage)
    if (!images.length) return setPrepError(new ImageError('Paste or pick a PNG, JPG or WebP screenshot.'))
    if (images.length > room) setPrepError(new ImageError(`Up to ${MAX} screenshots at a time${room > 0 ? `: only the first ${room} were added` : ''}.`))
    for (const file of images.slice(0, Math.max(0, room))) {
      setPreparing((n) => n + 1)
      try {
        const s = await shrinkImage(file)
        setImgs((prev) => [...prev, s])
      } catch (e) {
        setPrepError(e)
      } finally {
        setPreparing((n) => n - 1)
      }
    }
  }

  // Ctrl+V anywhere while the popup is open adds the pasted screenshot(s).
  const onPaste = useEffectEvent((e: ClipboardEvent) => {
    const files = [...(e.clipboardData?.files ?? [])]
    if (!files.length) return // plain text: leave it alone
    e.preventDefault()
    void add(files)
  })
  useEffect(() => {
    if (!open) return
    const h = (e: ClipboardEvent) => onPaste(e)
    document.addEventListener('paste', h)
    return () => document.removeEventListener('paste', h)
  }, [open])

  const remove = (i: number) => {
    URL.revokeObjectURL(imgs[i].previewUrl)
    setImgs((prev) => prev.filter((_, n) => n !== i))
    setPrepError(null)
    read.reset()
  }

  // Closing without reading drops the previews from memory (nothing was saved).
  const close = () => {
    if (busy) return
    imgs.forEach((i) => URL.revokeObjectURL(i.previewUrl))
    setImgs([])
    setPrepError(null)
    read.reset()
    onClose()
  }

  const drop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void add([...e.dataTransfer.files])
  }

  const run = () => {
    if (!imgs.length) return
    read.mutate(
      imgs.map((i) => ({ mediaType: i.mediaType, data: i.data })),
      {
        onSuccess: (r) => {
          const urls = imgs.map((i) => i.previewUrl)
          setImgs([]) // handed over: the review screen owns the previews now
          onRead(r.read, urls)
        },
      },
    )
  }

  const full = imgs.length + preparing >= MAX
  return (
    <Modal open={open} title="Read GBP screenshots" onClose={close} wide>
      <p className="m-0 text-[13px] text-vv-body">
        GBP › Performance › pick the month, then screenshot the period and the numbers. Need more than one (top and bottom of the page)? Add up to {MAX}: Claude reads them together. It reads only the period, profile views (and the Search / Maps split), calls, website clicks and directions. The images aren’t saved: they’re sent once and stay in this browser for your review.
      </p>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!full) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={`flex flex-col items-center gap-2.5 rounded-2xl border-[1.5px] border-dashed px-4 py-5 text-center text-[13px] text-vv-body ${dragging ? 'border-vv-purple bg-vv-lavender-100' : 'border-vv-field-line bg-vv-lavender-50'}`}
      >
        <span>
          <strong className="text-vv-ink">Paste (Ctrl+V)</strong> or drop screenshots here · {imgs.length} of {MAX}
        </span>
        <label className={`${BTN_GHOST} min-h-10 cursor-pointer px-4 text-[13px] ${busy || full ? 'pointer-events-none opacity-60' : ''}`}>
          {imgs.length ? 'Add more screenshots' : 'Pick screenshots'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => {
              void add([...(e.target.files ?? [])])
              e.target.value = '' // the same file can be picked again
            }}
            disabled={busy || full}
          />
        </label>
      </div>
      {preparing > 0 && (
        <span className="flex items-center gap-2 text-[13px] text-vv-body">
          <Spinner /> Preparing {preparing === 1 ? 'the image' : `${preparing} images`}…
        </span>
      )}
      {imgs.length > 0 && (
        <ul className="m-0 grid list-none grid-cols-4 gap-2.5 p-0 phone:grid-cols-2">
          {imgs.map((img, i) => (
            <li key={img.previewUrl} className="relative">
              <img src={img.previewUrl} alt={`Screenshot ${i + 1}`} className="h-[150px] w-full rounded-xl border border-solid border-vv-line bg-vv-surface object-contain object-top" />
              <button
                type="button"
                onClick={() => remove(i)}
                disabled={read.isPending}
                aria-label={`Remove screenshot ${i + 1}`}
                className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full border-0 bg-vv-ink/80 text-[14px] font-bold text-white hover:bg-vv-ink"
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      {imgs.length > 0 && (
        <div className="rounded-xl bg-vv-lavender-50 px-3 py-2.5 text-[13px]">
          {estimate.isPending ? (
            <span className="flex items-center gap-2 text-vv-body">
              <Spinner /> Working out the cost…
            </span>
          ) : estimate.isError || !estimate.data ? (
            <span className="font-semibold text-vv-red">{errText(estimate.error, 'Couldn’t work out the cost.')}</span>
          ) : (
            <span>
              <strong>{estimate.data.model}</strong> · {imgs.length} screenshot{imgs.length > 1 ? 's' : ''} · about {estimate.data.inputTokens.toLocaleString('en-US')} tokens in (images included), up to{' '}
              {estimate.data.outputTokens.toLocaleString('en-US')} out · about <strong>{formatUsd(estimate.data.costUsd)}</strong>
            </span>
          )}
        </div>
      )}
      <p className="m-0 text-[12px] text-vv-muted">Saved as “Ready to review”: nothing counts until you check it and approve. Unclear numbers stay empty (never 0); if the month isn’t clear, you pick it. Logged in Settings › Claude usage.</p>
      {(prepError !== null || read.error) && <p className="m-0 text-[13px] font-semibold text-vv-red">{errText(prepError ?? read.error, 'Claude couldn’t read the screenshots.')}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={`${BTN_LINK} px-3`} onClick={close} disabled={busy}>
          Cancel
        </button>
        <button type="button" className={BTN_LIME} onClick={run} disabled={busy || !imgs.length || estimate.isPending || estimate.isError}>
          {read.isPending && <Spinner />}
          {read.isPending ? 'Reading…' : imgs.length > 1 ? `Read all ${imgs.length}` : 'Read it'}
        </button>
      </div>
    </Modal>
  )
}
