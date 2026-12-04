// One structured Claude call + its log row (seo_ai_log: task, client, model, tokens, cost, ok/error, time).
// Never logs the prompt or any client data. Callers decide what goes in the prompt (keywords, volumes,
// services, areas only; never the private address or account details).
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import type { z } from 'zod'
import { AI_MODELS, cachedCostUsd, type AiModelKey } from '../../src/lib/aiModels.js'
import { anthropic } from '../clients/anthropic.js'
import { db } from '../clients/supabase.js'

export class AiCallError extends Error {}

export type AiImage = { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }

/** The user message: the image(s) first (if any), then the text. */
function userContent(user: string, image?: AiImage | AiImage[]): Anthropic.MessageParam['content'] {
  const images = image ? (Array.isArray(image) ? image : [image]) : []
  if (!images.length) return user
  return [
    ...images.map((i) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: i.mediaType, data: i.data } })),
    { type: 'text' as const, text: user },
  ]
}

type CallArgs<T extends z.ZodType> = {
  task: string
  clientId: string
  model: AiModelKey
  system: string
  user: string
  /** Optional image(s) (base64), sent before the text. Used once for the call: never logged or stored. */
  image?: AiImage | AiImage[]
  /** Earlier turns of a chat, sent before `user` (Vibe SEO chat). */
  history?: { role: 'user' | 'assistant'; content: string }[]
  /** Cache the system prompt (big prompts asked several times in a row, like the Vibe SEO chat). */
  cacheSystem?: boolean
  schema: T
  maxTokens: number
  effort?: 'low' | 'medium' | 'high'
}

async function log(row: {
  task: string
  clientId: string
  model: string
  ok: boolean
  error?: string
  usage?: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }
  modelKey: AiModelKey
  ms: number
}): Promise<{ id: string | null; cost: number }> {
  const u = row.usage
  const cost = u ? Number(cachedCostUsd(row.modelKey, { input: u.input_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0, output: u.output_tokens }).toFixed(4)) : 0
  const { data } = await db()
    .from('seo_ai_log')
    .insert({
      client_id: row.clientId,
      task: row.task,
      model: row.model,
      input_tokens: u?.input_tokens ?? 0,
      output_tokens: u?.output_tokens ?? 0,
      cache_read_tokens: u?.cache_read_input_tokens ?? 0,
      cache_write_tokens: u?.cache_creation_input_tokens ?? 0,
      cost_usd: cost,
      ok: row.ok,
      error: row.error?.slice(0, 1000) ?? null,
      duration_ms: Math.round(row.ms),
    })
    .select('id')
    .single()
  return { id: (data as { id: string } | null)?.id ?? null, cost }
}

/** Input tokens for a prompt (free count_tokens call), for the estimate shown before a run. */
export async function countInputTokens(model: AiModelKey, system: string, user: string, image?: AiImage | AiImage[]): Promise<number> {
  const r = await anthropic().messages.countTokens({ model: AI_MODELS[model].id, system, messages: [{ role: 'user', content: userContent(user, image) }] })
  return r.input_tokens
}

/**
 * Runs one structured call and logs it (also when it fails). Returns the parsed output and the log row id.
 * Always streamed: a non-streaming request with a large max_tokens is refused by the SDK ("Streaming is required
 * for operations that may take longer than 10 minutes"). finalMessage() gathers the whole answer, parsed the same way.
 */
export async function callStructured<T extends z.ZodType>(a: CallArgs<T>): Promise<{ data: z.infer<T>; logId: string | null; costUsd: number }> {
  const model = AI_MODELS[a.model].id
  const started = performance.now()
  try {
    const res = await anthropic()
      .messages.stream({
        model,
        max_tokens: a.maxTokens,
        system: a.cacheSystem ? [{ type: 'text', text: a.system, cache_control: { type: 'ephemeral' } }] : a.system,
        messages: [...(a.history ?? []), { role: 'user', content: userContent(a.user, a.image) }],
        output_config: { effort: a.effort ?? 'low', format: zodOutputFormat(a.schema) },
      })
      .finalMessage()
    const ms = performance.now() - started
    if (res.stop_reason === 'refusal') {
      await log({ task: a.task, clientId: a.clientId, model, ok: false, error: 'Declined by Claude (refusal)', usage: res.usage, modelKey: a.model, ms })
      throw new AiCallError('Claude declined this request. Nothing was saved.')
    }
    if (res.stop_reason === 'max_tokens' || !res.parsed_output) {
      await log({ task: a.task, clientId: a.clientId, model, ok: false, error: `No usable answer (${res.stop_reason})`, usage: res.usage, modelKey: a.model, ms })
      throw new AiCallError('Claude’s answer was cut off or unreadable. Nothing was saved; try again.')
    }
    const logged = await log({ task: a.task, clientId: a.clientId, model, ok: true, usage: res.usage, modelKey: a.model, ms })
    return { data: res.parsed_output as z.infer<T>, logId: logged.id, costUsd: logged.cost }
  } catch (err) {
    if (err instanceof AiCallError) throw err
    const ms = performance.now() - started
    const msg =
      err instanceof Anthropic.RateLimitError
        ? 'Rate limited by the Claude API'
        : err instanceof Anthropic.AuthenticationError
          ? 'Claude API key rejected'
          : err instanceof Anthropic.APIError
            ? `Claude API error ${err.status ?? ''}`.trim()
            : err instanceof Error
              ? err.message
              : 'Unknown error'
    await log({ task: a.task, clientId: a.clientId, model, ok: false, error: msg, modelKey: a.model, ms })
    throw new AiCallError(`${msg}. Nothing was saved; try again.`)
  }
}
