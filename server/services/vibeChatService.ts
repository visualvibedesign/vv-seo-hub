// Vibe SEO page · chat about one client (like HQ's Ask Vibe). Claude answers from the same data the Vibe SEO summary
// reads (dataPrompt: compacted, nothing private). Read-only: nothing is stored, client data never changes.
// - The rules + client data go in the system prompt, cached, so follow-up questions are cheaper.
// - The chat history comes from the page (last 12 turns kept). Every call is logged (seo_ai_log, task vibe_chat).
// - Every number in the reply is checked against the data; any that isn't there comes back as a warning.
import { z } from 'zod'
import { AI_TASKS } from '../../src/lib/aiModels.js'
import { VIBE_PAGE_KEYS, VIBE_PAGES, type VibeChatAnswer, type VibeChatMessage, type VibePage } from '../../src/lib/vibeSummary.js'
import { callStructured } from './aiService.js'
import { clientRow } from './clientService.js'
import { clean, dataPrompt, unknownNumbersIn } from './vibeSummaryService.js'

export class VibeChatInputError extends Error {}

const TASK = 'vibe_chat'
const MAX_TURNS = 12
const MAX_QUESTION = 2000

const RULES = `You are Vibe SEO, the strategy assistant inside SEO Hub, an agency's local SEO dashboard. The agency follows Sam's "10-Day Rank Yourself" process: Day 1 setup, Day 2–3 keywords (research, matrix, clusters), Day 4 GBP check, Day 5 pages (sitemap, hotspots, site plan), Day 6 page briefs, Day 7 GBP care, Days 8–9 links, then monthly reports against a baseline.

Below is everything SEO Hub holds for ONE client, as JSON per section. The agency team (not the client) asks you questions about this client. Answer from this data only.

Rules:
- Never invent facts, numbers, competitors, rankings or results. If the data doesn't say, say so plainly and say where it would come from.
- Numbers: copy them exactly as they appear (keep ranges like "10–100" as text). Don't compute percentages or totals that aren't in the data.
- reply: plain words, short, under 1200 characters. Short paragraphs or lines starting with "- ". No markdown headings or bold.
- pages: 0 to 3 page keys where the answer can be acted on, from this list only: ${VIBE_PAGE_KEYS.map((k) => `${k} (${VIBE_PAGES[k].label})`).join(', ')}.
- suggestions: 0 to 3 short follow-up questions the team might ask next, under 80 characters each.
- No em or en dashes, no emoji, no hype.
- Never show raw field values or codes like to_check, not_started or in_progress: say "to check", "not started". Write dates like "Nov 14" (add the year only if it isn't this year).`

const Out = z.object({
  reply: z.string(),
  pages: z.array(z.enum(VIBE_PAGE_KEYS)),
  suggestions: z.array(z.string()),
})

/** Trimmed, non-empty turns, last 12, ending with the team's question. */
function tidy(messages: VibeChatMessage[]): VibeChatMessage[] {
  const turns = messages
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, MAX_QUESTION) }))
    .filter((m) => m.content)
    .slice(-MAX_TURNS)
  // The API needs the first turn to be the user's.
  while (turns.length && turns[0].role !== 'user') turns.shift()
  if (!turns.length || turns[turns.length - 1].role !== 'user') throw new VibeChatInputError('Ask a question first.')
  return turns
}

/** Claude answers the last question from the client's data (logged, numbers-checked, not stored). */
export async function askVibeChat(siteId: string, messages: VibeChatMessage[]): Promise<VibeChatAnswer> {
  const turns = tidy(messages)
  const c = await clientRow(siteId)
  if (!c) throw new VibeChatInputError('That client doesn’t exist.')
  const data = await dataPrompt(siteId)
  const { data: out, costUsd } = await callStructured({
    task: TASK,
    clientId: c.id,
    model: AI_TASKS[TASK].model,
    system: `${RULES}\n\nClient data:\n${data}`,
    cacheSystem: true,
    history: turns.slice(0, -1),
    user: turns[turns.length - 1].content,
    schema: Out,
    maxTokens: 4000,
    effort: 'low',
  })
  const reply = out.reply.replace(/[—–]/g, ',').replace(/\n{3,}/g, '\n\n').trim().slice(0, 2000)
  if (!reply) throw new VibeChatInputError('Claude returned an empty answer. Try again.')
  return {
    reply,
    pages: [...new Set<VibePage>(out.pages)].slice(0, 3),
    suggestions: out.suggestions.map((s) => clean(s, 100)).filter(Boolean).slice(0, 3),
    unknownNumbers: unknownNumbersIn(reply, data),
    costUsd,
  }
}
