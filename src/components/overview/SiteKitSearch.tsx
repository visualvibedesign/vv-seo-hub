import { useGoogleSetup } from '../../hooks/useGoogle'
import { useSiteData } from '../../hooks/useSiteData'
import type { SiteKitGsc } from '../../types/seo'
import { LilacTable, Panel, Tile } from './OverviewParts'

// Client Overview › Search: the site's own Search Console, sent through Site Kit with the Vibe SEO check-in
// (`weekly.gsc`). A stand-in only: it shows while the hub's own Search Console isn't connected for this client, and
// hides as soon as it is. Numbers are exactly what the site sent; nothing sent = the card doesn't show.

const n = (x: number) => x.toLocaleString('en-US')
const dec = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const day = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** vs the week before. `lowerIsBetter` for positions (a smaller number is a gain). */
function Change({ v, lowerIsBetter = false, fmt = n }: { v: { now: number; before: number | null }; lowerIsBetter?: boolean; fmt?: (x: number) => string }) {
  if (v.before === null) return <>Week before: —</>
  const d = v.now - v.before
  if (Math.abs(d) < 0.05) return <>Same as the week before ({fmt(v.before)})</>
  const good = lowerIsBetter ? d < 0 : d > 0
  return (
    <>
      <span className={`font-semibold ${good ? 'text-vv-green-ink' : 'text-vv-red'}`}>
        {d > 0 ? '▲' : '▼'} {fmt(Math.abs(d))}
      </span>{' '}
      vs the week before ({fmt(v.before)})
    </>
  )
}

const HEAD = 'text-[11px] font-bold uppercase tracking-[0.06em] text-vv-purple-ink'
const dash = (x: number | null, fmt = n) => (x === null ? '—' : fmt(x))

function Body({ g }: { g: SiteKitGsc }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-3 [@media(max-width:700px)]:grid-cols-1">
        <Tile tone="purple" label="Clicks" value={g.clicks ? n(g.clicks.now) : '—'} note={g.clicks ? <Change v={g.clicks} /> : 'Not sent'} />
        <Tile tone="green" label="Impressions" value={g.impressions ? n(g.impressions.now) : '—'} note={g.impressions ? <Change v={g.impressions} /> : 'Not sent'} />
        <Tile tone="orange" label="Avg. position" value={g.position ? dec(g.position.now) : '—'} note={g.position ? <Change v={g.position} lowerIsBetter fmt={dec} /> : 'Not sent'} />
      </div>

      {g.queries.length > 0 && (
        <div className="-mx-5 flex flex-col">
          <span className={`${HEAD} px-5 pb-1.5`}>Top searches</span>
          <LilacTable
            minWidth={440}
            right={[1, 2, 3]}
            head={['Search', 'Clicks', 'Impr.', 'Position']}
            rows={g.queries.map((q) => [
              <span key="s" className="[overflow-wrap:anywhere]">{q.search}</span>,
              <span key="c" className="tabular-nums">{dash(q.clicks)}</span>,
              <span key="i" className="tabular-nums">{dash(q.impressions)}</span>,
              <span key="p" className="tabular-nums">{dash(q.position, dec)}</span>,
            ])}
          />
        </div>
      )}

      {(g.striking.length > 0 || g.lowCtr.length > 0) && (
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 [@media(max-width:760px)]:grid-cols-1">
          {g.striking.length > 0 && (
            <div className="flex min-w-0 flex-col">
              <span className={`${HEAD} pb-1`}>Almost on page 1</span>
              {g.striking.map((s) => (
                <div key={s.search} className="border-0 border-t border-solid border-vv-line py-2 text-[13px] first:border-t-0">
                  <strong className="text-vv-ink [overflow-wrap:anywhere]">{s.search}</strong>
                  <span className="block text-[12px] text-vv-body">
                    Position {dash(s.position, dec)} · {dash(s.impressions)} impressions
                  </span>
                </div>
              ))}
            </div>
          )}
          {g.lowCtr.length > 0 && (
            <div className="flex min-w-0 flex-col">
              <span className={`${HEAD} pb-1`}>Seen a lot, rarely clicked</span>
              {g.lowCtr.map((p) => (
                <div key={p.path} className="border-0 border-t border-solid border-vv-line py-2 text-[13px] first:border-t-0">
                  <strong className="text-vv-ink [overflow-wrap:anywhere]">{p.path}</strong>
                  <span className="block text-[12px] text-vv-body">
                    {dash(p.impressions)} impressions · {p.ctr === null ? '—' : `${dec(p.ctr)}%`} clicked
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="m-0 text-[12px] text-vv-body">Connect this client’s Search Console in Sources for full history in SEO Hub. This card hides once it’s connected.</p>
    </>
  )
}

export default function SiteKitSearch({ siteId }: { siteId: string }) {
  const setup = useGoogleSetup(siteId)
  const q = useSiteData(siteId, 'live')
  const g = q.data?.siteKitGsc
  // Only once we know the hub's own Search Console isn't connected (never both side by side).
  if (!setup.isSuccess || setup.data.link?.gscProperty || !g) return null
  const range = g.from && g.to ? `${day(g.from)} – ${day(g.to)}` : 'Last full week'
  return (
    <Panel title="Search Console" sub={`${range} vs the week before · from the site’s Site Kit`}>
      <Body g={g} />
    </Panel>
  )
}
