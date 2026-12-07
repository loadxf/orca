// A chat continued in a new record (another model, or back at an earlier message) gives its new agent
// the earlier conversation with its first turn instead of a turn of its own, so the agent replies to
// the owner's next message and never to the hand-over.
import type {
  StructuredAgentSessionTurnContext,
  StructuredAgentSessionTurnContextPlan as TurnPlan
} from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { getActiveForkStore } from '../fork-store/fork-store'
import { dropChatSeed, readChatSeed } from './fork-chat-continuation'

type PlanReads = Pick<StructuredAgentSessionTurnContext, 'plan' | 'launchUpdate'>

/** `plan` led by the session's waiting seed, which is dropped once the agent took the turn. */
function withSeed(sessionId: string, plan: TurnPlan | null): TurnPlan | null {
  let seed: string | null
  try {
    seed = readChatSeed(getActiveForkStore(), sessionId)
  } catch (error) {
    console.warn('[fork-bots] could not read a continued chat\u2019s earlier conversation', error)
    return plan
  }
  if (seed === null) {
    return plan
  }
  // At least once: a turn the agent never took carries it again.
  const given = (): void => dropChatSeed(getActiveForkStore(), sessionId)
  return plan
    ? {
        ...plan,
        text: plan.text ? `${seed}\n\n${plan.text}` : seed,
        given: (receipt) => {
          plan.given(receipt)
          given()
        }
      }
    : { text: seed, given }
}

export function withChatSeed<T extends PlanReads>(
  context: T
): T & Required<Pick<PlanReads, 'launchUpdate'>> {
  const launchUpdate = context.launchUpdate
  return {
    ...context,
    plan: async (sessionId, message, held, clientMessageId) =>
      withSeed(sessionId, await context.plan(sessionId, message, held, clientMessageId)),
    // A first turn that is no plain message (attachments, a worker's report) carries it too.
    launchUpdate: async (sessionId: string, held?: string | null) =>
      withSeed(sessionId, launchUpdate ? await launchUpdate(sessionId, held) : null)
  }
}
