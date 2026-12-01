// Plan 5.2, decision 13: a bot joins a project it is not assigned to only when the owner, at this
// computer's Orca window, typed the turn that names the project, or approved the Join card. A turn
// another bot, Slack, an automation, a queued message or the phone started always needs the card.
import { randomUUID } from 'node:crypto'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import type { Project } from '../../shared/project/project-types'
import { personSendsOf, typedInOrcaByOwner } from '../bots/bot-typed-in-orca'
import type { ForkStore } from '../fork-store/fork-store'
import type { RunningChatTurn } from './fork-chat-running-turn'
import type { ForkCaller } from './fork-caller'
import { setBotProject, type ForkBotsHost } from './fork-project-bots'
import { assertForkOwner } from './fork-owner-only'

const JOIN_OFFER_KIND = 'project-join-offer'

export const PROJECT_JOIN_OFFER_GONE = 'project_join_offer_gone'

/** The chat a Join card was shown in, and whether the project came up in its first turn. */
export type ProjectJoinRequest = {
  botId: string
  /** The session the card is in, which hears the answer. */
  sessionId: string
  chatId: string
  firstOfChat: boolean
}

type StoredJoinOffer = ProjectJoinRequest & { offeredAt: number }

function isStoredJoinOffer(value: unknown): value is StoredJoinOffer {
  return (
    typeof value === 'object' &&
    value !== null &&
    'botId' in value &&
    typeof value.botId === 'string' &&
    'sessionId' in value &&
    typeof value.sessionId === 'string' &&
    'chatId' in value &&
    typeof value.chatId === 'string' &&
    'firstOfChat' in value &&
    typeof value.firstOfChat === 'boolean'
  )
}

function messageText(item: AgentJournalRenderItem): string {
  return item.body.kind === 'message'
    ? item.body.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n')
    : ''
}

/** The project's name as a word of its own, in any case: not inside a longer word or an identifier
 *  such as ORCA_CLI_COMMAND. */
export function namesProject(text: string, project: Pick<Project, 'displayName'>): boolean {
  const name = project.displayName.trim()
  if (!name) {
    return false
  }
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\p{L}\\p{N}_])${escaped}($|[^\\p{L}\\p{N}_])`, 'iu').test(text)
}

/** Whether the bot joins without a card: every message the running turn took is one the owner typed
 *  in this computer's Orca window, and one of them names the project. A name another project shares
 *  does not say which one the owner meant, whichever id the bot picked, so that always takes the card. */
export function joinsWithoutApproval(
  turn: Pick<RunningChatTurn, 'messages' | 'submissions'>,
  project: Pick<Project, 'id' | 'displayName'>,
  projects: readonly Pick<Project, 'id' | 'displayName'>[]
): boolean {
  const name = project.displayName.trim().toLowerCase()
  const shared = projects.some(
    (other) => other.id !== project.id && other.displayName.trim().toLowerCase() === name
  )
  const sends = personSendsOf(turn.submissions)
  return (
    !shared &&
    turn.messages.length > 0 &&
    turn.messages.every((item) => typedInOrcaByOwner(item, sends)) &&
    turn.messages.some((item) => namesProject(messageText(item), project))
  )
}

/** Keeps the request its card's Approve acts on; the card names only this id. */
export function recordProjectJoinOffer(
  store: ForkStore,
  projectId: string,
  request: ProjectJoinRequest,
  now = Date.now()
): string {
  const offerId = randomUUID()
  const offer: StoredJoinOffer = { ...request, offeredAt: now }
  store.write(JOIN_OFFER_KIND, offerId, offer, projectId)
  return offerId
}

/** The owner's Approve: the bot is assigned to the project and the request is spent. */
export function approveProjectJoin(
  store: ForkStore,
  host: ForkBotsHost,
  caller: ForkCaller,
  offerId: string
): ProjectJoinRequest & { projectId: string } {
  assertForkOwner(caller, 'which projects a bot joins')
  const record = store.list(JOIN_OFFER_KIND).find((entry) => entry.key === offerId)
  if (!record?.projectId || !isStoredJoinOffer(record.value)) {
    throw new Error(`${PROJECT_JOIN_OFFER_GONE}: this request is no longer open.`)
  }
  const { botId, sessionId, chatId, firstOfChat } = record.value
  setBotProject(store, host, caller, { botId, projectId: record.projectId, assigned: true })
  store.delete(JOIN_OFFER_KIND, offerId)
  return { botId, sessionId, chatId, firstOfChat, projectId: record.projectId }
}
