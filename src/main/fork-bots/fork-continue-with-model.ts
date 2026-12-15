// "Continue with another model" (plan 5.7, decision 21). Orca pins a chat record to its provider (its
// provider handles, account home and tab all name one agent), so the switch cannot rewrite the record
// in place. The chat goes on in a new record that takes the old one's place: its name, project filing,
// whom it acts for, the bot's Chat pointer, the Runs it coordinates and its queued messages move over.
// The new record runs no turn of its own: the saved chat rides the owner's next message as context,
// and the chat view shows the old record's messages above a divider. The old chat closes with its
// history kept. A chat still working on a task it was given is not switched: that task is bound to its
// record. The new record exists before the old chat stops, and a failed step puts everything back, so
// a switch that fails leaves the old chat in place (stopped, as a closed chat is).
import { randomUUID } from 'node:crypto'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import type { Bot } from '../../shared/bot-types'
import type { BotLaunch } from '../../shared/bots/bot-launch'
import { botLaunchSeedOptions } from '../../shared/bots/bot-launch'
import { botOnSetup } from '../../shared/bots/bot-agent-setup'
import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import {
  AGENT_CHAT_PERMISSION_MODE_OPTION_ID,
  newChatPermissionMode
} from '../../shared/agent-launch/permissions/agent-chat-permission-mode'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import type {
  ForkContinueWithModelLimit,
  ForkContinueWithModelResult
} from '../../shared/fork-bots/fork-continue-with-model'
import { requireStructuredHost, startBotSession, closeBotSession } from '../bots/bot-chat-session'
import { underBotChatLock } from '../bots/bot-chat-lock'
import { carryQueuedMessages } from '../bots/bot-chat-queued-carry'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { createStructuredAgentSessionForWorktree } from '../runtime/rpc/methods/structured-sessions/creation/structured-agent-session-create'
import { supportedStructuredSeedOptions } from '../runtime/agent-session/installation/structured-agent-runtime-metadata'
import { agentSessionRecordShownName } from '../runtime/agent-session/records/agent-session-record-shown-name'
import { readBotChatProject, setBotChatProject, type ProjectCatalog } from './bot-chat-projects'
import { forkBotOfSession } from './fork-session-bot'
import { getActiveForkStore } from '../fork-store/fork-store'
import {
  dropChatContinuation,
  MAX_CHAT_RECORDS,
  readChatChain,
  recordChatContinuation,
  recordChatSeed
} from './fork-chat-continuation'
import { chatContextPrompt, chatTranscriptPath } from './fork-chat-earlier'
import { CHAT_SEED_CLOSING } from '../../shared/fork-bots/fork-chat-seed'
import { carrySessionGrant, forkSessionGrantAtLaunch, retireChatGrant } from './fork-session-grants'
import { deleteOrcaChat } from '../native-chat/chat-deletion/orca-chat-delete'
import { handOverCoordinatorChatRuns } from '../runtime/orchestration/db/runs/run-coordinator-handover'
import { retireChatRuns } from '../runtime/orchestration/db/runs/retired-coordinator-runs'
import { isOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { assertForkSwitchFenceable, forkSwitchKeepsClaude } from './fork-fenceable-agents'
import { assertForkOwner } from './fork-owner-only'
import { assertWillyAuthorityCurrent } from '../fork-assistant/willy-owner-authority'
import type { ForkCaller } from './fork-caller'
import { recordedAssistantChatKind } from '../fork-assistant/assistant-chat-kind'

export const FORK_CHAT_NOT_SWITCHABLE = 'fork_chat_not_switchable'

export type ForkContinueRequest = {
  sessionId: string
  agent: Bot['agent']
  launch?: BotLaunch
  /** The chat so far, riding the new record's first turn; built from every record when absent. */
  prompt?: string
  /** The message the chat goes back to: the new record continues from just before it. */
  cut?: string
  /** Whether the old chat's queued messages follow it; true unless named. */
  carryQueued?: boolean
}

type Deps = { runtime: OrcaRuntimeService; catalog: ProjectCatalog }

const CALLER_KEY = 'fork:continue-with-model'

function refuse(why: string): never {
  throw new Error(`${FORK_CHAT_NOT_SWITCHABLE}: ${why}`)
}

/** The chat as the switch finds it: on this computer, and with its bot, if it works for one. */
export async function readSwitchableChat(runtime: OrcaRuntimeService, sessionId: string) {
  const host = await requireStructuredHost(runtime)
  const record = host.deps.store.getConversation(sessionId)
  if (!record) {
    refuse('that chat is gone.')
  }
  if (
    record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID ||
    record.location.wslDistro !== null
  ) {
    refuse('only a chat on this computer can continue with another model.')
  }
  const owner = forkBotOfSession(sessionId)
  const bot = owner ? (runtime.bots.list().find((entry) => entry.id === owner.botId) ?? null) : null
  return { host, record, owner: owner && bot ? { ...owner, bot } : null }
}

/** The new record, at rest: a bot's own chat starts as the bot on the picked agent; any other chat
 *  starts in the same workspace on the picked agent and model. */
async function startContinuation(
  runtime: OrcaRuntimeService,
  record: Pick<AgentSessionRecord, 'sessionId' | 'location' | 'permissionMode'>,
  bot: Bot | null,
  request: ForkContinueRequest,
  sessionId: string
): Promise<void> {
  if (bot) {
    const actsFor = runtime.getOrchestrationDb().getBotConversationActsFor(record.sessionId)
    const setup = { agent: request.agent, ...(request.launch ? { launch: request.launch } : {}) }
    await startBotSession(runtime, botOnSetup(bot, setup), {
      sessionId,
      ...(actsFor ? { actsFor } : {}),
      // The assistant's chat keeps its kind on another model.
      ...(recordedAssistantChatKind(record.sessionId) === 'yours' ? { yours: true as const } : {})
    })
    return
  }
  // An agent's chat keeps its permission where the new agent offers it, so a worker can still act.
  const permissionMode = newChatPermissionMode(request.agent, record.permissionMode)
  const launch = supportedStructuredSeedOptions(
    request.agent,
    botLaunchSeedOptions(request.launch) ?? {}
  )
  const options: Record<string, string> = {
    ...launch,
    ...(permissionMode ? { [AGENT_CHAT_PERMISSION_MODE_OPTION_ID]: permissionMode } : {})
  }
  const created = await createStructuredAgentSessionForWorktree({
    runtime,
    ensureHost: () => requireStructuredHost(runtime),
    caller: { callerKey: CALLER_KEY },
    envelope: {
      sessionId,
      clientOperationId: mintAgentSessionOperationId(Date.now()),
      expectedRuntimeFence: null,
      payloadFingerprint: ''
    },
    worktree: `id:${record.location.workspaceId}`,
    agent: request.agent,
    ...(launch.model ? { optionsMode: 'replace-model-selection' as const } : {}),
    ...(Object.keys(options).length ? { options } : {}),
    atRest: true,
    activate: true
  })
  if (!created.ok) {
    refuse(created.refusal.message ?? 'the new agent could not start.')
  }
}

/** A continuation record that never took the chat's place goes, with everything noted for it. */
async function discardContinuation(runtime: OrcaRuntimeService, sessionId: string): Promise<void> {
  retireChatGrant(sessionId)
  dropChatContinuation(getActiveForkStore(), sessionId)
  const deleted = await deleteOrcaChat(runtime, sessionId)
  if (deleted.outcome === 'refused' && deleted.reason !== 'not-found') {
    console.warn('[fork-bots] a failed model switch left its new chat behind', sessionId, deleted)
  }
}

/** The Runs the old chat coordinates go to the new one, so its workers' later reports, asks and
 *  unread mail reach the chat that goes on (as a closed room member's go to Home Chat). */
function handOverChatRuns(runtime: OrcaRuntimeService, from: string, to: string): void {
  try {
    if (isOrcaSessionId(from) && isOrcaSessionId(to)) {
      handOverCoordinatorChatRuns(runtime.getOrchestrationDb(), from, to)
      return
    }
  } catch (error) {
    console.warn('[fork-bots] could not hand a switched chat its Runs; they are retired', error)
  }
  retireChatRuns(runtime, from)
}

/** One step of undoing a failed switch; its own failure is logged, never thrown over the switch's. */
async function undoStep(step: () => unknown): Promise<void> {
  try {
    await step()
  } catch (error) {
    console.warn('[fork-bots] a failed switch could not undo a step', error)
  }
}

/** The owner's switch: the chat continues on `request.agent` in a record that takes its place. */
export async function continueChatWithModel(
  { runtime, catalog }: Deps,
  caller: ForkCaller,
  request: ForkContinueRequest
): Promise<ForkContinueWithModelResult> {
  assertForkOwner(caller, 'which agent a chat continues on')
  const { host, record, owner } = await readSwitchableChat(runtime, request.sessionId)
  const store = getActiveForkStore()
  // The bot's rules, plugin switches and fence ride the new record's launch; a provider that cannot
  // be fenced is refused for a restricted bot before anything changes (plan 5.7, decision 27).
  assertForkSwitchFenceable(store, owner, request.agent)
  // Its task is bound to this record's process, so a report from the new record would reach no one.
  if (host.deps.hasOpenDispatch?.(record)) {
    refuse(
      'this agent still has a task open, and its report must come from this chat. Let it finish or stop the task first.'
    )
  }
  const name = agentSessionRecordShownName(host.deps.store, record)
  const filing = readBotChatProject(catalog, record.sessionId)
  const grant = forkSessionGrantAtLaunch(store, record.sessionId, createChatOrcaSessionIdResolver())
  const ownBot = owner && !owner.agent ? owner.bot : null
  const chain = readChatChain(store, record.sessionId)
  if (!chain.whole || chain.links.length >= MAX_CHAT_RECORDS - 1) {
    refuse('this chat has changed models too many times. Start a new chat.')
  }
  const seed =
    request.prompt ??
    (await chatContextPrompt(host, record, {
      title: name ?? null,
      closing: CHAT_SEED_CLOSING,
      transcriptPath: await chatTranscriptPath(host, record)
    }))
  const sessionId = randomUUID()
  assertWillyAuthorityCurrent(caller)
  // Made at rest while the old chat still runs: an agent that cannot take a chat changes nothing.
  await startContinuation(runtime, record, ownBot, request, sessionId).catch(async (error) => {
    await discardContinuation(runtime, sessionId)
    throw error
  })
  const switchChat = async (): Promise<void> => {
    try {
      assertWillyAuthorityCurrent(caller)
    } catch (error) {
      await discardContinuation(runtime, sessionId)
      throw error
    }
    // Stopped before the new one runs, so the two never work at once.
    const closed = await closeBotSession(runtime, record.sessionId)
    if (!closed.stopped) {
      await discardContinuation(runtime, sessionId)
      refuse(closed.reason ?? 'the chat could not be stopped.')
    }
    // Read under the lock: the bot's Chat as it is now, not as it was before the start.
    const pointerMoves =
      ownBot !== null &&
      runtime.bots.list().find((bot) => bot.id === ownBot.id)?.chatSessionId === record.sessionId
    try {
      // Before its first turn launches it, so an agent's chat starts as its bot's agent.
      recordChatContinuation(
        store,
        sessionId,
        record.sessionId,
        request.cut
          ? { cut: request.cut }
          : {
              switched: {
                fromAgent: record.provider,
                agent: request.agent,
                ...(request.launch?.model ? { model: request.launch.model } : {})
              }
            }
      )
      // No turn of its own: the agent gets the chat so far with the owner's next message.
      recordChatSeed(store, sessionId, seed)
      if (!ownBot) {
        carrySessionGrant(store, grant, sessionId)
      }
      if (ownBot && pointerMoves) {
        await runtime.bots.setChatSession(ownBot.id, sessionId)
      }
      if (filing) {
        setBotChatProject(catalog, { chatId: sessionId, ...filing })
      }
      if (name) {
        await host.setUserConversationName(sessionId, name, 'rename')
      }
    } catch (error) {
      // The old chat keeps its Runs, grant, filing and the bot's Chat pointer; it reopens on its next
      // message. Every step is tried, so one that fails neither skips the rest nor hides `error`.
      if (ownBot && pointerMoves) {
        await undoStep(() => runtime.bots.setChatSession(ownBot.id, record.sessionId))
      }
      if (filing) {
        await undoStep(() =>
          setBotChatProject(catalog, { chatId: sessionId, botId: filing.botId, projectId: null })
        )
      }
      await undoStep(() => discardContinuation(runtime, sessionId))
      throw error
    }
    handOverChatRuns(runtime, record.sessionId, sessionId)
    retireChatGrant(record.sessionId)
  }
  // A bot's chat switches under the lock its Chat changes take, so a message can't make another.
  await (ownBot ? underBotChatLock(ownBot.id, switchChat) : switchChat())
  // The switch is done and the new chat is live: queued messages that don't follow are no failure.
  if (request.carryQueued !== false) {
    await carryQueuedMessages(host, record.sessionId, sessionId).catch((error: unknown) =>
      console.warn('[fork-bots] queued messages could not follow a switched chat', error)
    )
  }
  return { sessionId, workspaceId: record.location.workspaceId }
}

/** What the switch allows for this chat, for the dialog: only Claude Code while protection would drop. */
export async function readChatSwitchLimit(
  runtime: OrcaRuntimeService,
  sessionId: string
): Promise<ForkContinueWithModelLimit> {
  const { owner } = await readSwitchableChat(runtime, sessionId)
  return { onlyClaude: forkSwitchKeepsClaude(getActiveForkStore(), owner) }
}
