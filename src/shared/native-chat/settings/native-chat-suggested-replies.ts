import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import type { TuiAgent } from '../../agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../agent-launch/catalog/tui-agent-config'
import { isTuiAgentEnabled } from '../../agent-launch/catalog/tui-agent-selection'
import {
  listCommitMessageAgentCapabilities,
  type CommitMessageAgentCapability
} from '../../source-control/ai/generation/commit-message-agent-spec'

/** What writes a suggested reply: `agent` null is the chat's own agent; `model` '' is that agent's default. */
export type NativeChatSuggestionModel = { agent: TuiAgent | null; model: string }

export type NativeChatSuggestedReplySettings = {
  /** Off by default: after a chat's turn ends, the host writes the person's likely next message
   *  and the composer shows it there, never sending it. */
  nativeChatSuggestNextMessage?: boolean
  nativeChatSuggestionModel?: NativeChatSuggestionModel
}

export const SAME_AS_CHAT_SUGGESTION_MODEL: NativeChatSuggestionModel = { agent: null, model: '' }

export const NATIVE_CHAT_SUGGESTION_MODEL_ID_MAX_LENGTH = 512

export const NativeChatSuggestionModelSchema = lazyZodSchema(() =>
  z
    .object({
      agent: z.custom<TuiAgent>(isTuiAgent, { message: 'Unknown agent' }).nullable(),
      model: z.string().trim().max(NATIVE_CHAT_SUGGESTION_MODEL_ID_MAX_LENGTH)
    })
    .strict()
    // A model names one agent's model; with the chat's own agent it would be a guess.
    .transform((choice) => (choice.agent === null ? SAME_AS_CHAT_SUGGESTION_MODEL : choice))
)

// Agents whose text runs reach no tools at all: Claude gets an empty tool list for these runs
// (toolFree), Pi and OMP run with --no-tools, Jcode with the `none` tool profile and Kimi with an
// agent file that grants no tools. Others keep read tools or a read-only shell, so they never write one.
export const TOOL_FREE_SUGGESTION_AGENTS: readonly TuiAgent[] = [
  'claude',
  'pi',
  'omp',
  'jcode',
  'kimi'
]

export function isToolFreeSuggestionAgent(agent: unknown): agent is TuiAgent {
  return TOOL_FREE_SUGGESTION_AGENTS.some((candidate) => candidate === agent)
}

/** The tool-free agents a host can write suggestions with, minus those its Settings disabled. */
export function nativeChatSuggestionAgents(
  disabledTuiAgents?: Iterable<unknown> | null
): CommitMessageAgentCapability[] {
  return listCommitMessageAgentCapabilities('dictationCleanup').filter(
    (agent) => isToolFreeSuggestionAgent(agent.id) && isTuiAgentEnabled(agent.id, disabledTuiAgents)
  )
}

/** Picker value for "the agent's default", which the saved choice keeps as ''. */
export const NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL = 'default'

/** One agent's model choices, its default first and never listed twice: several agents already
 *  name their own default model `default`. */
export function nativeChatSuggestionModelOptions(
  agent: Pick<CommitMessageAgentCapability, 'models'>,
  defaultLabel: string
): { value: string; label: string }[] {
  const models = agent.models.map((model) => ({ value: model.id, label: model.label }))
  return models.some((model) => model.value === NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL)
    ? models
    : [{ value: NATIVE_CHAT_SUGGESTION_DEFAULT_MODEL, label: defaultLabel }, ...models]
}
