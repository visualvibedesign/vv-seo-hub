import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation } from '@tanstack/react-query'
import { formatUsd } from '../../lib/aiModels'
import { ApiError, askVibeChat } from '../../lib/api'
import { clientPath } from '../../lib/clientSetup'
import { BTN_LIME } from '../../lib/ui'
import { VIBE_PAGES, type VibeChatAnswer, type VibeChatMessage } from '../../lib/vibeSummary'
import { TypingDots } from '../ui/Loading'

// Vibe SEO page chat (same pattern as HQ's Ask Vibe chat, SEO Hub's own copy). Claude answers from what SEO Hub holds
// for this client; answers link to the page where it can be done. Read only, and the chat lives only in this
// component: a refresh (or another client) starts a new one. Keyed by site id in the page.
type Turn = { role: 'user'; content: string } | { role: 'assistant'; content: string; answer: VibeChatAnswer }

const STARTERS = ['What should I do next?', 'Where are we in Sam’s 10 days?', 'Which keywords don’t have a page yet?', 'What’s missing from the GBP?', 'How are the Google numbers looking?', 'What’s weak in the links?']
const STEPS = ['Reading the client’s data…', 'Writing the answer…']

const errText = (e: unknown) => (e instanceof ApiError ? (e.detail ?? 'Vibe couldn’t answer. Try again.') : 'Couldn’t reach the server.')

export default function VibeChat({ siteId, clientName }: { siteId: string; clientName: string }) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const ask = useMutation({
    mutationFn: (history: VibeChatMessage[]) => askVibeChat(siteId, history),
    onSuccess: (answer) => setTurns((t) => [...t, { role: 'assistant', content: answer.reply, answer }]),
    // Put the question back in the box so Ask retries it in one click (send() replaces the unanswered bubble).
    onError: (_e, history) => setText((t) => t || history[history.length - 1].content),
  })
  // Braces matter: newer browsers return a Promise from scrollIntoView, and an effect must not return one.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [turns.length, ask.isPending])

  const send = (question: string) => {
    const q = question.trim()
    if (!q || ask.isPending) return
    // After a failed answer the last turn is the unanswered question: replace it instead of sending it twice.
    const base = turns.length && turns[turns.length - 1].role === 'user' ? turns.slice(0, -1) : turns
    const next: Turn[] = [...base, { role: 'user', content: q }]
    setTurns(next)
    setText('')
    ask.mutate(next.map((t) => ({ role: t.role, content: t.content })))
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send(text)
  }
  const last = turns[turns.length - 1]

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex min-h-[320px] flex-col gap-4" aria-live="polite">
        {turns.length === 0 && (
          <div className="flex flex-col gap-3">
            <strong className="font-display text-[26px] font-semibold leading-tight">
              Hey! What do you want to know about {clientName}? <span className="text-vv-purple">✦</span>
            </strong>
            <span className="text-sm text-vv-muted">Tap one to try it, or type your own question below.</span>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((s) => (
                <button key={s} type="button" onClick={() => send(s)} className="min-h-10 rounded-full border border-solid border-vv-toggle-line bg-vv-cream px-4 text-sm font-semibold text-vv-ink">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {turns.map((t, i) =>
          t.role === 'user' ? (
            <div key={i} className="max-w-[85%] self-end whitespace-pre-line rounded-[20px] rounded-br-md bg-vv-lavender px-4 py-2.5 text-[15px] text-vv-ink">
              {t.content}
            </div>
          ) : (
            <Answer key={i} siteId={siteId} answer={t.answer} showSuggestions={t === last && !ask.isPending} onAsk={send} />
          ),
        )}
        {ask.isPending && <Thinking />}
        {ask.isError && (
          <p role="alert" className="m-0 text-sm font-semibold text-vv-red">
            {errText(ask.error)}
          </p>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2 border-0 border-t border-solid border-vv-line pt-4">
        <label className="flex min-w-0 flex-[1_1_300px] flex-col">
          <span className="sr-only">Ask a question</span>
          <textarea
            ref={input}
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(text)
              }
            }}
            placeholder="Ask about this client…"
            className="box-border w-full resize-none rounded-2xl border-[1.5px] border-solid border-vv-field-line bg-vv-field px-4 py-3 font-body text-[15px] text-vv-ink"
          />
        </label>
        <button type="submit" disabled={!text.trim() || ask.isPending} className={`${BTN_LIME} disabled:opacity-50`}>
          Ask
        </button>
        {turns.length > 0 && (
          <button
            type="button"
            disabled={ask.isPending}
            onClick={() => {
              setTurns([])
              ask.reset()
              input.current?.focus()
            }}
            className="min-h-[46px] border-0 bg-transparent px-2 text-sm font-semibold text-vv-muted underline"
          >
            Start a new chat
          </button>
        )}
      </form>
    </div>
  )
}

function Answer({ siteId, answer: a, showSuggestions, onAsk }: { siteId: string; answer: VibeChatAnswer; showSuggestions: boolean; onAsk: (q: string) => void }) {
  return (
    <div className="flex max-w-[92%] flex-col gap-2.5 self-start">
      <div className="whitespace-pre-line rounded-[20px] rounded-bl-md bg-vv-cream px-4 py-3 text-[15px] leading-normal text-vv-ink">{a.reply}</div>
      {a.unknownNumbers.length > 0 && (
        <p className="m-0 rounded-xl bg-vv-orange-100 px-3 py-2 text-[13px] text-vv-orange-ink">
          Check these numbers: <strong>{a.unknownNumbers.join(', ')}</strong> {a.unknownNumbers.length === 1 ? 'isn’t' : 'aren’t'} in the client’s data as written (could be rounded or a mistake).
        </p>
      )}
      {a.pages.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-2">
          {a.pages.map((p) => (
            <Link key={p} to={clientPath(siteId, VIBE_PAGES[p].path)} className="flex items-center justify-between gap-2 rounded-2xl border border-solid border-vv-line bg-vv-surface px-3.5 py-2.5 text-sm font-bold text-vv-ink no-underline hover:border-vv-lavender">
              {VIBE_PAGES[p].label} <span className="text-vv-purple-deep">›</span>
            </Link>
          ))}
        </div>
      )}
      <span className="text-[11px] text-vv-muted">{formatUsd(a.costUsd)}</span>
      {showSuggestions && a.suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {a.suggestions.map((s) => (
            <button key={s} type="button" onClick={() => onAsk(s)} className="min-h-9 rounded-full border border-solid border-vv-toggle-line bg-vv-surface px-3.5 text-[13px] font-semibold text-vv-purple-deep">
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Cream bubble with typing dots; the line changes after a few seconds. */
function Thinking() {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const t = window.setTimeout(() => setStep(1), 6000)
    return () => window.clearTimeout(t)
  }, [])
  return (
    <div className="flex items-center gap-2.5 self-start rounded-[20px] rounded-bl-md bg-vv-cream px-4 py-3 text-sm text-vv-body">
      <TypingDots /> {STEPS[step]}
    </div>
  )
}
