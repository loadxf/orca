// `orca bot file --project <name>` (plan 6.3, decision 4): a bot's chat files itself under a project
// its owner named. Only the chat the caller token belongs to: never another chat, never a worker.
// Named in the chat's first message, that chat is filed; named later, a new chat starts filed there,
// and the bot hands the work over to it, which leaves the request's link in this chat. A bot not on
// the project joins it first, only as fork-project-join.ts allows (decision 13).
import type { Bot } from '../../shared/bot-types'
import type { ForkFileChatResult } from '../../shared/fork-bots/fork-file-chat-types'
import { forkProjectJoinBody } from '../../shared/fork-bots/fork-project-join-card'
import type { Project } from '../../shared/project/project-types'
import { startBotSession } from '../bots/bot-chat-session'
import { refuseBotGroupRoomCard } from '../bots/bot-group-session-access'
import { showBotSessionTab } from '../bots/bot-session-tab-show'
import type { ForkStore } from '../fork-store/fork-store'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { listBotChatProjects, setBotChatProject } from './bot-chat-projects'
import { readCallerChatTurn } from './fork-chat-running-turn'
import type { ForkCaller } from './fork-caller'
import { filingProject } from './fork-filing-project'
import { readAssignedBots, setBotProject, type ForkBotsHost } from './fork-project-bots'
import {
  joinsWithoutApproval,
  recordProjectJoinOffer,
  type ProjectJoinRequest
} from './fork-project-join'
import { recordedAssistantChatKind, yoursChat } from '../fork-assistant/assistant-chat-kind'

export const FORK_FILE_CHAT_BOT_ONLY = 'fork_file_chat_bot_only'
export const PROJECT_JOIN_CARD_NOT_SHOWN = 'project_join_card_not_shown'

/** The owner typed the turn that named the project, at this computer's window: their own say-so. */
const OWNER_TYPED_IT: ForkCaller = { kind: 'owner' }

export type ForkFilingDeps = {
  runtime: OrcaRuntimeService
  store: ForkStore
  catalog: ForkBotsHost
}

function callingBot(runtime: OrcaRuntimeService, caller: ForkCaller): Bot & { sessionId: string } {
  if (caller.kind !== 'bot' || caller.agent) {
    throw new Error(
      `${FORK_FILE_CHAT_BOT_ONLY}: only a bot's own chat files itself; ${caller.kind === 'bot' ? 'a worker cannot' : 'your owner files chats from the chat menu'}.`
    )
  }
  const bot = runtime.bots.list().find((entry) => entry.id === caller.botId)
  if (!bot) {
    throw new Error(`${FORK_FILE_CHAT_BOT_ONLY}: this chat's bot is gone.`)
  }
  return { ...bot, sessionId: caller.sessionId }
}

/** A new chat for the bot, at rest with its tab shown, filed under the project. */
async function startFiledChat(
  { runtime, catalog }: ForkFilingDeps,
  bot: Bot & { sessionId?: string },
  projectId: string
): Promise<string> {
  // The assistant's filed chat keeps the kind of the chat that filed it.
  const filedFromYours = bot.sessionId && recordedAssistantChatKind(bot.sessionId) === 'yours'
  const chatId = await startBotSession(runtime, bot, filedFromYours ? yoursChat(bot.id) : {})
  await showBotSessionTab(runtime, bot, chatId)
  setBotChatProject(catalog, { chatId, botId: bot.id, projectId })
  return chatId
}

/** Files the chat, or a new one when the project came up after its first turn. */
export async function fileChatOnto(
  deps: ForkFilingDeps,
  bot: Bot,
  project: Project,
  chat: Pick<ProjectJoinRequest, 'chatId' | 'firstOfChat'>
): Promise<ForkFileChatResult> {
  const where = { projectId: project.id, projectName: project.displayName }
  const filed = listBotChatProjects(deps.catalog).find((filing) => filing.chatId === chat.chatId)
  if (filed?.projectId === project.id) {
    return {
      outcome: 'filed',
      ...where,
      chatId: chat.chatId,
      message: `This chat is already filed under ${project.displayName}.`
    }
  }
  if (chat.firstOfChat) {
    setBotChatProject(deps.catalog, { chatId: chat.chatId, botId: bot.id, projectId: project.id })
    return {
      outcome: 'filed',
      ...where,
      chatId: chat.chatId,
      message: `Filed this chat under ${project.displayName}.`
    }
  }
  const newChatId = await startFiledChat(deps, bot, project.id)
  return {
    outcome: 'new-chat',
    ...where,
    chatId: newChatId,
    message: [
      `This chat started before ${project.displayName} was named, so it stays where it is. New chat ${newChatId} is filed under ${project.displayName}.`,
      `Hand the work to it now: orca orchestration send --to bot:${bot.name} --chat ${newChatId} --type handoff --subject "<the work>" --body "<what your owner asked and what you know>". Then tell your owner the work continues in that chat.`
    ].join('\n')
  }
}

/** Puts the Join card in the asking chat and keeps the request its Approve acts on. */
async function offerJoin(
  deps: ForkFilingDeps,
  bot: Bot & { sessionId: string },
  project: Project,
  chat: Pick<ProjectJoinRequest, 'chatId' | 'firstOfChat'>
): Promise<ForkFileChatResult> {
  refuseBotGroupRoomCard(bot.sessionId)
  const host = getStructuredAgentSessionHost()
  const destination = await host?.captureAgentStartDestination(bot.sessionId)
  if (!host || !destination) {
    throw new Error(`${PROJECT_JOIN_CARD_NOT_SHOWN}: run this from your chat in Orca.`)
  }
  const offerId = recordProjectJoinOffer(deps.store, project.id, {
    botId: bot.id,
    sessionId: bot.sessionId,
    ...chat
  })
  const card = { botId: bot.id, offerId, projectId: project.id, projectName: project.displayName }
  const shown = await host.appendAgentStart(
    destination,
    { body: forkProjectJoinBody(card, bot.name), messageId: `fork-project-join:${offerId}` },
    Date.now()
  )
  if (!shown) {
    throw new Error(
      `${PROJECT_JOIN_CARD_NOT_SHOWN}: this chat changed while Orca was adding the card. Run the same command again.`
    )
  }
  return {
    outcome: 'join-card',
    projectId: project.id,
    projectName: project.displayName,
    chatId: chat.chatId,
    message: `You are not on ${project.displayName}. Your owner now sees a card asking to add you; nothing is filed until they approve it, and their answer comes back as a message. Tell them, then wait.`
  }
}

export async function fileCallerChat(
  deps: ForkFilingDeps,
  caller: ForkCaller,
  named: string
): Promise<ForkFileChatResult> {
  const bot = callingBot(deps.runtime, caller)
  const project = filingProject(deps.store, deps.catalog, named)
  const { chatId, turn, firstOfChat } = await readCallerChatTurn(deps.runtime, bot.sessionId)
  const chat = { chatId, firstOfChat }
  if (!readAssignedBots(deps.store, deps.catalog, project.id).includes(bot.id)) {
    if (!joinsWithoutApproval(turn, project, deps.catalog.getProjects())) {
      return offerJoin(deps, bot, project, chat)
    }
    setBotProject(deps.store, deps.catalog, OWNER_TYPED_IT, {
      botId: bot.id,
      projectId: project.id,
      assigned: true
    })
  }
  return fileChatOnto(deps, bot, project, chat)
}
