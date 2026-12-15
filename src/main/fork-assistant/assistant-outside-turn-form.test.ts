import { expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { readOutsideTurnForm } from './assistant-outside-turn-form'

it('reads only the completed turn and never promotes folded mail or the next turn into its draft', async () => {
  const cursor = { epoch: 'epoch', sequence: 4 }
  const message = { messageId: 'request-1', runId: 'run', from: 'another-bot' }
  const opener: AgentJournalRenderItem = {
    itemId: 'opener',
    sequence: 1,
    revision: 1,
    observedAt: 1,
    body: {
      kind: 'message',
      role: 'user',
      blocks: [],
      from: {
        kind: 'agent',
        senders: [],
        orchestration: {
          message: 'mail-notice',
          mailbox: 'assistant-mail',
          dispatchId: null,
          messages: [message]
        }
      }
    }
  }
  const reply = (turnItemId: string, sequence: number, text: string): AgentJournalRenderItem => ({
    itemId: `reply-${sequence}`,
    sequence,
    revision: 1,
    observedAt: 1,
    turnScope: { kind: 'turn', turnItemId },
    body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] }
  })
  const draft = (text: string) => `BEGIN REPLY\n${text}\nEND REPLY`
  const directInput: AgentJournalRenderItem = {
    ...opener,
    itemId: 'direct',
    body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text: 'Draft a reply' }] }
  }
  const read = (messages: AgentJournalRenderItem[], turnOpener = opener) =>
    readOutsideTurnForm(
      {
        turnAttribution: async () => ({
          cursor,
          turnItemId: 'turn-1',
          opener: turnOpener,
          messages,
          stamps: []
        }),
        operationWindow: async () => ({
          complete: false,
          snapshot: {
            sessionId: 'outside-chat',
            cursor: { ...cursor, sequence: 5 },
            submissions: [],
            items: [
              turnOpener,
              reply('turn-1', 4, draft('First answer')),
              reply('turn-2', 5, draft('Other answer'))
            ]
          }
        })
      },
      'turn-1',
      cursor
    )

  await expect(read([opener])).resolves.toMatchObject({
    form: { reply: 'First answer' },
    mail: { id: 'request-1', mailbox: 'assistant-mail' }
  })
  await expect(read([opener, { ...opener, itemId: 'steer' }])).resolves.toMatchObject({
    mail: null
  })
  await expect(read([directInput], directInput)).resolves.toBeNull()
  await expect(read([opener, directInput])).resolves.toBeNull()
  const conversation = { source: 'slack', externalId: 'T1:C1:1712.1:UBOT' } as const
  const stamped: AgentJournalRenderItem = {
    ...directInput,
    body: {
      kind: 'message',
      role: 'user',
      blocks: [],
      origin: 'connector',
      asker: {
        source: 'slack',
        userId: 'U1',
        name: 'Requester',
        role: 'member',
        place: { kind: 'public_channel', id: 'C1' }
      },
      connectorDelivery: { conversation, account: 'account', deliveryId: 'delivery-1' }
    }
  }
  await expect(read([stamped], stamped)).resolves.toMatchObject({
    connector: { conversation, account: 'account', deliveryId: 'delivery-1', openedAt: 1 },
    mail: null
  })
  await expect(read([stamped, opener], stamped)).resolves.toMatchObject({ connector: null })
})
