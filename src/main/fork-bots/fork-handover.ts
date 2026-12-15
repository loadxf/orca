// Plan 8.2 (decision 25): a request one bot sends another from a chat filed under a project stays in
// that project. It reaches only the project's assigned bots, and a new chat it opens is filed under the
// same project. Requests from a chat filed nowhere, a group room or another computer go as before.
import type { Bot } from '../../shared/bot-types'
import { isBotGroupMemberSession } from '../../shared/bots/bot-group'
import type { BotRequestPurpose } from '../bots/bot-request-policy'
import { botOfSession } from '../bots/bot-session-tabs'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { OrchestrationError } from '../runtime/orchestration/orchestration-error'
import { createChatOrcaSessionIdResolver } from '../runtime/orchestration/addressing/session-lineage/canonical-orca-session-id'
import { forkSettingsOf } from '../runtime/rpc/methods/fork-bots-settings-methods'
import { readBotChatProject, setBotChatProject } from './bot-chat-projects'
import { readAssignedBots } from './fork-project-bots'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import {
  assertHandoverWithinLimits,
  continuedHandoverPlace,
  type HandoverPlace,
  type HandoverSender
} from './fork-handover-limits'

export const HANDOVER_BOT_NOT_ON_PROJECT = 'handover_bot_not_on_project'
export const HANDOVER_CHAT_IN_OTHER_PROJECT = 'handover_chat_in_other_project'

/** What a bot request is, for the project's limits. `chat`: the existing chat it was addressed to. */
export type ForkHandoverSend = {
  runtime: OrcaRuntimeService
  target: Pick<Bot, 'id' | 'name'>
  purpose: BotRequestPurpose
  chat?: string | null
  verified?: { rootKey: string; assertCurrent: () => void }
}

/** A runtime with no Orca store yet, or a profile whose fork store is not loaded, has no filed chats.
 *  A fork store that failed to load is not this: its error refuses the request. */
export function forkSettingsIfReady(
  runtime: OrcaRuntimeService
): ReturnType<typeof forkSettingsOf> | null {
  try {
    return forkSettingsOf(runtime)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    if (message === 'runtime_unavailable' || message === 'fork_store_not_loaded') {
      return null
    }
    throw error
  }
}

/** The project a request from this chat belongs to, or null for one filed nowhere. Refuses a handoff
 *  or question to a bot not assigned to that project, or into another bot's chat filed under another
 *  project; status brings no job and is never refused. */
export function forkHandoverProject(
  sessionId: string | null,
  { runtime, target, purpose, chat }: ForkHandoverSend
): string | null {
  if (!sessionId || isBotGroupMemberSession(sessionId)) {
    return null
  }
  const settings = forkSettingsIfReady(runtime)
  if (!settings) {
    return null
  }
  const { store, catalog } = settings
  const resolve = createChatOrcaSessionIdResolver()
  const filing = readBotChatProject(catalog, resolve(sessionId))
  if (!filing || purpose === 'status') {
    return filing?.projectId ?? null
  }
  const nameOf = (projectId: string): string =>
    catalog.getProjects().find((entry) => entry.id === projectId)?.displayName ?? projectId
  const projectName = nameOf(filing.projectId)
  // A bot handing work to its own chat stays itself, on or off the project: a chat moved to another
  // project hands its work to its new chat there (fork-file-chat.ts).
  const ownBot = botOfSession(runtime.bots, sessionId)?.id === target.id
  const addressed = chat && !ownBot ? readBotChatProject(catalog, resolve(chat)) : null
  if (addressed && addressed.projectId !== filing.projectId) {
    throw new OrchestrationError(
      HANDOVER_CHAT_IN_OTHER_PROJECT,
      `That chat of ${target.name} is filed under ${nameOf(addressed.projectId)}, not ${projectName}, the project this chat is filed under, so nothing was sent. Send it again without --chat: ${target.name} then gets a new chat filed under ${projectName}.`
    )
  }
  const assigned = readAssignedBots(store, catalog, filing.projectId)
  if (assigned.includes(target.id) || ownBot) {
    return filing.projectId
  }
  const others = runtime.bots
    .list()
    .filter((bot) => assigned.includes(bot.id))
    .map((bot) => bot.name)
  throw new OrchestrationError(
    HANDOVER_BOT_NOT_ON_PROJECT,
    `${target.name} is not on ${projectName}, the project this chat is filed under, so nothing was sent. Hand it to one of ${projectName}'s bots (${others.length > 0 ? others.join(', ') : 'none yet'}), or ask your owner to add ${target.name} to ${projectName}.`
  )
}

/** The fork's rules on one bot request (plan 8.2, 8.3): the project it belongs to, and the chain it
 *  continues, refused past the chain's depth or budget. */
export function forkHandover(
  db: OrchestrationDb,
  sender: HandoverSender,
  read: HandoverPlace,
  send: ForkHandoverSend
): HandoverPlace & { projectId: string | null } {
  const projectId = forkHandoverProject(sender.sessionId, send)
  const place = continuedHandoverPlace(db, sender, read)
  assertHandoverWithinLimits(db, place, send.purpose, {
    verified: send.verified !== undefined,
    targetBotId: send.target.id
  })
  return { ...place, projectId }
}

/** Just before the request is stored, after every wait since `forkHandover`: the project's bots and
 *  the chain's limits as they are now, so two sends cannot both take the last free handover. A
 *  reserved request already holds its place in the budget, so only its project is checked again. */
export function forkHandoverRecheck(
  db: OrchestrationDb,
  sender: HandoverSender,
  read: HandoverPlace,
  send: ForkHandoverSend,
  reserved: boolean
): void {
  forkHandoverProject(sender.sessionId, send)
  send.verified?.assertCurrent()
  if (!reserved) {
    assertHandoverWithinLimits(db, continuedHandoverPlace(db, sender, read), send.purpose, {
      verified: send.verified !== undefined,
      targetBotId: send.target.id
    })
  }
}

/** Files the new chat a request opened under the sending chat's project. */
export function fileHandoverChat(
  runtime: OrcaRuntimeService,
  chat: { botId: string; sessionId: string },
  projectId: string | null
): void {
  if (!projectId) {
    return
  }
  try {
    setBotChatProject(forkSettingsOf(runtime).catalog, {
      chatId: chat.sessionId,
      botId: chat.botId,
      projectId
    })
  } catch (error) {
    // The request is already delivered; the chat stays unfiled, where the owner can still move it.
    console.warn('[fork-bots] could not file a handover chat under its project', error)
  }
}
