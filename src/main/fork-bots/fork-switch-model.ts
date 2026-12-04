import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { structuredAgentSessionPayloadFingerprint } from '../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type { BotAgent } from '../../shared/bots/bot-record-schemas'
import type { BotLaunch } from '../../shared/bots/bot-launch'
import { isTuiAgent } from '../../shared/agent-launch/catalog/tui-agent-config'
import { formatAgentTypeLabel } from '../../shared/agent-status/presentation/agent-type-label'
import { getAgentSessionOptionCatalog } from '../../shared/agent-session/options/agent-session-option-catalog'
import { buildAgentSessionContinuationPrompt } from '../../shared/agent-session/conversation-context/agent-session-continuation'
import {
  matchSwitchModelTarget,
  type SwitchModelCandidate
} from '../../shared/fork-bots/chat-nl-commands'
import type { ForkSwitchChatModelResult } from '../../shared/fork-bots/fork-chat-actions'
import { hostBotAgentChoices } from '../runtime/rpc/methods/bots-agent-choices'
import { mintAgentSessionOperationId } from '../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'
import { agentSessionRecordShownName } from '../runtime/agent-session/records/agent-session-record-shown-name'
import type { ProjectCatalog } from './bot-chat-projects'
import { continueChatWithModel, readSwitchableChat } from './fork-continue-with-model'
import { assertForkOwner } from './fork-owner-only'
import type { ForkCaller } from './fork-caller'

type Deps = { runtime: OrcaRuntimeService; catalog: ProjectCatalog }

const CALLER_KEY = 'fork:switch-model'

export type ForkSwitchModelRequest = {
  sessionId: string
  agent?: BotAgent
  launch?: BotLaunch
  query?: string
}

async function buildSwitchCandidates(
  runtime: OrcaRuntimeService,
  readCatalog: (agent: BotAgent) => Promise<readonly { id: string; label?: string }[]>
): Promise<SwitchModelCandidate[]> {
  const { agents } = await hostBotAgentChoices(runtime)
  return Promise.all(
    agents.map(async (agent): Promise<SwitchModelCandidate> => {
      const seed = getAgentSessionOptionCatalog(agent)?.models ?? []
      const live = await readCatalog(agent).catch(() => [])
      const byValue = new Map<string, { value: string; label: string }>()
      for (const model of seed) {
        byValue.set(model.id, { value: model.id, label: model.label })
      }
      for (const model of live) {
        byValue.set(model.id, { value: model.id, label: model.label ?? model.id })
      }
      return {
        agent,
        agentLabel: formatAgentTypeLabel(agent),
        models: [...byValue.values()]
      }
    })
  )
}

export async function buildFullChatContinuationPrompt(
  runtime: OrcaRuntimeService,
  sessionId: string,
  extraInstructions?: string
): Promise<string> {
  const { host, record } = await readSwitchableChat(runtime, sessionId)
  const title = agentSessionRecordShownName(host.deps.store, record)
  const reads = await host.journalReads(sessionId)
  const rawContext = await reads.continuationContext()
  const exported = await host.continuationContext({
    sessionId,
    workspaceId: record.location.workspaceId,
    expectedCursor: rawContext.cursor
  })
  const basePrompt =
    exported.status === 'current'
      ? (buildAgentSessionContinuationPrompt(
          {
            sourceKind: 'chat',
            sourceAgent: isTuiAgent(record.provider) ? record.provider : null,
            sourceTitle: title,
            capturedText: exported.capturedText ?? '',
            transcriptPath: exported.transcriptPath
          },
          exported.transcriptPath ? 'full' : 'focused'
        ) ?? '')
      : ''
  const parts = [
    basePrompt ||
      'Continue this conversation seamlessly with full context from the session so far.',
    extraInstructions?.trim() || null
  ].filter((part): part is string => Boolean(part))
  return parts.join('\n\n')
}

export async function switchChatModel(
  { runtime, catalog }: Deps,
  caller: ForkCaller,
  request: ForkSwitchModelRequest
): Promise<ForkSwitchChatModelResult> {
  assertForkOwner(caller, 'switching a chat model')
  const { host, record } = await readSwitchableChat(runtime, request.sessionId)

  let targetAgent = request.agent
  let targetLaunch = request.launch
  let targetLabel = request.launch?.model ?? (targetAgent ? formatAgentTypeLabel(targetAgent) : '')

  if (!targetAgent && request.query) {
    const candidates = await buildSwitchCandidates(runtime, async (agent) => {
      const listing = await host.readModelCatalog({
        agent,
        sessionId: request.sessionId,
        savedOnly: true
      })
      return 'models' in listing ? listing.models : []
    })
    const matched = matchSwitchModelTarget(request.query, candidates)
    if (!matched) {
      return { kind: 'unmatched' }
    }
    targetAgent = matched.agent
    targetLaunch = matched.model ? { model: matched.model } : undefined
    targetLabel = matched.label
  }

  if (!targetAgent) {
    return { kind: 'unmatched' }
  }

  // Same-provider switch stays in-place, preserving native provider context and persisting the pick.
  if (targetAgent === record.provider) {
    const modelValue = targetLaunch?.model
    // The model first, as the desktop's picker sets it, then any other picks that came with it.
    const picks = [
      ...(modelValue ? [['model', modelValue] as const] : []),
      ...Object.entries(targetLaunch?.options ?? {}).filter(([key]) => key !== 'model')
    ]
    for (const [key, value] of picks) {
      const written = await host.setOption(
        { callerKey: CALLER_KEY },
        {
          envelope: {
            sessionId: record.sessionId,
            clientOperationId: mintAgentSessionOperationId(Date.now()),
            // Read per write: a model change can restart the provider under a new fence.
            expectedRuntimeFence: host.deps.store.requireWritableRecord(record.sessionId).lease
              .runtimeFence,
            payloadFingerprint: structuredAgentSessionPayloadFingerprint({
              method: 'agentSession.setOption',
              sessionId: record.sessionId,
              fields: { key, value }
            })
          },
          key,
          value
        }
      )
      if (!written.ok) {
        throw new Error(written.refusal.message ?? 'Could not switch model on this chat.')
      }
    }
    return {
      kind: 'in-place',
      sessionId: record.sessionId,
      workspaceId: record.location.workspaceId,
      agent: targetAgent,
      ...(modelValue ? { model: modelValue } : {}),
      label: targetLabel || modelValue || formatAgentTypeLabel(targetAgent)
    }
  }

  // Cross-provider switch carries full transcript snapshot and bot memory seamlessly.
  const prompt = await buildFullChatContinuationPrompt(
    runtime,
    record.sessionId,
    'The user switched this chat to you. Retain full understanding of the conversation and context above, and stay ready for the user without repeating prior work.'
  )
  const continued = await continueChatWithModel({ runtime, catalog }, caller, {
    sessionId: record.sessionId,
    agent: targetAgent,
    ...(targetLaunch ? { launch: targetLaunch } : {}),
    prompt
  })
  return {
    kind: 'switched',
    sessionId: continued.sessionId,
    previousSessionId: record.sessionId,
    workspaceId: continued.workspaceId,
    agent: targetAgent,
    ...(targetLaunch?.model ? { model: targetLaunch.model } : {}),
    label: targetLabel || targetLaunch?.model || formatAgentTypeLabel(targetAgent)
  }
}
