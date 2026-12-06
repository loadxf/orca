import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { BOT_AGENTS, type BotAgent } from '../bots/bot-record-schemas'
import { BotLaunchSchema } from '../bots/bot-launch'

/** What tapping Resolve sends to a chat whose latest run stopped or failed. */
export const FORK_RESOLVE_PROMPT =
  'Your last run stopped or failed before it finished. Find out what went wrong, fix it, and finish what was asked.'

export const ForkSwitchChatModelParams = lazyZodSchema(() =>
  z.object({
    sessionId: z.string().min(8).max(128),
    agent: z.enum(BOT_AGENTS).optional(),
    launch: BotLaunchSchema.optional(),
    /** Optional natural-language target (e.g. "neon", "opus", "codex") resolved on the host. */
    query: z.string().min(1).max(120).optional()
  })
)

export type ForkSwitchChatModelResult =
  | {
      kind: 'in-place'
      sessionId: string
      workspaceId: string
      agent: BotAgent
      model?: string
      label: string
    }
  | {
      kind: 'switched'
      sessionId: string
      previousSessionId: string
      workspaceId: string
      agent: BotAgent
      model?: string
      label: string
    }
  | {
      kind: 'unmatched'
    }

export const ForkHandoffChatParams = lazyZodSchema(() =>
  z.object({
    sessionId: z.string().min(8).max(128),
    targetBotId: z.string().min(1).max(128).optional(),
    targetBotName: z.string().min(1).max(128).optional(),
    note: z.string().max(4000).optional()
  })
)

export type ForkHandoffChatResult =
  | {
      kind: 'handed-off'
      sessionId: string
      botId: string
      botName: string
      folderWorkspaceId: string
    }
  | {
      kind: 'unmatched'
    }

export const ForkFinishChatParams = lazyZodSchema(() =>
  z.object({
    sessionId: z.string().min(8).max(128)
  })
)

export type ForkFinishChatResult =
  | {
      outcome: 'still-open'
      sessionId: string
      items: string[]
      reply: string
    }
  | {
      outcome: 'archived'
      sessionId: string
    }

export const ForkUnarchiveChatParams = lazyZodSchema(() =>
  z.object({
    sessionId: z.string().min(8).max(128)
  })
)

export type ForkUnarchiveChatResult = {
  sessionId: string
  archived: false
}

export const FINISH_COMPLETE_SENTINEL = 'ALL_COMPLETE'

export const FINISH_REVIEW_PROMPT = [
  'Review ONLY this chat conversation history.',
  'Compare everything requested in this chat against what has actually been completed in this chat, and check for any open issues or unresolved items strictly within this chat (do NOT include items from other chats or unrelated issues in the session or repository).',
  'If you have memory files (such as MEMORY.md or memory notes), ensure your memory is up to date with any important outcomes or decisions from this chat.',
  'Then respond using STRICTLY one of these two formats and nothing else:',
  '1) If ANY item from this chat is still open or pending, reply ONLY with the heading "Still Open" on the first line followed by one bullet item per line ("- <item>"). No intro, no explanation, no extra text or details.',
  `2) If NOTHING from this chat is still open, reply ONLY with the single token: ${FINISH_COMPLETE_SENTINEL}`
].join('\n')

/** How the review's own turn ended, as Orca watched it: its outcome and words, or why it has none. */
export type FinishReviewTurnEnd =
  | 'timed_out'
  | { unavailable: string }
  | { outcome: string; message: string }

/** Only the review turn's own clean, non-empty answer counts; anything else must archive nothing. */
export function finishReviewReplyOf(ended: FinishReviewTurnEnd): string {
  if (ended === 'timed_out') {
    throw new Error('finish_timeout: the chat took too long to complete its Finalize review.')
  }
  if ('unavailable' in ended) {
    throw new Error('finish_review_failed: Orca couldn’t read the Finalize review’s answer.')
  }
  if (ended.outcome === 'cancellation' || ended.outcome === 'superseded') {
    throw new Error('finish_stopped: the Finalize review was stopped before it answered.')
  }
  if (ended.outcome !== 'success') {
    throw new Error('finish_review_failed: the Finalize review did not complete cleanly.')
  }
  const reply = ended.message.trim()
  if (!reply) {
    throw new Error('finish_review_failed: the chat gave no answer to the Finalize review.')
  }
  return reply
}

export type FinishReviewVerdict =
  | { outcome: 'still-open'; items: string[] }
  | { outcome: 'complete' }

export function parseFinishReviewReply(raw: string): FinishReviewVerdict {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { outcome: 'complete' }
  }
  const normalized = trimmed.replace(/^`+|`+$/g, '').trim()
  if (normalized === FINISH_COMPLETE_SENTINEL || /^all_complete\b/i.test(normalized)) {
    return { outcome: 'complete' }
  }
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const headingIndex = lines.findIndex((line) => /^#*\s*still\s+open\s*:?$/i.test(line))
  const itemLines = headingIndex !== -1 ? lines.slice(headingIndex + 1) : lines
  const items = itemLines
    .map((line) => line.replace(/^(?:[-*\u2022]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 0 && !/^none\.?$/i.test(line))
  if (
    items.length === 0 &&
    headingIndex === -1 &&
    /^nothing\s+(?:is\s+)?(?:still\s+)?open/i.test(trimmed)
  ) {
    return { outcome: 'complete' }
  }
  return items.length > 0 ? { outcome: 'still-open', items } : { outcome: 'complete' }
}
