// The records a chat went on from (fork-chat-continuation): their rows for the chat view, and the
// conversation up to a message as the context a new record's first turn carries.
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { NativeChatMessage } from '../../shared/native-chat/native-chat-types'
import { projectStructuredAgentSessionMessages } from '../../shared/agent-session/view/structured-agent-session-message-projection'
import { createStructuredQuestionProjection } from '../../shared/native-chat/transcript/messages/structured-agent-question-projection'
import { projectStructuredOrcaCardItem } from '../../shared/structured-automation-saved-projection'
import { buildAgentSessionHandoffContext } from '../../shared/native-chat/transcript/agent-session-handoff-context'
import { buildAgentSessionContinuationPrompt } from '../../shared/agent-session/conversation-context/agent-session-continuation'
import { isTuiAgent } from '../../shared/agent-launch/catalog/tui-agent-config'
import {
  EARLIER_CHAT_ROW_PREFIX,
  type ForkChatEarlier
} from '../../shared/fork-bots/fork-chat-earlier'
import { requireStructuredHost } from '../bots/bot-chat-session'
import { projectSavedChatContextItems } from '../native-chat/conversation-context/agent-session-saved-prompt-text'
import { getActiveForkStore } from '../fork-store/fork-store'
import { readChatChain, type ChatContinuation } from './fork-chat-continuation'

/** How many earlier rows a client gets. */
const MAX_EARLIER_ROWS = 400

type Host = Awaited<ReturnType<typeof requireStructuredHost>>

const displayed = createStructuredQuestionProjection(projectStructuredOrcaCardItem).messages

/** A record's rows in journal order, and its sends; before `cut` when one is named. */
export async function readRecordItems(host: Host, sessionId: string, cut?: string) {
  const reads = await host.journalReads(sessionId)
  const context = await reads.continuationContext()
  const at = cut ? context.items.findIndex((item) => item.itemId === cut) : -1
  return {
    items: at === -1 ? context.items : context.items.slice(0, at),
    submissions: context.submissions
  }
}

/** Each record of the chat, oldest first, with what it shows: an earlier one up to where the chat
 *  went on from it, this one up to `cut`. A record whose journal is gone gives nothing. */
async function chatRecordsItems(host: Host, sessionId: string, own: { cut?: string } | null) {
  const { links } = readChatChain(getActiveForkStore(), sessionId)
  const records = [
    ...links.map((link) => ({ id: link.from, cut: link.cut, link })),
    ...(own ? [{ id: sessionId, cut: own.cut, link: null }] : [])
  ]
  return Promise.all(
    records.map(async (record) => ({
      ...record,
      read: await readRecordItems(host, record.id, record.cut).catch((error: unknown) => {
        console.warn('[fork-bots] could not read a record of a chat', record.id, error)
        return null
      })
    }))
  )
}

/** The whole chat so far as a new record's first turn carries it: every record's saved context up
 *  to `cut`, bounded as hand-off bounds it, with this record's saved transcript when there is one. */
export async function chatContextPrompt(
  host: Host,
  record: { sessionId: string; provider: string },
  options: { title: string | null; cut?: string; closing?: string; transcriptPath?: string | null }
): Promise<string> {
  const records = await chatRecordsItems(host, record.sessionId, { cut: options.cut })
  const messages = records.flatMap(({ read }) =>
    read
      ? projectStructuredAgentSessionMessages(
          read.items,
          [],
          read.submissions,
          projectSavedChatContextItems
        )
      : []
  )
  const transcriptPath = options.transcriptPath ?? null
  const prompt = buildAgentSessionContinuationPrompt(
    {
      sourceKind: 'chat',
      sourceAgent: isTuiAgent(record.provider) ? record.provider : null,
      sourceTitle: options.title,
      capturedText: buildAgentSessionHandoffContext(messages),
      transcriptPath
    },
    transcriptPath ? 'full' : 'focused',
    options.closing
  )
  const note = prompt ? await earlierTranscriptsNote(host, records) : null
  if (!prompt || !note) {
    return prompt ?? ''
  }
  // Ahead of the closing ask, which stays the prompt's last words.
  const closing = options.closing ?? null
  return closing && prompt.endsWith(closing)
    ? `${prompt.slice(0, -closing.length)}${note}\n\n${closing}`
    : `${prompt}\n\n${note}`
}

/** Where each earlier record's whole saved transcript is, oldest first; a record the chat went back
 *  within is left out, since its file runs past the message it went back to. */
async function earlierTranscriptsNote(
  host: Host,
  records: Awaited<ReturnType<typeof chatRecordsItems>>
): Promise<string | null> {
  const paths: string[] = []
  for (const { id, link } of records) {
    const location = link && !link.cut ? host.deps.store.getConversation(id)?.location : undefined
    const path = location
      ? await chatTranscriptPath(host, { sessionId: id, location }).catch(() => null)
      : null
    if (path) {
      paths.push(path)
    }
  }
  return paths.length > 0
    ? [
        'Earlier parts of this chat, on other agents, are saved in full at these paths, oldest first:',
        ...paths.map((path) => `- ${path}`)
      ].join('\n')
    : null
}

/** This record's whole saved transcript as a file the new agent can read; null when it has none. */
export async function chatTranscriptPath(
  host: Host,
  record: { sessionId: string; location: { workspaceId: string } }
): Promise<string | null> {
  const reads = await host.journalReads(record.sessionId)
  const exported = await host.continuationContext({
    sessionId: record.sessionId,
    workspaceId: record.location.workspaceId,
    expectedCursor: (await reads.continuationContext()).cursor
  })
  return exported.status === 'current' ? (exported.transcriptPath ?? null) : null
}

/** The divider where the chat went on with another agent; a link written before it was drawn from
 *  the new record's own first turn, and a step back draws none. */
function dividerRow(link: ChatContinuation): NativeChatMessage[] {
  return link.switched
    ? [
        {
          id: 'switch',
          role: 'user',
          blocks: [],
          timestamp: link.at,
          source: 'transcript',
          orcaNotice: 'took-over',
          tookOver: { workspace: '', continued: link.switched }
        }
      ]
    : []
}

/** A record's rows renamed for it (journals reuse fixed ids), placed ahead of the current record's. */
function asEarlierRows(rows: readonly { record: string; row: NativeChatMessage }[]) {
  return rows.map(({ record, row: { foldedJournalPosition: _folded, ...row } }, index) => ({
    ...row,
    id: `${EARLIER_CHAT_ROW_PREFIX}${record}:${row.id}`,
    journalPosition: { sequence: index - rows.length, index: 0 }
  }))
}

export async function readChatEarlier(
  runtime: OrcaRuntimeService,
  sessionId: string
): Promise<ForkChatEarlier> {
  if (readChatChain(getActiveForkStore(), sessionId).links.length === 0) {
    return { messages: [] }
  }
  const records = await chatRecordsItems(await requireStructuredHost(runtime), sessionId, null)
  const rows = records.flatMap(({ id, read, link }) =>
    [
      ...(read
        ? projectStructuredAgentSessionMessages(read.items, [], read.submissions, displayed)
        : []),
      ...(link ? dividerRow(link) : [])
    ].map((row) => ({ record: id, row }))
  )
  return { messages: asEarlierRows(rows.slice(-MAX_EARLIER_ROWS)) }
}
