// Host wiring for Suggest next message: the host's setting and model choice, its chat reads, and
// one tool-free run of the chosen agent through the shared text-generation path.
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { isTuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import { isTuiAgentEnabled } from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import {
  getCommitMessageAgentSpec,
  getCommitMessageModel,
  isNamingOnlyTextAgent,
  isRetiredTextAgent
} from '../../../../shared/source-control/ai/generation/commit-message-agent-spec'
import type { ResolvedSourceControlAiGenerationParams } from '../../../../shared/source-control/ai/source-control-ai-operation-resolution'
import { resolveHostOwnedSetting } from '../../../../shared/settings/host-owned-settings'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import { personSendsOf, typedInOrcaByPerson } from '../../../bots/bot-typed-in-orca'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { StructuredSuggestedRepliesDeps } from '../../../native-chat/suggested-replies/structured-suggested-replies'
import { SUGGESTED_REPLY_READ_LIMIT } from '../../../native-chat/suggested-replies/suggested-reply-prompt'
import { runGenerationRequest } from '../../../text-generation/agent-generation-request'
import { spawnSourceControlAgent } from '../../../text-generation/execution/source-control-agent-launch'
import { cancelLocalGeneration } from '../../../text-generation/execution/source-control-generation-lanes'
import type { CommitMessageAgentEnvironmentResolvers } from '../../../text-generation/execution/commit-message-agent-environment'
import type { CommitMessageGenerationTarget } from '../../../text-generation/source-control-text-generation-types'
import { resolveGenerationTarget } from '../../../agent-hooks/first-work/first-work-generation-target'
import { chatNamingAgentTarget } from '../naming/structured-chat-naming-agent-launch'
import { CHAT_AGENTS_THAT_KEEP_TEXT_RUNS } from '../naming/structured-chat-naming-runtime'

type SuggestedReplySettings = Partial<
  Pick<
    GlobalSettings,
    | 'nativeChatSuggestNextMessage'
    | 'nativeChatSuggestionModel'
    | 'disabledTuiAgents'
    | 'agentCmdOverrides'
  >
> &
  Parameters<typeof chatNamingAgentTarget>[3]

export type StructuredSuggestedReplyRuntime = {
  getSettings: () => SuggestedReplySettings
  resolveChatEnvironment: (agent: string) => Promise<Record<string, string>>
  getAgentEnvResolvers: () => CommitMessageAgentEnvironmentResolvers | undefined
  isWorkerChat: StructuredSuggestedRepliesDeps['isWorkerChat']
  isBotBackgroundRun: StructuredSuggestedRepliesDeps['isBotBackgroundRun']
}

// One empty folder for every run, so the agent reads no project and keeps one history bucket.
const suggestionFolder = (): string => join(tmpdir(), 'orca-suggested-replies')

/** Which agent and model write the suggestion, or null when none can without polluting the
 *  person's own history or reaching tools. */
function suggestionParams(
  record: AgentSessionRecord,
  settings: SuggestedReplySettings
): ResolvedSourceControlAiGenerationParams | null {
  const choice = resolveHostOwnedSetting(settings, 'nativeChatSuggestionModel')
  const agent: TuiAgent | null =
    choice.agent ?? (isTuiAgent(record.provider) ? record.provider : null)
  if (
    !agent ||
    (choice.agent === null && CHAT_AGENTS_THAT_KEEP_TEXT_RUNS.has(agent)) ||
    (choice.agent !== null && !isTuiAgentEnabled(agent, settings.disabledTuiAgents)) ||
    isNamingOnlyTextAgent(agent) ||
    isRetiredTextAgent(agent)
  ) {
    return null
  }
  const spec = getCommitMessageAgentSpec(agent)
  // The chat's own model when its agent's CLI knows it, else that agent's default.
  const wanted = choice.agent === null ? record.options?.model : choice.model
  const model =
    (wanted ? getCommitMessageModel(agent, wanted) : undefined) ??
    (spec ? getCommitMessageModel(agent, spec.defaultModelId) : undefined)
  if (!spec || !model) {
    return null
  }
  const override = settings.agentCmdOverrides?.[agent]?.trim()
  return {
    agentId: agent,
    model: model.id,
    ...(model.thinkingLevels && model.defaultThinkingLevel
      ? { thinkingLevel: model.defaultThinkingLevel }
      : {}),
    ...(override ? { agentCommandOverride: override } : {})
  }
}

async function generateSuggestedReply(
  runtime: StructuredSuggestedReplyRuntime,
  record: AgentSessionRecord,
  prompt: string,
  signal: AbortSignal
): Promise<string | null> {
  const settings = runtime.getSettings()
  const params = suggestionParams(record, settings)
  // A chat on another computer is suggested for by that computer's own host.
  if (!params || record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return null
  }
  const cwd = suggestionFolder()
  await mkdir(cwd, { recursive: true })
  const target: CommitMessageGenerationTarget | null =
    params.agentId === record.provider
      ? await chatNamingAgentTarget(record, cwd, runtime.resolveChatEnvironment, settings)
      : await resolveGenerationTarget(cwd, params.agentId, runtime)
  if (!target || target.kind !== 'local' || signal.aborted) {
    return null
  }
  // Each run gets its own cancel lane in the shared folder, so a timeout stops only its agent.
  const laneId = randomUUID()
  const stopped = new Promise<null>((resolve) =>
    signal.addEventListener('abort', () => resolve(null), { once: true })
  )
  try {
    const result = await Promise.race([
      runGenerationRequest({
        params,
        prompt,
        target: { ...target, laneId },
        operation: 'suggested-reply',
        spawnAgent: spawnSourceControlAgent,
        shouldExecute: () => !signal.aborted
      }),
      stopped
    ])
    if (!result || !result.success) {
      return null
    }
    return result.rawOutput
  } finally {
    if (signal.aborted) {
      cancelLocalGeneration('suggested-reply', cwd, laneId)
    }
  }
}

/** The handler's reads and writes against the installed chat host. */
export function structuredSuggestedReplyDeps(
  runtime: StructuredSuggestedReplyRuntime
): Omit<StructuredSuggestedRepliesDeps, 'logger'> {
  const host = getStructuredAgentSessionHost
  const suggestions = () => host()?.mutations.suggestedReplies() ?? null
  return {
    enabled: () => resolveHostOwnedSetting(runtime.getSettings(), 'nativeChatSuggestNextMessage'),
    wanted: (sessionId) => suggestions()?.wantsSuggestedReplies(sessionId) === true,
    hasAgentSuggestion: (sessionId) => suggestions()?.holdsAgentSuggestion(sessionId) === true,
    getRecord: (sessionId) => host()?.deps.store.getRecord(sessionId) ?? null,
    isWorkerChat: runtime.isWorkerChat,
    isBotBackgroundRun: runtime.isBotBackgroundRun,
    openedByPerson: async (sessionId) => {
      const installed = host()
      if (!installed) {
        return false
      }
      const reads = await installed.journalReads(sessionId)
      const opener = await reads.promptItem('last')
      if (!opener) {
        return false
      }
      const sent = await reads.acceptedSendOfRow(opener.itemId)
      return typedInOrcaByPerson(opener, personSendsOf(sent ? [sent] : []))
    },
    readConversation: async (sessionId) => {
      const installed = host()
      return installed
        ? (await installed.reads.agentReadPage(sessionId, SUGGESTED_REPLY_READ_LIMIT)).entries
        : []
    },
    generate: (record, prompt, signal) => generateSuggestedReply(runtime, record, prompt, signal),
    publish: (sessionId, suggestion) => suggestions()?.publish(sessionId, suggestion)
  }
}
