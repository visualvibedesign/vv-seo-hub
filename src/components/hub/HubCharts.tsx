// Hub Overview charts (design SEO-Hub-Overview, Dec 16): SEO score gauge, share-of-visitors donut, this-vs-before bars,
// the 6-week visitors line. Plain SVG, no chart library. Every chart has an aria-label, a legend or direct labels, and a
// <title> on each mark (hover tooltip). Text stays in text colors; the client's color only marks identity.

import { shortName, type Slice } from '../../lib/hubCharts'


const fmt = (n: number) => n.toLocaleString('en-US')

/** Half-circle SEO score gauge, filled to the score. */
export function ScoreGauge({ score }: { score: number }) {
  const LEN = Math.PI * 56 // the arc's length
  return (
    <svg width="140" height="92" viewBox="0 0 140 92" role="img" aria-label={`SEO score ${score} out of 100`}>
      <path d="M14 74 A56 56 0 0 1 126 74" fill="none" strokeWidth="14" strokeLinecap="round" className="stroke-vv-lavender-100 dark:stroke-vv-field-line" />
      <path d="M14 74 A56 56 0 0 1 126 74" fill="none" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(LEN * Math.max(0, Math.min(100, score))) / 100} ${LEN + 1}`} className="stroke-vv-purple" />
      <text x="70" y="68" textAnchor="middle" className="fill-vv-purple-ink font-display text-[36px] font-semibold">
        {score}
      </text>
      <text x="14" y="91" textAnchor="middle" className="fill-vv-muted font-body text-[10px]">
        0
      </text>
      <text x="126" y="91" textAnchor="middle" className="fill-vv-muted font-body text-[10px]">
        100
      </text>
    </svg>
  )
}

/** Share of visitors: one ring segment per client (2px gaps between them), total in the middle, legend with %. */
export function ShareDonut({ slices, total }: { slices: Slice[]; total: number }) {
  const R = 60
  const C = 2 * Math.PI * R
  const gap = slices.length > 1 ? 2 : 0
  const lens = slices.map((s) => (total ? (s.value / total) * C : 0))
  const parts = slices.map((s, i) => ({ ...s, len: lens[i], at: lens.slice(0, i).reduce((a, b) => a + b, 0), pct: total ? Math.round((s.value / total) * 100) : 0 }))
  const label = `Share of visitors: ${parts.map((p) => `${p.name} ${p.pct}%`).join(', ')}`
  return (
    <div className="flex flex-wrap items-center gap-[18px]">
      <svg width="150" height="150" viewBox="0 0 150 150" role="img" aria-label={label} className="flex-none">
        <g transform="rotate(-90 75 75)" fill="none" strokeWidth="22">
          {parts.map((p) => (
            <circle key={p.siteId} cx="75" cy="75" r={R} stroke={p.color} strokeDasharray={`${Math.max(0, p.len - gap)} ${C}`} strokeDashoffset={-p.at}>
              <title>{`${p.name}: ${fmt(p.value)} visitors (${p.pct}%)`}</title>
            </circle>
          ))}
        </g>
        <text x="75" y="72" textAnchor="middle" className="fill-vv-purple-ink font-display text-[26px] font-semibold">
          {fmt(total)}
        </text>
        <text x="75" y="92" textAnchor="middle" className="fill-vv-muted font-body text-[11px]">
          visitors
        </text>
      </svg>
      <ul className="m-0 flex min-w-[110px] flex-[1_1_110px] list-none flex-col gap-2 p-0 text-[13px]">
        {parts.map((p) => (
          <li key={p.siteId} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: p.color }} />
            <span className="min-w-0 truncate" title={p.name}>
              {shortName(p.name)}
            </span>
            <b className="ml-auto tabular-nums">{p.pct}%</b>
          </li>
        ))}
      </ul>
    </div>
  )
}

export type BarPair = { siteId: string; name: string; now: number; before: number; pct: number | null }

/** Two bars per client: the period before (light) and this one (purple), with the % change above. */
export function CompareBars({ rows, nowLabel, beforeLabel }: { rows: BarPair[]; nowLabel: string; beforeLabel: string }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.now, r.before]))
  const H = 143
  const h = (v: number) => Math.max(v > 0 ? 3 : 0, Math.round((v / max) * H))
  const label = `Visitors per client, ${nowLabel.toLowerCase()} vs ${beforeLabel.toLowerCase()}: ${rows.map((r) => `${r.name} ${fmt(r.now)} (was ${fmt(r.before)})`).join(', ')}`
  return (
    <div className="flex flex-col gap-1.5" role="img" aria-label={label}>
      <div className="grid h-[170px] items-end gap-2.5 border-0 border-b border-solid border-vv-line" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
        {rows.map((r) => (
          <div key={r.siteId} className="flex flex-col items-center gap-1">
            <span className={`text-[11px] font-bold tabular-nums ${r.pct === null ? 'text-vv-muted' : r.pct < 0 ? 'text-vv-red' : 'text-vv-st-done-ink dark:text-vv-green'}`}>
              {r.pct === null ? '—' : `${r.pct > 0 ? '▲' : r.pct < 0 ? '▼' : ''}${Math.abs(r.pct)}%`}
            </span>
            <div className="flex items-end gap-1">
              <div className="w-4 rounded-t bg-vv-field-line" style={{ height: h(r.before) }} title={`${r.name}, ${beforeLabel.toLowerCase()}: ${fmt(r.before)}`} />
              <div className="w-4 rounded-t bg-vv-chart-clicks" style={{ height: h(r.now) }} title={`${r.name}, ${nowLabel.toLowerCase()}: ${fmt(r.now)}`} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-2.5 text-center text-[12px] text-vv-body" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}>
        {rows.map((r) => (
          <span key={r.siteId} className="min-w-0 truncate" title={r.name}>
            {shortName(r.name)}
          </span>
        ))}
      </div>
    </div>
  )
}


/** All visitors over 6 weekly points: area + line, last point marked, first / last labelled. */
export function TrendLine({ weeks, firstLabel, lastLabel }: { weeks: { start: string; total: number }[]; firstLabel: string; lastLabel: string }) {
  const W = 300
  const X0 = 10
  const X1 = 290
  const Y0 = 150 // baseline
  const TOP = 25
  const max = Math.max(1, ...weeks.map((w) => w.total))
  const pts = weeks.map((w, i) => ({ ...w, x: weeks.length > 1 ? X0 + ((X1 - X0) * i) / (weeks.length - 1) : X1, y: Y0 - ((Y0 - TOP) * w.total) / max }))
  const line = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1]
  const prev = pts[pts.length - 2]
  const label = `Total visitors per week, ${weeks.length} weeks: ${weeks.map((w) => fmt(w.total)).join(', ')}`
  return (
    <svg viewBox={`0 0 ${W} 170`} width="100%" height="170" role="img" aria-label={label}>
      <line x1={X0} y1={Y0} x2={X1} y2={Y0} className="stroke-vv-line" />
      <line x1={X0} y1={(Y0 + TOP) / 2} x2={X1} y2={(Y0 + TOP) / 2} strokeDasharray="4 4" className="stroke-vv-lavender-100 dark:stroke-vv-field-line" />
      <polygon points={`${line} ${last.x},${Y0} ${pts[0].x},${Y0}`} className="fill-vv-lavender-100 dark:fill-vv-lavender-50" />
      <polyline points={line} fill="none" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" className="stroke-vv-chart-clicks" />
      {prev && <circle cx={prev.x} cy={prev.y} r="4" strokeWidth="2" className="fill-vv-surface stroke-vv-chart-clicks" />}
      <circle cx={last.x} cy={last.y} r="5" strokeWidth="2" className="fill-vv-green stroke-vv-chart-clicks" />
      <text x={X1 - 6} y={Math.max(12, last.y - 11)} textAnchor="end" className="fill-vv-purple-ink font-body text-[12px] font-bold">
        {fmt(last.total)}
      </text>
      <text x={X0} y="166" className="fill-vv-muted font-body text-[10px]">
        {firstLabel}
      </text>
      <text x={X1} y="166" textAnchor="end" className="fill-vv-muted font-body text-[10px]">
        {lastLabel}
      </text>
      {/* Hover targets wider than the points: one column per week. */}
      {pts.map((p, i) => (
        <rect key={p.start} x={p.x - (X1 - X0) / Math.max(1, pts.length - 1) / 2} y={TOP - 15} width={(X1 - X0) / Math.max(1, pts.length - 1)} height={Y0 - TOP + 15} fill="transparent">
          <title>{`${i === pts.length - 1 ? 'Latest week' : `Week of ${weekText(p.start)}`}: ${fmt(p.total)}`}</title>
        </rect>
      ))}
    </svg>
  )
}

const weekText = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** One horizontal bar per client (single series, so no legend): name, bar, value. Highest first. */
export function BarList({ rows, label, format = fmt, scaleMax, barClass = 'bg-vv-chart-clicks' }: { rows: { siteId: string; name: string; value: number; note?: string }[]; label: string; format?: (n: number) => string; scaleMax?: number; barClass?: string }) {
  const max = scaleMax ?? Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 p-0" role="img" aria-label={`${label}: ${rows.map((r) => `${r.name} ${format(r.value)}`).join(', ')}`}>
      {rows.map((r) => (
        <li key={r.siteId} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
          <span className="truncate text-vv-body" title={r.name}>
            {r.name}
          </span>
          <span className="h-3 rounded-r bg-vv-lavender-50">
            <span className={`block h-full rounded-r ${barClass}`} style={{ width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / max) * 100)}%` }} title={`${r.name}: ${format(r.value)}${r.note ? ` · ${r.note}` : ''}`} />
          </span>
          <b className="tabular-nums">{format(r.value)}</b>
        </li>
      ))}
    </ul>
  )
}

