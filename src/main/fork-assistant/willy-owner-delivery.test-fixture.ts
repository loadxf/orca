import { randomUUID } from 'node:crypto'
import { expect, vi } from 'vitest'
import { parseOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { agentJournalSubmissionKey } from '../../shared/agent-session/journal/agent-session-journal-item-key'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { botItemOwnerOfMail } from '../bots/bot-item-owner-admission'
import { publishCodexTurnLifecycle } from '../codex/structured/journal/codex-structured-journal-translation-turns'
import { BotItemsStore } from '../bots/bot-items-store'
import type { BotItemsRemote } from '../bots/bot-items-ops'
import { forkCallerTokens } from '../fork-bots/fork-caller-tokens'
import { installForkSessionBots } from '../fork-bots/fork-session-bot'
import { readHostedRunningTurn } from '../fork-bots/fork-chat-running-turn'
import { setStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { StructuredAgentSessionEventSink } from '../native-chat/agent-session-wire/journal-ingress/structured-agent-session-event-sink'
import { hostTestAttachParams } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-host-test-data.test-fixture'
import {
  createQueuedMessageTestRig,
  QUEUED_RIG_CALLER,
  type QueuedMessageTestRig
} from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture'
import { eventually } from '../native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig-provider.test-fixture'
import { OrchestrationStructuredMailboxPointerDelivery } from '../runtime/orchestration/mailbox/structured-pointer/structured-mailbox-pointer-delivery'
import type { AgentSessionRecordStore } from '../runtime/agent-session/records/agent-session-record-store'
import { createStructuredMailboxPointerHost } from '../runtime/orchestration/mailbox/structured-pointer/structured-mailbox-pointer-host'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { botItemMailId, sendBotItemMail } from '../runtime/rpc/methods/bots-items-mail'
import { bindAssistantProviderLaunch } from './assistant-owner-input'
import { WILLY_BOT_ID } from './willy-owner-identity'
import { markAssistant } from './assistant-mark'
import {
  db,
  FOREMAN,
  foreman,
  profile,
  runtime,
  sendMessage,
  store,
  tokens,
  WILLY,
  willy
} from './assistant-owner-chat-rpc.test-fixture'
import { rendererCall } from './willy-owner-rpc-ingress.test-fixture'

export const assistant = { ...willy, id: WILLY_BOT_ID, agent: 'codex' as const }
export const recipient = {
  ...foreman,
  id: 'c6dd104d-0453-41b5-bca3-6b187e401e68',
  agent: 'codex' as const
}
export const CODER = testOrcaSessionId('coder-ungranted')
const coder = {
  ...recipient,
  id: 'f8c306d2-fb2e-474c-8e04-6de0a39caaf4',
  name: 'Coder',
  chatSessionId: CODER,
  folderWorkspaceId: 'coder-fixture'
}

const location = (bot: { folderWorkspaceId: string }) => ({
  workspaceId: folderWorkspaceKey(bot.folderWorkspaceId),
  workspaceKind: 'folder' as const,
  executionHostId: 'local' as const,
  wslDistro: null
})

export async function scenario() {
  markAssistant(store, assistant.id)
  const bots = [assistant, recipient, coder]
  vi.mocked(runtime.bots.list).mockReturnValue(bots)
  vi.mocked(profile.getBots).mockReturnValue(bots)
  for (const [sessionId, bot] of [
    [WILLY, assistant],
    [FOREMAN, recipient],
    [CODER, coder]
  ] as const) {
    forkCallerTokens.revokeSession(sessionId)
    tokens.set(sessionId, forkCallerTokens.mint({ botId: bot.id, sessionId, agent: false }))
  }
  let records: AgentSessionRecordStore
  const providers = new Map<string, StructuredAgentSessionEventSink>()
  const lane = new OrchestrationStructuredMailboxPointerDelivery({
    getDb: () => db,
    getMessageWaiters: () => undefined,
    resolveStructuredTarget: (mailbox) => {
      const sessionId = parseOrcaSessionAddress(mailbox)
      return sessionId ? { sessionId, dispatchId: null } : null
    },
    getCliCommand: () => 'orca',
    itemOwner: botItemOwnerOfMail(() => bots),
    senderSnapshot: () => ({ name: 'Local bot', agent: null }),
    host: createStructuredMailboxPointerHost()
  })
  const rig: QueuedMessageTestRig = await createQueuedMessageTestRig({
    sessionId: WILLY,
    now: Date.now,
    location: location(assistant),
    attach: {
      envelope: {
        sessionId: WILLY,
        clientOperationId: mintAgentSessionOperationId(Date.now()),
        expectedRuntimeFence: null,
        payloadFingerprint: ''
      }
    },
    restartable: true,
    onAcquire: ({ identity, spawnToken, events }) => {
      if (events) {
        providers.set(identity.sessionId, events)
      }
      const record = records.requireWritableRecord(identity.sessionId)
      bindAssistantProviderLaunch(record, spawnToken)
      const token = forkCallerTokens.envFor(identity.sessionId)[FORK_CALLER_TOKEN_ENV]
      if (token) {
        tokens.set(identity.sessionId, token)
      }
    },
    hostDeps: (value) => {
      records = value
      installForkSessionBots({
        bots: () => bots,
        db: () => db,
        records: () => ({
          getRecord: (id) => records.getConversation(id),
          listRecords: () => records.listConversations()
        })
      })
      return {
        mintSpawnToken: randomUUID,
        queuedAgentMessageOwed: (sessionId, from) => lane.owedNow(sessionId, from, db)
      }
    }
  })
  setStructuredAgentSessionHost(rig.host)
  const attached = await rig.host.attach(
    QUEUED_RIG_CALLER,
    hostTestAttachParams(null, {
      location: location(recipient),
      envelope: {
        sessionId: FOREMAN,
        clientOperationId: mintAgentSessionOperationId(Date.now()),
        expectedRuntimeFence: null,
        payloadFingerprint: ''
      }
    })
  )
  expect(attached, JSON.stringify(attached)).toMatchObject({ ok: true })
  rig.dispatch.mockImplementation(async ({ sessionId, clientMessageId, admitFreshInput }) => {
    if (!admitFreshInput) {
      throw new Error('The synthetic provider did not receive the host admission hook.')
    }
    const admission = await admitFreshInput(() => ({ kind: 'sent', response: Promise.resolve() }))
    if (admission.kind !== 'sent') {
      throw new Error(`The synthetic provider input was ${admission.kind}.`)
    }
    const sink = providers.get(sessionId)
    const threadId = rig.store.requireWritableRecord(sessionId).providerHandleChain.at(-1)
      ?.handle.nativeId
    if (!sink || !threadId) {
      throw new Error('The synthetic provider did not acquire its journal sink and thread.')
    }
    publishCodexTurnLifecycle({
      sink,
      primaryThreadId: threadId,
      sessionId,
      threadId,
      turnId: clientMessageId,
      state: 'running',
      startedAt: Date.now(),
      userItemId: agentJournalSubmissionKey(clientMessageId)
    })
    return {
      state: 'accepted',
      providerIdentity: {
        provider: 'codex',
        threadId,
        turnId: clientMessageId,
        ordinal: 0
      }
    }
  })
  const delivered = async (session: string, mailbox: string) => {
    expect(lane.deliverForHandle(mailbox)).toBe(true)
    await eventually(async () =>
      expect((await readHostedRunningTurn(rig.host, session))?.messages).toHaveLength(1)
    )
  }
  const finishWillyTurn = async (turnId: string) => {
    const threadId = rig.store.requireWritableRecord(WILLY).providerHandleChain.at(-1)!
      .handle.nativeId
    publishCodexTurnLifecycle({
      sink: providers.get(WILLY)!,
      primaryThreadId: threadId,
      sessionId: WILLY,
      threadId,
      turnId,
      userItemId: agentJournalSubmissionKey(turnId),
      state: 'completed',
      outcome: 'success',
      completedAt: Date.now()
    })
    await rig.host.flushStreamedEvents(WILLY)
  }
  return { rig, delivered, finishWillyTurn }
}

export async function comment() {
  const items = BotItemsStore.open(':memory:')
  try {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the real item RPC calls the same methods as the synthetic local store.
    vi.spyOn(runtime.botItems, 'store').mockReturnValue(items as unknown as BotItemsRemote)
    vi.spyOn(runtime.botItems, 'sendOwedMail').mockResolvedValue()
    vi.spyOn(runtime.botItems, 'changed').mockImplementation(() => {})
    const { uid } = items.add(
      {
        ownerBotId: WILLY_BOT_ID,
        chatId: WILLY,
        source: { kind: 'home', title: null },
        title: 'Owner delivery',
        status: 'working',
        links: []
      },
      { kind: 'bot', botId: WILLY_BOT_ID, chatId: WILLY }
    )
    expect(
      await rendererCall(
        'bots.items.owner.comment',
        { item: uid, text: 'Delegate this task.', requestId: 'comment-proof' },
        true
      )
    ).toMatchObject({ ok: true })
    const mail = items
      .owedMail(0)
      .mails.find(({ changes }) => changes.some(({ event }) => event.kind === 'commented'))
    const event = mail?.changes.find(({ event }) => event.kind === 'commented')?.event
    if (!mail || !event) {
      throw new Error('The committed owner comment did not produce mail.')
    }
    expect(await sendBotItemMail(runtime, mail)).toBe(true)
    const stored = db.getMessageById(botItemMailId(mail.id))
    if (!stored) {
      throw new Error('The Orca mailbox did not record the owner comment.')
    }
    return { mailbox: stored.to_handle, root: `item:${uid}:${event.id}` }
  } finally {
    items.dispose()
  }
}

export async function ownerChat(rig: QueuedMessageTestRig, verified = true, composer = verified) {
  const id = await sendOwnerChat(rig, { verified, composer })
  await waitForOwnerChat(rig, id)
  return `chat:${WILLY}:${id}`
}

export async function sendOwnerChat(
  rig: QueuedMessageTestRig,
  {
    verified = true,
    composer = verified,
    words
  }: { verified?: boolean; composer?: boolean; words?: string } = {}
) {
  const message = sendMessage(
    WILLY,
    false,
    rig.store.requireWritableRecord(WILLY).lease.runtimeFence,
    mintAgentSessionOperationId(Date.now()),
    words
  )
  expect(await rendererCall('agentSession.send', message, verified, composer)).toMatchObject({
    ok: true,
    result: { ok: true }
  })
  return message.envelope.clientOperationId
}

export async function waitForOwnerChat(rig: QueuedMessageTestRig, id: string) {
  await eventually(async () => {
    const running = await readHostedRunningTurn(rig.host, WILLY)
    expect(running?.messages.map(({ itemId }) => itemId)).toEqual([agentJournalSubmissionKey(id)])
  })
}
