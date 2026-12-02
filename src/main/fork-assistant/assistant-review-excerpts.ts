// Plan 9.2 (A42): what the review reads. Orca cuts bounded excerpts of each queued chat since its
// marker (what was asked, what was answered, which commands failed and how) and sorts every turn by
// whose words started it. Everything a run writes takes its sort: the owner's own turns may teach the
// assistant about the owner; other bots', schedules' and strangers' turns only give findings and
// notes; a bot set to share with no bots gets a run, and a file, of its own.
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { nativeChatProseToMarkdown } from '../../shared/native-chat/transcript/row-content/native-chat-prose'
import type { QueuedChat } from './assistant-review-queue'

export type ReviewSort = 'yours' | 'bots' | 'outside' | 'closed'

export type ReviewRun = {
  /** `yours`, `bots`, `outside`, or `closed:<botId>`. */
  key: string
  sort: ReviewSort
  lines: string[]
  /** The owner's own words in this run, which lines for MEMORY.md and USER.md must be covered by. */
  ownerWords: string[]
  /** How far each chat was read. */
  until: Record<string, number>
  /** For a closed bot's run: that bot's name, the only bot it may write about. */
  closedBotName?: string
}

export const EXCERPT_LIMITS = { lineChars: 300, chatLines: 40, runLines: 300 } as const

const clip = (text: string) =>
  text.length > EXCERPT_LIMITS.lineChars ? `${text.slice(0, EXCERPT_LIMITS.lineChars)}…` : text

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

const turnOf = (item: AgentJournalRenderItem) =>
  item.turnScope?.kind === 'turn' ? item.turnScope.turnItemId : item.itemId

/** Whose words started a turn: the owner's, another bot's or a schedule's, or a stranger's. */
function sortOfOpener(item: AgentJournalRenderItem, outsideChat: boolean): ReviewSort {
  if (outsideChat) {
    return 'outside'
  }
  const body = item.body
  const owner = !field(body, 'from') && !field(body, 'origin') && !field(body, 'memorySource')
  return owner ? 'yours' : 'bots'
}

export type ChatForReview = QueuedChat & {
  botName: string
  /** The bot shares with no bots: its turns go in a run of their own. */
  closed: boolean
  /** One of the assistant's outside chats: every turn in it is a stranger's. */
  outside: boolean
  items: readonly AgentJournalRenderItem[]
}

/** One chat's turns since its marker, each line under its turn's sort. */
export function excerptChat(
  chat: ChatForReview
): { sort: ReviewSort; line: string; owner?: string }[] {
  const sorts = new Map<string, ReviewSort>()
  const out: { sort: ReviewSort; line: string; owner?: string }[] = []
  for (const item of chat.items) {
    if (item.observedAt <= chat.since) {
      continue
    }
    const body = item.body
    const turn = turnOf(item)
    if (body.kind === 'message' && body.role === 'user' && !sorts.has(turn)) {
      sorts.set(turn, chat.closed ? 'closed' : sortOfOpener(item, chat.outside))
    }
    const sort = sorts.get(turn) ?? (chat.closed ? 'closed' : chat.outside ? 'outside' : 'bots')
    if (body.kind === 'message') {
      const text = nativeChatProseToMarkdown(body.blocks).replace(/\s+/g, ' ').trim()
      if (text) {
        const who = body.role === 'user' ? 'asked' : `${chat.botName} answered`
        out.push({
          sort,
          line: clip(`[${chat.botName}] ${who}: ${text}`),
          ...(body.role === 'user' && sort === 'yours' ? { owner: text } : {})
        })
      }
    } else if (body.kind === 'tool-call' && body.state === 'failed') {
      const exit = field(body, 'exitCode')
      out.push({
        sort,
        line: clip(
          `[${chat.botName}] command ${body.name} failed${typeof exit === 'number' ? ` (exit ${exit})` : ''}`
        )
      })
    }
  }
  return out.slice(-EXCERPT_LIMITS.chatLines)
}

/** The review's runs, one per sort and one per closed bot, each bounded. */
export function reviewRuns(chats: readonly ChatForReview[]): ReviewRun[] {
  const runs = new Map<string, ReviewRun>()
  for (const chat of chats) {
    for (const { sort, line, owner } of excerptChat(chat)) {
      const key = sort === 'closed' ? `closed:${chat.botId}` : sort
      const run = runs.get(key) ?? {
        key,
        sort,
        lines: [],
        ownerWords: [],
        until: {},
        ...(sort === 'closed' ? { closedBotName: chat.botName } : {})
      }
      if (run.lines.length < EXCERPT_LIMITS.runLines) {
        run.lines.push(line)
        if (owner) {
          run.ownerWords.push(owner)
        }
      }
      run.until[chat.sessionId] = chat.lastTurnAt
      runs.set(key, run)
    }
  }
  return [...runs.values()]
}
