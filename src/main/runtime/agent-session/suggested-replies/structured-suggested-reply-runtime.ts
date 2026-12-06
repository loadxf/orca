// Host wiring for Suggest next message: the host's setting and model choice, its chat reads, and
// one tool-free run of the chosen agent through the shared text-generation path.
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'
import { isTuiAgentEnabled } from '../../../../shared/agent-launch/catalog/tui-agent-selection'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import {
  getCommitMessageAgentSpec,
  getCommitMessageModel
} from '../../../../shared/source-control/ai/generation/commit-message-agent-spec'
import type { ResolvedSourceControlAiGenerationParams } from '../../../../shared/source-control/ai/source-control-ai-operation-resolution'
import { resolveHostOwnedSetting } from '../../../../shared/settings/host-owned-settings'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  isToolFreeSuggestionAgent,
  TOOL_FREE_SUGGESTION_AGENTS
} from '../../../../shared/native-chat/settings/native-chat-suggested-replies'
import { AGENT_READ_MAX_LIMIT } from '../../../../shared/agent-conversations/agent-conversation-contracts'
import { agentChatEntryOf } from '../../../../shared/agent-conversations/agent-chat-entries'
import { personSendsOf, typedInOrcaByPerson } from '../../../bots/bot-typed-in-orca'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { StructuredSuggestedRepliesDeps } from '../../../native-chat/suggested-replies/structured-suggested-replies'
import { runGenerationRequest } from '../../../text-generation/agent-generation-request'
import { spawnSourceControlAgent } from '../../../text-generation/execution/source-control-agent-launch'
import { cancelLocalGeneration } from '../../../text-generation/execution/source-control-generation-lanes'
import type { CommitMessageAgentEnvironmentResolvers } from '../../../text-generation/execution/commit-message-agent-environment'
import type { CommitMessageGenerationTarget } from '../../../text-generation/source-control-text-generation-types'
import { resolveGenerationTarget } from '../../../agent-hooks/first-work/first-work-generation-target'
import {
  ensureOwnedTempStagingRoot,
  getOwnedTempStagingRoot
} from '../../../filesystem/owned-temp-staging-root'
import { chatNamingAgentTarget } from '../naming/structured-chat-naming-agent-launch'
import { detectInstalledAgents } from '../../../preflight/installed-agent-detection'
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
  /** The agents installed on this host, for "Same as the chat" when the chat's own can't run tool-free. */
  installedAgents: () => Promise<readonly string[]>
  isWorkerChat: StructuredSuggestedRepliesDeps['isWorkerChat']
  isBotBackgroundRun: StructuredSuggestedRepliesDeps['isBotBackgroundRun']
}

/** Which tool-free agent writes the suggestion: the picked one, else the chat's own when it can,
 *  else the first tool-free agent installed here. Null when none can. A picked agent that can't
 *  (disabled, or saved before only tool-free agents could write) reads as Same as the chat, as
 *  Settings shows it. */
async function suggestionAgent(
  record: AgentSessionRecord,
  settings: SuggestedReplySettings,
  runtime: StructuredSuggestedReplyRuntime
): Promise<TuiAgent | null> {
  const choice = resolveHostOwnedSetting(settings, 'nativeChatSuggestionModel')
  const usable = (agent: unknown): agent is TuiAgent =>
    isToolFreeSuggestionAgent(agent) && isTuiAgentEnabled(agent, settings.disabledTuiAgents)
  if (usable(choice.agent)) {
    return choice.agent
  }
  // An agent that saves every run would keep the suggestion task in the person's own history.
  if (usable(record.provider) && !CHAT_AGENTS_THAT_KEEP_TEXT_RUNS.has(record.provider)) {
    return record.provider
  }
  const installed = new Set(await runtime.installedAgents())
  return (
    TOOL_FREE_SUGGESTION_AGENTS.find(
      (agent) =>
        usable(agent) && installed.has(agent) && !CHAT_AGENTS_THAT_KEEP_TEXT_RUNS.has(agent)
    ) ?? null
  )
}