/**
 * Up / down bars (diverging, one series so no legend): a middle line at 0, green bars to the right = went up, red to
 * the left = went down, scaled to the biggest move. Direction is also told by side + ▲/▼, never color alone. The value
 * label stays in text ink; only the arrow wears green / red. Rows come sorted (best first).
 */
export function UpDownBars({ rows, label, format, tail }: { rows: { siteId: string; name: string; value: number }[]; label: string; format: (v: number) => string; tail: string }) {
  const max = Math.max(1e-9, ...rows.map((r) => Math.abs(r.value)))
  const pct = (v: number) => (v === 0 ? 0 : Math.max(3, (Math.abs(v) / max) * 100))
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0" role="img" aria-label={`${label}, ${tail}: ${rows.map((r) => `${r.name} ${format(r.value)}`).join(', ')}`}>
      {rows.map((r) => {
        const up = r.value > 0
        const down = r.value < 0
        const text = format(r.value)
        return (
          <li key={r.siteId} title={`${r.name}: ${r.value === 0 ? 'no change' : text} ${tail}`} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_minmax(0,1fr)_52px] items-center gap-x-0 text-[13px]">
            <span className="truncate pr-2.5 text-vv-body">{r.name}</span>
            {/* Left half: drops grow leftwards from the middle line. */}
            <span className="flex h-3.5 justify-end">
              {down && <span className="block h-full rounded-l bg-[var(--vv-chart-down)]" style={{ width: `${pct(r.value)}%` }} />}
            </span>
            <span className="flex h-6 items-center border-0 border-l-2 border-solid border-vv-line">
              {up && <span className="block h-3.5 rounded-r bg-[var(--vv-chart-up)]" style={{ width: `${pct(r.value)}%` }} />}
            </span>
            <span className="text-right font-semibold tabular-nums text-vv-ink">
              {r.value === 0 ? (
                <span className="font-normal text-vv-muted">0</span>
              ) : (
                <>
                  <span aria-hidden="true" className={up ? 'text-vv-st-done-ink dark:text-vv-green' : 'text-vv-red'}>
                    {up ? '▲' : '▼'}
                  </span>
                  {text.replace(/^[▲▼]/, '')}
                </>
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

const GBP_PARTS = [
  { key: 'calls', label: 'Calls', color: 'var(--vv-gbp-calls)' },
  { key: 'directions', label: 'Directions', color: 'var(--vv-gbp-dir)' },
  { key: 'websiteClicks', label: 'Website clicks', color: 'var(--vv-gbp-web)' },
] as const

/** GBP actions per client as one bar in 3 parts (same colors as the client Overview's GBP card), 2px gaps, total at the end. */
export function GbpStack({ rows }: { rows: { siteId: string; name: string; calls: number; directions: number; websiteClicks: number; period: string }[] }) {
  const total = (r: (typeof rows)[number]) => r.calls + r.directions + r.websiteClicks
  const max = Math.max(1, ...rows.map(total))
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3 text-[12px] text-vv-body">
        {GBP_PARTS.map((p) => (
          <span key={p.key} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color }} />
            {p.label}
          </span>
        ))}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0" role="img" aria-label={`GBP actions per client: ${rows.map((r) => `${r.name} ${r.calls} calls, ${r.directions} directions, ${r.websiteClicks} website clicks`).join('; ')}`}>
        {rows.map((r) => (
          <li key={r.siteId} className="grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_auto] items-center gap-3 text-[13px]">
            <span className="truncate text-vv-body" title={r.name}>
              {shortName(r.name)}
            </span>
            <span className="flex h-3 gap-[2px]" style={{ width: `${Math.max(total(r) > 0 ? 2 : 0, (total(r) / max) * 100)}%` }}>
              {GBP_PARTS.map((p) =>
                r[p.key] > 0 ? <span key={p.key} className="h-full first:rounded-l last:rounded-r" style={{ flex: r[p.key], background: p.color }} title={`${r.name}, ${p.label.toLowerCase()}: ${fmt(r[p.key])} (${r.period})`} /> : null,
              )}
            </span>
            <b className="tabular-nums">{fmt(total(r))}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
