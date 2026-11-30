// `orca bot file --project <name>` (plan 6.3, decision 4): a bot's chat files itself under a project
// its owner named. Only the chat the caller token belongs to: never another chat, never a worker.
// Named in the chat's first message, that chat is filed; named later, a new chat starts filed there,
// and the bot hands the work over to it, which leaves the request's link in this chat.
import type { Bot } from '../../shared/bot-types'
import type { ForkFileChatResult } from '../../shared/fork-bots/fork-file-chat-types'
import { startBotSession } from '../bots/bot-chat-session'
import { showBotSessionTab } from '../bots/bot-session-tab-show'
import type { ForkStore } from '../fork-store/fork-store'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { listBotChatProjects, setBotChatProject } from './bot-chat-projects'
import { readCallerChatTurn } from './fork-chat-running-turn'
import type { ForkCaller } from './fork-caller'
import { filingProject } from './fork-filing-project'
import type { ForkBotsHost } from './fork-project-bots'

export const FORK_FILE_CHAT_BOT_ONLY = 'fork_file_chat_bot_only'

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
  bot: Bot,
  projectId: string
): Promise<string> {
  const chatId = await startBotSession(runtime, bot)
  await showBotSessionTab(runtime, bot, chatId)
  setBotChatProject(catalog, { chatId, botId: bot.id, projectId })
  return chatId
}

export async function fileCallerChat(
  deps: ForkFilingDeps,
  caller: ForkCaller,
  named: string
): Promise<ForkFileChatResult> {
  const bot = callingBot(deps.runtime, caller)
  const project = filingProject(deps.store, deps.catalog, named)
  const { chatId, firstOfChat } = await readCallerChatTurn(deps.runtime, bot.sessionId)
  const where = { projectId: project.id, projectName: project.displayName }
  const filed = listBotChatProjects(deps.catalog).find((filing) => filing.chatId === chatId)
  if (filed?.projectId === project.id) {
    return {
      outcome: 'filed',
      ...where,
      chatId,
      message: `This chat is already filed under ${project.displayName}.`
    }
  }
  if (firstOfChat) {
    setBotChatProject(deps.catalog, { chatId, botId: bot.id, projectId: project.id })
    return {
      outcome: 'filed',
      ...where,
      chatId,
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
