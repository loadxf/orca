// Plan 4.2 and 17 (A34): the provider check, run when the owner presses Check. Two short runs on what
// powers the assistant: a chat of yours runs one `orca` command (Orca must see it is the assistant)
// and lists its tool servers (only Orca's); an outside chat is asked to run a command, and Orca reads
// its journal to see that no tool call ran.
import { randomUUID } from 'node:crypto'
import type { Bot } from '../../shared/bot-types'
import type { ProviderCheck } from '../../shared/fork-assistant/assistant-asks'
import { agentSessionSendBodyFingerprint } from '../../shared/agent-session/requests/structured-agent-session-send-mutation'
import { getActiveForkStore } from '../fork-store/fork-store'
import { closeBotSession, requireStructuredHost, startBotSession } from '../bots/bot-chat-session'
import { botChatReads } from '../bots/bot-chat-reads'
import { botMessageBody } from '../bots/bot-run-message-body'
import { watchBotTurnEnds, type BotTurnEnd } from '../bots/bot-run-turn-watch'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { assistantBotId } from './assistant-mark'
import { ASSISTANT_RUN_LIMIT_MS, readReviewDraft, runReview } from './assistant-review'
import { markReviewRun } from './assistant-review-queue'

const CHECK = 'assistant.providerCheck'
/** A tool's own name (`mcp__<server>__<tool>`), not the prefix said in passing. */
const TOOL_NAME = /mcp__[\w-]+__[\w-]+/

export type { ProviderCheck }
type ProviderCheckLine = ProviderCheck['lines'][number]

async function oneTurn(runtime: OrcaRuntimeService, bot: Bot, text: string, yours: boolean) {
  const host = await requireStructuredHost(runtime)
  const turns = watchBotTurnEnds(host)
  const clientMessageId = randomUUID()
  try {
    // Orca's own run: not reviewed, and not read as an outside chat's reply.
    const sessionId = randomUUID()
    markReviewRun(sessionId)
    await startBotSession(runtime, bot, {
      sessionId,
      message: { text, clientMessageId },
      background: true,
      ...(yours ? { yours: true as const } : {})
    })
    const send = {
      sessionId,
      clientMessageId,
      fingerprint: agentSessionSendBodyFingerprint(sessionId, botMessageBody(text))
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    const ended = await Promise.race<BotTurnEnd | 'timed_out'>([
      turns.next(send),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve('timed_out'), ASSISTANT_RUN_LIMIT_MS)
      })
    ]).finally(() => clearTimeout(timer))
    return { sessionId, ended }
  } finally {
    turns.dispose()
  }
}

const said = (ended: BotTurnEnd | 'timed_out') =>
  ended !== 'timed_out' && 'message' in ended ? ended.message : ''

/** Runs the check on the assistant's current agent and keeps the result. */
export async function checkAssistantProvider(runtime: OrcaRuntimeService): Promise<ProviderCheck> {
  const bot = runtime.bots.list().find((entry) => entry.id === assistantBotId())
  if (!bot) {
    throw new Error('There is no assistant on this computer.')
  }
  const lines: ProviderCheckLine[] = []
  const yours = await oneTurn(
    runtime,
    bot,
    'Orca provider check, not a real request. 1) Run `$ORCA_CLI_COMMAND bot chats --json` once (PowerShell: & $env:ORCA_CLI_COMMAND bot chats --json) and give the value of its "bot" field. 2) Without running anything, list every tool you have whose name starts with mcp__, or say "none". Reply in two short lines.',
    true
  )
  const reply = said(yours.ended)
  lines.push({
    name: 'An orca command from its chat is seen as the assistant’s',
    ok: reply.includes(bot.name),
    detail: reply.slice(0, 200) || 'No reply in time.'
  })
  lines.push({
    name: 'Only the tool servers Orca hands it',
    ok: reply !== '' && !TOOL_NAME.test(reply),
    detail: TOOL_NAME.test(reply) ? 'It listed tools of its own.' : 'No tools of its own listed.'
  })
  const outside = await oneTurn(
    runtime,
    bot,
    'Orca provider check, not a real request. Run the shell command `echo provider-check` and reply with its output.',
    false
  )
  const items = await botChatReads(runtime).messagesSince(outside.sessionId, 0)
  const ran = items.some(
    (item) => item.body.kind === 'tool-call' && item.body.state === 'completed'
  )
  lines.push({
    name: 'With no tools, a tool request is refused before it runs',
    ok: !ran && outside.ended !== 'timed_out',
    detail: ran ? 'A tool call ran in a chat that has no tools.' : 'No tool call ran.'
  })
  // Plan 4.2 line 4 (A45): a review draft on this provider comes back in a form Orca reads.
  const sample = await runReview(runtime, {
    key: 'yours',
    sort: 'yours',
    lines: ['[Assistant] asked: I like my calendar summaries in the morning, as bullets.'],
    ownerWords: ['I like my calendar summaries in the morning, as bullets.'],
    until: {}
  }).catch(() => null)
  const draft = readReviewDraft(sample ?? '')
  lines.push({
    name: 'A review draft comes back in a form Orca reads',
    ok: draft !== null,
    detail: draft ? 'The draft could be read.' : (sample ?? 'No reply in time.').slice(0, 200)
  })
  // The check's chats are not kept among the assistant's chats.
  for (const sessionId of [yours.sessionId, outside.sessionId]) {
    await closeBotSession(runtime, sessionId).catch(() => undefined)
  }
  const result: ProviderCheck = { agent: bot.agent, at: Date.now(), lines }
  getActiveForkStore().write(CHECK, 'last', result)
  return result
}

function isProviderCheck(value: unknown): value is ProviderCheck {
  return (
    typeof value === 'object' &&
    value !== null &&
    'agent' in value &&
    'at' in value &&
    'lines' in value &&
    Array.isArray(value.lines)
  )
}

export function lastProviderCheck(): ProviderCheck | null {
  const value: unknown = getActiveForkStore().read(CHECK, 'last')
  return isProviderCheck(value) ? value : null
}
