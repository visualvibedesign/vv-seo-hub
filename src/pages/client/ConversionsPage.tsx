import type { ReactNode } from 'react'
import { useClientContext } from '../../components/layout/ClientLayout'
import { PageHead, Tile } from '../../components/overview/OverviewParts'
import LeadsByPage, { LeadTips } from '../../components/overview/LeadsByPage'
import ClarityWeek from '../../components/overview/ClarityWeek'
import { useSiteData } from '../../hooks/useSiteData'
import { useLocal } from '../../hooks/useLocal'
import { useGoogleSetup, useMetricsOverview } from '../../hooks/useGoogle'
import { periodLabel } from '../../lib/local'
import type { GbpSnapshot } from '../../types/seo'

// Client Conversions (/clients/{site id}/conversions): what turns visitors into leads. Every tile says where its
// number comes from, because they count different things: form leads (the site's Fluent Forms, 30 days), GBP calls and
// website clicks (typed in, one month), GA4 key events (Google, 28 days). Missing source = "—" + why, never 0.

const n = (x: number) => x.toLocaleString('en-US')
const pc = (x: number) => `${x.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`

/** "+12% vs Oct 2026" between two typed GBP months; nothing when either is missing. */
function GbpChange({ now, prev, prevLabel }: { now: number | null; prev: number | null; prevLabel: string }): ReactNode {
  if (now === null || prev === null || prev === 0) return null
  const p = Math.round(((now - prev) / prev) * 100)
  if (p === 0) return <> · same as {prevLabel}</>
  return <span className={`font-semibold ${p > 0 ? 'text-vv-green-ink' : 'text-vv-red'}`}>{` · ${p > 0 ? '+' : '−'}${Math.abs(p)}% vs ${prevLabel}`}</span>
}

function GbpTile({ label, k, list, tone }: { label: string; k: 'calls' | 'websiteClicks'; list: GbpSnapshot[] | undefined; tone: 'pink' | 'orange' }) {
  if (!list) return <Tile tone={tone} label={label} value="—" note="Loading…" />
  const now = list.find((s) => s[k] !== null)
  if (!now) return <Tile tone={tone} label={label} value="—" note="Google Business Profile · type a month in Overview › Local" />
  const prev = list[list.indexOf(now) + 1]
  const prevLabel = prev ? periodLabel(prev.periodFrom, prev.periodTo) : ''
  return (
    <Tile
      tone={tone}
      label={label}
      value={n(now[k]!)}
      note={
        <>
          GBP · {periodLabel(now.periodFrom, now.periodTo)}
          {prev && <GbpChange now={now[k]} prev={prev[k]} prevLabel={prevLabel} />}
        </>
      }
    />
  )
}

function KeyEventsTile({ siteId }: { siteId: string }) {
  const linked = !!useGoogleSetup(siteId).data?.link?.ga4Property
  const q = useMetricsOverview(siteId, '28d', linked)
  const v = q.data?.ga4?.now.keyEvents ?? null
  const note = !linked ? 'GA4 isn’t linked · Sources on the Overview' : q.isPending ? 'Loading…' : v === null ? 'GA4 · no key events in the last 28 days' : 'GA4 · last 28 days'
  return <Tile tone="purple" label="Key events" value={v === null ? '—' : n(v)} note={note} />
}

function Tiles({ siteId }: { siteId: string }) {
  const d = useSiteData(siteId, 'live').data
  const l = d?.leads ?? null
  const gbp = useLocal(siteId).data?.gbp
  const leadsNote = !d ? 'Loading…' : !d.lastCheckinAt ? 'Connect the site' : !l ? 'Not sent by the site yet' : l.leads === null ? 'No form plugin (Fluent Forms)' : `Site forms · last ${l.days ?? 30} days`
  const convNote = !l || l.leads === null ? 'Needs form leads' : l.conv === null ? 'No traffic counted' : `of ${l.clarity ? 'Clarity sessions' : 'page views'}`
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
      <Tile tone="green" label="Form leads" value={l?.leads == null ? '—' : n(l.leads)} note={leadsNote} />
      <Tile tone="green" label="Conv. rate" value={l?.conv == null ? '—' : pc(l.conv)} note={convNote} />
      <GbpTile tone="pink" label="GBP calls" k="calls" list={gbp} />
      <GbpTile tone="orange" label="Website clicks" k="websiteClicks" list={gbp} />
      <KeyEventsTile siteId={siteId} />
    </div>
  )
}

export default function ConversionsPage() {
  const c = useClientContext()
  return (
    <>
      <PageHead lead="Conversions," accent="visitors to leads." sub="Which pages bring leads, what gets in the way, and the calls and clicks from Google. Each number says where it comes from." />
      <Tiles siteId={c.siteId} />
      <LeadsByPage siteId={c.siteId} siteUrl={c.siteUrl} withTips={false} />
      <LeadTips siteId={c.siteId} siteUrl={c.siteUrl} />
      <ClarityWeek siteId={c.siteId} siteUrl={c.siteUrl} />
    </>
  )
}
