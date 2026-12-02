// Adds the project note (fork-project-briefing.ts) to a bot chat's per-turn context: on its first turn
// filed under a project, and again whenever the project's instructions, hierarchy or the chat's filing
// change. A member session of a project's room counts as filed under that project. What a session was
// given is kept in memory: after a restart the next turn sends it again.
import { isBotGroupMemberSession } from '../../shared/bots/bot-group'
import { BoundedMap } from '../../shared/collections/bounded-map'
import type { Project, ProjectHostSetup } from '../../shared/project/project-types'
import type {
  StructuredAgentSessionTurnContext,
  StructuredAgentSessionTurnContextPlan as TurnPlan
} from '../native-chat/agent-session-wire/structured-agent-session-turn-context'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { getActiveForkStoreFor } from '../fork-store/fork-store'
import { readBotChatProject } from './bot-chat-projects'
import type { ForkBotsHost } from './fork-project-bots'
import { FORK_PROJECT_UNFILED_NOTE, forkProjectBriefing } from './fork-project-briefing'
import { projectRoomFiling } from './fork-project-rooms'

/** The host's store as the bots wiring holds it. */
export type ForkBriefingStore = {
  getBots?: () => readonly { id: string; name: string }[]
  getProjects?: () => Project[]
  getProjectHostSetups?: () => readonly ProjectHostSetup[]
}

type PlanReads = Pick<StructuredAgentSessionTurnContext, 'plan' | 'launchUpdate'>

/** The note this session's next turn should carry; null when it already has what applies now. */
function noteFor(
  store: () => ForkBriefingStore,
  given: Pick<BoundedMap<string, string>, 'get'>,
  sessionId: string
): string | null {
  const orca = store()
  const host: ForkBotsHost = {
    getProjects: () => orca.getProjects?.() ?? [],
    getProjectHostSetups: () => orca.getProjectHostSetups?.() ?? [],
    getBots: () => orca.getBots?.() ?? []
  }
  const forkStore = getActiveForkStoreFor(host.getProjects())
  const filing = isBotGroupMemberSession(sessionId)
    ? projectRoomFiling(forkStore, sessionId)
    : readBotChatProject(host, createChatOrcaSessionIdResolver()(sessionId))
  const had = given.get(sessionId)
  if (!filing) {
    return had !== undefined && had !== FORK_PROJECT_UNFILED_NOTE ? FORK_PROJECT_UNFILED_NOTE : null
  }
  const note = forkProjectBriefing(forkStore, host, filing)
  return note === had ? null : note
}

/** The turn's plan with `note` after its text; `taken` runs once the agent took the turn. */
export function withTurnNote(
  plan: TurnPlan | null,
  note: string,
  taken = (): void => {}
): TurnPlan {
  return plan
    ? {
        ...plan,
        text: plan.text ? `${plan.text}\n\n${note}` : note,
        given: (receipt) => {
          plan.given(receipt)
          taken()
        }
      }
    : { text: note, given: taken }
}

/** `context`'s plan reads, each followed by the project note when the session needs it. */
export function withForkProjectBriefing<T extends PlanReads>(
  context: T,
  store: () => ForkBriefingStore
): T {
  const given = new BoundedMap<string, string>({ maxEntries: 2_000 })
  const withNote = (sessionId: string, plan: TurnPlan | null): TurnPlan | null => {
    let note: string | null
    try {
      note = noteFor(store, given, sessionId)
    } catch (error) {
      // The turn goes ahead without it; the next turn tries again.
      console.warn('[fork-bots] could not read the project note for a turn', error)
      return plan
    }
    if (note === null) {
      return plan
    }
    return withTurnNote(plan, note, () => given.set(sessionId, note))
  }
  const launchUpdate = context.launchUpdate
  return {
    ...context,
    plan: async (sessionId, message, held, clientMessageId) =>
      withNote(sessionId, await context.plan(sessionId, message, held, clientMessageId)),
    ...(launchUpdate
      ? {
          launchUpdate: async (sessionId: string, held?: string | null) =>
            withNote(sessionId, await launchUpdate(sessionId, held))
        }
      : {})
  }
}