function suggestionParams(
  agent: TuiAgent,
  record: AgentSessionRecord,
  settings: SuggestedReplySettings
): ResolvedSourceControlAiGenerationParams | null {
  const choice = resolveHostOwnedSetting(settings, 'nativeChatSuggestionModel')
  const spec = getCommitMessageAgentSpec(agent)
  // The chat's own model when its agent's CLI knows it, else that agent's default.
  const wanted =
    agent === choice.agent
      ? choice.model
      : agent === record.provider
        ? record.options?.model
        : undefined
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

// Each run gets a private empty folder of its own, so the agent reads no project and no other run.
async function runFolder(): Promise<string> {
  const root = getOwnedTempStagingRoot(tmpdir(), 'orca-suggested-replies')
  if (!(await ensureOwnedTempStagingRoot(root))) {
    throw new Error('The suggested reply folder is not private')
  }
  return mkdtemp(join(root, 'run-'))
}

async function generateSuggestedReply(
  runtime: StructuredSuggestedReplyRuntime,
  record: AgentSessionRecord,
  prompt: string,
  signal: AbortSignal
): Promise<string | null> {
  // A chat on another computer is suggested for by that computer's own host.
  if (record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID) {
    return null
  }
  const settings = runtime.getSettings()
  const agent = await suggestionAgent(record, settings, runtime)
  const params = agent ? suggestionParams(agent, record, settings) : null
  if (!params || signal.aborted) {
    return null
  }
  const cwd = await runFolder()
  const laneId = randomUUID()
  try {
    const target: CommitMessageGenerationTarget | null =
      params.agentId === record.provider
        ? await chatNamingAgentTarget(record, cwd, runtime.resolveChatEnvironment, settings)
        : await resolveGenerationTarget(cwd, params.agentId, runtime)
    if (!target || target.kind !== 'local' || signal.aborted) {
      return null
    }
    const stopped = new Promise<null>((resolve) =>
      signal.addEventListener('abort', () => resolve(null), { once: true })
    )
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
    return result?.success ? result.rawOutput : null
  } finally {
    if (signal.aborted) {
      cancelLocalGeneration('suggested-reply', cwd, laneId)
    }
    // A stopped agent may still hold the folder for a moment; the OS temp cleanup takes what stays.
    void rm(cwd, { recursive: true, force: true, maxRetries: 3 }).catch(() => {})
  }
}

const INSTALLED_AGENTS_TTL_MS = 10 * 60_000

/** This host's installed agents, probed at most every few minutes rather than at each turn. */
export function cachedInstalledAgents(
  getSettings: () => Pick<SuggestedReplySettings, 'disabledTuiAgents' | 'agentCmdOverrides'>
): () => Promise<readonly string[]> {
  let cached: { at: number; agents: Promise<readonly string[]> } | null = null
  return () => {
    const now = Date.now()
    if (!cached || now - cached.at > INSTALLED_AGENTS_TTL_MS) {
      const { disabledTuiAgents, agentCmdOverrides } = getSettings()
      cached = {
        at: now,
        agents: detectInstalledAgents(undefined, { disabledTuiAgents, agentCmdOverrides }).catch(
          (): string[] => []
        )
      }
    }
    return cached.agents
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
    getRecord: (sessionId) => host()?.deps.store.getRecord(sessionId) ?? null,
    isWorkerChat: runtime.isWorkerChat,
    isBotBackgroundRun: runtime.isBotBackgroundRun,
    readEndedTurn: async (sessionId) => {
      const installed = host()
      if (!installed) {
        return null
      }
      const page = await installed.reads.agentReadPage(sessionId, AGENT_READ_MAX_LIMIT)
      const turn = page.latestTurn?.turn
      if (!turn || turn.state !== 'completed') {
        return null
      }
      // The ended turn's own opener, never an earlier prompt or a send steered in later.
      const reads = await installed.journalReads(sessionId)
      const { opener } = await reads.turnAttribution(turn.turnId, Number.MAX_SAFE_INTEGER)
      const sent = opener ? await reads.acceptedSendOfRow(opener.itemId) : null
      if (!opener || !typedInOrcaByPerson(opener, personSendsOf(sent ? [sent] : []))) {
        return null
      }
      const asked = agentChatEntryOf(opener, () => false)
      // A long turn can push its opener off the page; the prompt still leads with it.
      const onPage = page.entries.some((entry) => entry.kind === 'message' && entry.role === 'user')
      return asked && !onPage ? [asked, ...page.entries] : page.entries
    },
    generate: (record, prompt, signal) => generateSuggestedReply(runtime, record, prompt, signal),
    publish: (sessionId, suggestion) => suggestions()?.publish(sessionId, suggestion)
  }
}
