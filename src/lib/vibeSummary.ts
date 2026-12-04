// Vibe SEO tab (client Overview): Claude's read of everything a client has in SEO Hub. Shared by server + screen.
// Each suggestion points at one of these pages (path under /clients/:siteId/), so the tab can link straight to it.

export const VIBE_PAGES = {
  setup: { label: 'Client setup', path: 'strategy/setup' },
  uploads: { label: 'Uploads + auto-fill', path: 'strategy/uploads' },
  matrix: { label: 'Keyword matrix', path: 'strategy/keywords' },
  database: { label: 'Keyword database', path: 'strategy/keywords/database' },
  clusters: { label: 'Clusters', path: 'strategy/keywords/clusters' },
  gbp: { label: 'GBP check', path: 'strategy/gbp' },
  pages: { label: 'Sitemap + hotspots', path: 'strategy/pages' },
  plan: { label: 'Site plan', path: 'strategy/plan' },
  briefs: { label: 'Page briefs', path: 'strategy/briefs' },
  gbp_care: { label: 'GBP care', path: 'strategy/gbp-care' },
  links: { label: 'Link database', path: 'strategy/links' },
  baseline: { label: 'Baseline', path: 'baseline' },
  results: { label: 'Results', path: 'results' },
  site_check: { label: 'Site check', path: 'site-check' },
  site: { label: 'Site connection', path: 'site' },
  overview: { label: 'Overview', path: '' },
} as const
export type VibePage = keyof typeof VIBE_PAGES
export const VIBE_PAGE_KEYS = Object.keys(VIBE_PAGES) as [VibePage, ...VibePage[]]

export type VibeAreaStatus = 'good' | 'partial' | 'missing'
export type VibeStepStatus = 'done' | 'in_progress' | 'not_started'

export interface VibeSummary {
  /** 1–2 sentences: where this client stands right now. */
  headline: string
  /** What's in the data, area by area. */
  inData: { area: string; status: VibeAreaStatus; text: string }[]
  /** Sam's steps: done / in progress / not started, and what's stuck. */
  strategy: { step: string; status: VibeStepStatus; text: string }[]
  /** Next moves, most important first, each with the page to do it on. */
  suggestions: { title: string; why: string; page: VibePage }[]
}

export interface VibeSummaryState {
  summary: VibeSummary | null
  createdAt: string | null
  /** Numbers in Claude's text that aren't in the data it was given (shown as a warning; should be empty). */
  unknownNumbers: string[]
  costUsd: number | null
}

/** One turn of the Vibe SEO chat (not stored: lives in the page). */
export interface VibeChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface VibeChatAnswer {
  reply: string
  /** Up to 3 pages where the answer can be acted on. */
  pages: VibePage[]
  /** Up to 3 follow-up questions. */
  suggestions: string[]
  /** Numbers in the reply that aren't in the client's data (warning; should be empty). */
  unknownNumbers: string[]
  costUsd: number
}

export interface VibeSummaryEstimate {
  model: string
  inputTokens: number
  outputTokens: number
  costUsd: number
}
