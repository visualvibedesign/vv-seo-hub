// Overview › Search: Claude's bullet summary of the Search Console numbers for one range. Shared by server + screen.
import type { MetricRange } from '../types/seo.js'

export const SEARCH_BULLET_KINDS = ['win', 'drop', 'opportunity', 'check'] as const
export type SearchBulletKind = (typeof SEARCH_BULLET_KINDS)[number]

export interface SearchSummary {
  /** 3–6 bullets, most important first. */
  bullets: { kind: SearchBulletKind; text: string }[]
}

export interface SearchSummaryState {
  range: MetricRange
  summary: SearchSummary | null
  createdAt: string | null
  /** The Search Console period the summary was written from. */
  from: string | null
  to: string | null
  /** Numbers in Claude's text that aren't in the data it was given (shown as a warning; should be empty). */
  unknownNumbers: string[]
  costUsd: number | null
}

export interface SearchSummaryEstimate {
  model: string
  inputTokens: number
  outputTokens: number
  costUsd: number
}
