// Uploads + auto-fill (redesign step 6, design docs/design/Autofill.png): the day tabs and, per day, the exact
// exports SEO Hub needs with "how to get this file" steps. Ticks come from the client's real imports.
// Works for every client: the city and services in the steps come from the client's own record.
import type { ClientDetail, ImportRecord, ImportReport } from '../types/seo'

/** A day whose uploads / drafts live on its own Strategy Builder page (phases 3 + 4): the tab points there. */
export type UploadElsewhere = { text: string; links: { label: string; path: string }[] }
export type UploadDay = { key: string; label: string; step: number; live: boolean; elsewhere?: UploadElsewhere }

// Strategy Builder days only: Day 3 (baseline) and Day 10 (results) uploads live in the client Overview (Nov 26).
// Days 4–9 were built in phases 3 + 4 with their uploads on their own pages, so those tabs send you there
// (Dec 4: they still said "Coming in phase 3 / 4").
export const UPLOAD_DAYS: UploadDay[] = [
  { key: 'day1', label: 'Setup', step: 0, live: true },
  { key: 'day2', label: 'Keywords', step: 1, live: true },
  {
    key: 'day4',
    label: 'GBP check',
    step: 3,
    live: false,
    elsewhere: {
      text: 'Map screenshots per service go on the GBP check page: Claude reads the competitors into the table, you review and approve.',
      links: [{ label: 'Open GBP check', path: 'strategy/gbp' }],
    },
  },
  {
    key: 'day56',
    label: 'Pages',
    step: 4,
    live: false,
    elsewhere: {
      text: 'No exports needed: the site plan, hotspots and page briefs are built from the keywords and setup already in. Claude drafts them on those pages, you review and approve.',
      links: [
        { label: 'Sitemap + hotspots', path: 'strategy/pages' },
        { label: 'Site plan', path: 'strategy/plan' },
        { label: 'Page briefs', path: 'strategy/briefs' },
      ],
    },
  },
  {
    key: 'day79',
    label: 'GBP + links',
    step: 6,
    live: false,
    elsewhere: {
      text: 'GBP posts and products are drafted on GBP care. The Semrush Backlink Gap CSV goes on the Links page.',
      links: [
        { label: 'GBP care', path: 'strategy/gbp-care' },
        { label: 'Links', path: 'strategy/links' },
      ],
    },
  },
]

export type Need = {
  key: string
  title: string
  /** One line: where to click. */
  how: string
  /** Numbered "How to get this file" steps. */
  steps: string[]
  reports: ImportReport[]
  optional?: boolean
}

/** Day 2 exports (Sam's Day 2 + our Semrush setup). {city} = the client's A1. */
export function day2Needs(c: ClientDetail): Need[] {
  const a1 = c.areas.find((a) => a.code === 'A1' && a.status === 'active')
  const city = a1?.name || c.city || 'the main city'
  return [
    {
      key: 'kp_ideas',
      title: 'Keyword Planner ideas',
      how: `Discover new keywords → location = ${city} → Download CSV`,
      steps: [
        'Google Ads → Tools → Keyword Planner',
        'Discover new keywords → Start with keywords',
        'Type the services (S1–S3) as seeds',
        `Location: ${city} only (remove the country)`,
        'Download keyword ideas → CSV',
      ],
      reports: ['kp_ideas'],
    },
    {
      key: 'kp_volumes',
      title: 'Keyword Planner volumes',
      how: 'Get search volume and forecasts → paste the seeds → Download CSV',
      steps: [
        'Keyword Planner → Get search volume and forecasts',
        'Paste the seeds (Templates › Keyword research › Copy all seeds)',
        `Location: ${city} only`,
        'Download → CSV (keep the ranges as shown, e.g. 10–100)',
      ],
      reports: ['kp_volumes'],
    },
    {
      key: 'keyword_magic',
      title: 'Semrush Keyword Magic',
      how: `One per service, database US, Include keywords = ${city.toLowerCase()} → Export`,
      steps: [
        'Log in to Semrush',
        'Keyword Research → Keyword Magic Tool',
        'Type one service, database = US',
        `Advanced filters → Include keywords = ${city.toLowerCase()}`,
        'If a row has no data, click Update metrics',
        'Export → CSV. Repeat for each service',
      ],
      reports: ['keyword_magic'],
    },
    {
      key: 'keyword_overview',
      title: 'Semrush bulk Keyword Overview',
      how: 'For keywords still missing a Semrush volume → Export',
      steps: [
        'Keywords › Database → Missing data: “No Semrush volume” → copy the keywords',
        'Semrush → Keyword Overview → paste up to 100, database = US',
        'Click Update metrics if any show “n/a”',
        'Export → CSV',
      ],
      reports: ['keyword_overview'],
    },
    {
      key: 'keyword_gap',
      title: 'Semrush Keyword Gap',
      how: 'You + up to 4 competitors’ local pages → Export',
      steps: ['Semrush → Competitive Research → Keyword Gap', 'Add the client’s domain + up to 4 local competitors', 'Database = US → Compare', 'Export → CSV'],
      reports: ['keyword_gap'],
      optional: true,
    },
  ]
}

/** The imports that satisfy a need (latest first). */
export const importsFor = (n: Need, imports: ImportRecord[]) => imports.filter((i) => n.reports.includes(i.report)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))

/** "Done" for a need: imported at least once. Keyword Magic wants one file per service category (S1–S3). */
export function needDone(n: Need, imports: ImportRecord[], c: ClientDetail): boolean {
  const got = importsFor(n, imports).length
  if (n.key === 'keyword_magic') return got >= serviceCategories(c)
  return got > 0
}

export const serviceCategories = (c: ClientDetail) => c.categories.filter((k) => ['S1', 'S2', 'S3'].includes(k.code) && k.services.length > 0).length || 3
