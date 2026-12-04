// Sends one fake Vibe SEO check-in to the local dev server, signed like the plugin does, to test Connect site.
//   node scripts/fake-checkin.ts https://the-test-site.example.com          a good check-in
//   node scripts/fake-checkin.ts https://the-test-site.example.com --old    11 minutes old (refused: time)
//   node scripts/fake-checkin.ts https://the-test-site.example.com --wrong  a wrong key (refused: wrong key)
//   … --to=https://the-hub-address   to that SEO Hub instead of localhost (https only)
// It asks for the key (paste it; it isn't saved or printed). Only ever for a test site (….example.com).
import { createHmac } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { siteIdFor } from '../server/utils/siteId.ts'

const site = process.argv[2] ?? ''
const has = (flag: string) => process.argv.includes(flag)
const port = process.argv.find((a) => /^--port=\d+$/.test(a))?.slice(7) ?? '5173'
if (!URL.canParse(site) || !/(^|\.)example\.com$/.test(new URL(site).hostname)) {
  console.log('Give a test site: node scripts/fake-checkin.ts https://something.example.com')
  process.exit(1)
}
const to = process.argv.find((a) => a.startsWith('--to='))?.slice(5)
if (to !== undefined && !/^https:\/\/[a-z0-9.-]+\/?$/.test(to)) {
  console.log('--to needs an https address, like --to=https://seo.example.com')
  process.exit(1)
}
const hub = to?.replace(/\/$/, '') ?? `http://localhost:${port}`
const home = `${site.replace(/\/+$/, '')}/`

let key = 'vvsh_not-the-key'
if (!has('--wrong')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  key = (await rl.question('Paste the SEO Hub key: ')).trim()
  rl.close()
  console.clear() // the pasted key doesn't stay on screen
}

const time = String(Math.floor(Date.now() / 1000) - (has('--old') ? 660 : 0))
const now = Math.floor(Date.now() / 1000)
const page = (id: number, path: string, title: string, more: Record<string, unknown> = {}) => ({ id, url: home + path, status: 'publish', type: 'page', title, seo_title: `${title} | Test`, meta: `About ${title}`, keyphrase: title.toLowerCase(), score: 70 + id, plugin_score: 75, missing_alt: 0, orphan: false, links_in: 2, indexed: true, modified: now - 86_400, ...more })
const body = JSON.stringify({
  site: {
    id: siteIdFor(home),
    vvda: '1.38.0',
    vseo: '1.3.0',
    seo_plugin: 'Yoast SEO',
    seo: { pages: 7, score: 73, missing_desc: 1, missing_kw: 1, missing_alt: 4, orphans: 1 },
    weekly: {
      from: Math.floor(Date.now() / 1000) - 7 * 86_400,
      to: Math.floor(Date.now() / 1000),
      visitors: [128, 97],
      views: [210, 180],
      top: [['Home', 90, '/'], ['Services', 41, '/services/'], ['Contact', 12, '/contact/']],
      sources: { Google: 60, Direct: 40, Facebook: 18, ig: 10 },
      // Vibe SEO 1.4.0: last 30 days (today + 30 before) vs the 31 days before. `--no-days30` = a 1.3.x site.
      ...(has('--no-days30') ? {} : { days30: {
        from: Math.floor(Date.now() / 1000) - 30 * 86_400,
        to: Math.floor(Date.now() / 1000),
        visitors: [512, 430],
        views: [890, 760],
        top: [['Home', 380, '/'], ['Services', 170, '/services/'], ['Contact', 55, '/contact/']],
        sources: { Google: 240, Direct: 150, Facebook: 70, ig: 52 },
      } }),
      // What 1.2.0+ already sends for the WordPress monthly report: must NOT show as 30 days.
      month: { ym: '2026-11', prev: '2026-10', visitors: [999, 888], views: [1999, 1888] },
    },
    qa: { time: now - 7200, pages: 7, bad: 3, warn: 5, done: 2 },
    dups: [{ keyphrase: 'service one', ids: [4, 5] }],
    pages: [
      page(1, '', 'Home'),
      page(2, 'about/', 'About', { meta: '', keyphrase: '' }),
      page(3, 'contact/', 'Contact', { meta: 'Find us at 123 Example Street, Testville.' }), // an address: must show as hidden
      page(4, 'service-one/', 'Service One', { missing_alt: 4 }),
      page(5, 'blog/service-one/', 'Service One Guide', { keyphrase: 'service one', type: 'post' }),
      page(6, 'thank-you/', 'Thank You', { indexed: false, orphan: true, links_in: 0, missing_alt: null }),
      page(7, 'service-two/', 'Service Two', { seo_title: 'Service Two &amp; More &#8211; Test', score: null }),
    ],
    pages_total: 7,
  },
})
try {
  const res = await fetch(`${hub}/api/vibe/checkin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Vibe-Site': home, 'X-Vibe-Time': time, 'X-Vibe-Signature': `sha256=${createHmac('sha256', key).update(`${time}.${body}`).digest('hex')}` },
    body,
  })
  console.log(hub, '·', res.status === 200 ? 'Saved (200).' : `Refused (${res.status}).`, await res.text())
} catch {
  console.log(`Nothing answers on ${hub}.${to ? '' : ' Is npm run dev running?'}`)
}
