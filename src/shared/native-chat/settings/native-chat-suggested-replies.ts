import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import type { TuiAgent } from '../../agent-launch/catalog/tui-agent'
import { isTuiAgent } from '../../agent-launch/catalog/tui-agent-config'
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

/** Agents that can write a suggestion without tools, with the models Orca knows for each. The
 *  operation only filters naming-only agents, so any text action other than chat names fits. */
export function nativeChatSuggestionAgents(): CommitMessageAgentCapability[] {
  return listCommitMessageAgentCapabilities('dictationCleanup')
}

/** The picked agent's label and model label, for a picker row; null for the chat's own agent. */
export function nativeChatSuggestionModelLabel(
  choice: NativeChatSuggestionModel
): { agent: string; model: string | null } | null {
  if (choice.agent === null) {
    return null
  }
  const agent = nativeChatSuggestionAgents().find((candidate) => candidate.id === choice.agent)
  if (!agent) {
    return { agent: choice.agent, model: choice.model || null }
  }
  const model = agent.models.find((candidate) => candidate.id === choice.model)
  return { agent: agent.label, model: model?.label ?? (choice.model || null) }
}
