// Claude models and prices for auto-fill: the ONE place to change them (Angel, Nov 25).
// Haiku = cheap, fast classification (intent, leftover services, triage). Sonnet = judgment / writing
// (matrix suggestions, Day 1 from notes). Prices are Anthropic first-party API rates, USD per million tokens
// (Haiku 5.5: prompts up to 100K tokens; ours are far smaller). Used for the estimate shown before a run and
// for the cost saved in seo_ai_log. Estimates, not invoices.

export const AI_MODELS = {
  haiku: { id: 'claude-haiku-5-5', label: 'Haiku 5.5', inputPerMTok: 0.1, outputPerMTok: 0.5 },
  sonnet: { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', inputPerMTok: 2, outputPerMTok: 10 },
} as const
export type AiModelKey = keyof typeof AI_MODELS

/** Each auto-fill task, its model and a rough output size per keyword (for the estimate). */
export const AI_TASKS = {
  intent: { model: 'haiku', label: 'Intent', outPerItem: 25, outBase: 600 },
  services: { model: 'haiku', label: 'Leftover services', outPerItem: 30, outBase: 600 },
  triage: { model: 'haiku', label: 'No-rule keywords', outPerItem: 35, outBase: 600 },
  // Per open cell (a cell with no primary): one pick + up to 3 backups and a short reason. Effort medium (a judgment call).
  matrix: { model: 'sonnet', label: '3×3 matrix', outPerItem: 150, outBase: 1500 },
  // Per new page (name + secondaries + FAQs) or leftover keyword (which page). Effort medium.
  clusters: { model: 'sonnet', label: 'Page suggestions', outPerItem: 120, outBase: 1500 },
  day1: { model: 'sonnet', label: 'Setup from notes', outPerItem: 0, outBase: 6000 },
  // Results › a monthly report's notes (what moved, likely why, next 30 days), drafted from the frozen numbers. Effort medium.
  report_notes: { model: 'sonnet', label: 'Report notes', outPerItem: 0, outBase: 2500 },
  // 2g · numbers read from a GBP Performance screenshot (saved as Ready to review). Effort low.
  gbp_screenshot: { model: 'sonnet', label: 'GBP screenshot', outPerItem: 0, outBase: 1200 },
  // Phase 3 · SEO hotspots per page (title, meta, H1, URL, opening / closing line). Effort medium.
  hotspots: { model: 'sonnet', label: 'Hotspots', outPerItem: 450, outBase: 2500 },
  // Phase 3 · BrandScript A–P from Day 1 setup (unknown = [bracketed question]). Effort medium.
  brandscript: { model: 'sonnet', label: 'BrandScript', outPerItem: 0, outBase: 3000 },
  // Phase 3 · page copy (StoryBrand sections V1 / V2) + the page brief. Per section asked for. Effort medium.
  page_copy: { model: 'sonnet', label: 'Page copy', outPerItem: 450, outBase: 2000 },
  // Phase 4a · map-pack rows read from a Google Maps / Pleper screenshot (saved as Ready to review). Effort low.
  map_competitors: { model: 'sonnet', label: 'Maps screenshot', outPerItem: 0, outBase: 2500 },
  // Phase 4b · GBP product descriptions (2–3 sentences per service page). Effort medium.
  gbp_products: { model: 'sonnet', label: 'GBP products', outPerItem: 180, outBase: 800 },
  // Phase 4b · 13-week GBP post plan (+ text for the first weeks). Effort medium.
  gbp_posts: { model: 'sonnet', label: 'GBP posts', outPerItem: 0, outBase: 7000 },
  // Vibe SEO tab · summary of everything a client has (what's in the data, strategy, next moves). Effort medium.
  vibe_summary: { model: 'sonnet', label: 'Vibe SEO summary', outPerItem: 0, outBase: 3000 },
  // Vibe SEO page · chat about one client (same data as the summary, cached between questions). Effort low.
  vibe_chat: { model: 'sonnet', label: 'Vibe SEO chat', outPerItem: 0, outBase: 1500 },
  // Overview › Search · 3–6 bullets on the Search Console numbers for one range (wins, drops, opportunities). Effort medium.
  search_summary: { model: 'sonnet', label: 'Search summary', outPerItem: 0, outBase: 1200 },
} as const satisfies Record<string, { model: AiModelKey; label: string; outPerItem: number; outBase: number }>
export type AiTask = keyof typeof AI_TASKS

/** Cost in USD for a number of input and output tokens on a model. */
export function costUsd(model: AiModelKey, inputTokens: number, outputTokens: number): number {
  const m = AI_MODELS[model]
  return (inputTokens * m.inputPerMTok + outputTokens * m.outputPerMTok) / 1_000_000
}

/** Cost of a call that used prompt caching: cache reads bill at 0.1× input, cache writes (5-minute cache) at 1.25×. */
export function cachedCostUsd(model: AiModelKey, t: { input: number; cacheRead: number; cacheWrite: number; output: number }): number {
  const m = AI_MODELS[model]
  return ((t.input + t.cacheRead * 0.1 + t.cacheWrite * 1.25) * m.inputPerMTok + t.output * m.outputPerMTok) / 1_000_000
}

/** "$0.0012" for tiny amounts, "$0.42" otherwise. */
export function formatUsd(n: number): string {
  return n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`
}
