// Checks server/utils/siteId.ts against the Vibe SEO plugin's id. Run: npm run check:site-id
// The expected id is the plugin's own formula (class-seo-link.php) worked out by hand: md5 of host + path, no www, no
// trailing slash.
import { normalizeSiteUrl, siteIdFor } from '../server/utils/siteId.ts'

const EXAMPLE = '8c4fc6823d7a2b8eb2eb8d73d9d1ff4c' // md5('my-site.example.com')

const cases: [input: string, expected: string][] = [
  ['https://my-site.example.com/', EXAMPLE],
  ['https://www.my-site.example.com/', EXAMPLE],
  ['http://my-site.example.com', EXAMPLE],
  ['my-site.example.com', EXAMPLE],
  ['  https://My-Site.example.com//  ', EXAMPLE],
]

let failed = 0
for (const [input, expected] of cases) {
  const got = siteIdFor(normalizeSiteUrl(input))
  const ok = got === expected
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${JSON.stringify(input)} → ${got}`)
}
// A path changes the id (WordPress in a subfolder)
const sub = siteIdFor(normalizeSiteUrl('https://my-site.example.com/shop/'))
if (sub === EXAMPLE) failed++
console.log(`${sub !== EXAMPLE ? 'ok  ' : 'FAIL'} subfolder site gets its own id → ${sub}`)

if (failed) {
  console.error(`${failed} check(s) failed`)
  process.exit(1)
}
console.log('All site id checks passed.')
