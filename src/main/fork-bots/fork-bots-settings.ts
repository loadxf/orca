// The owner's fork bots settings in one read, for the app's settings pages.
import type {
  ForkBotsSettings,
  ForkProjectBotsSettings
} from '../../shared/fork-bots/fork-bots-settings-types'
import type { ForkStore } from '../fork-store/fork-store'
import { readDefaultComputer, readProjectComputerChoice } from './fork-computers'
import { readProjectBotIds, type ForkBotsHost } from './fork-project-bots'
import { readProjectInstructions } from './fork-project-instructions'
import { readBotReportsTo, readProjectHierarchySettings } from './fork-project-hierarchy'
import { readAllBotAgentRules } from './fork-bot-agent-rules'
import { readAllBotSkillsOff } from './fork-bot-skill-switches'
import { readAllBotClaudePlugins, readAllBotCodexPluginsOff } from './fork-bot-plugins'
import { readAllBotMemoryAgentsOff, readAllBotMemorySharing } from './fork-memory-sharing'
import { assistantBotId } from '../fork-assistant/assistant-mark'
import { listArchivedChatIds } from './fork-chat-archive'
import { listBotChatProjectsFromStore } from './bot-chat-projects'

function readProjectBotsSettings(
  store: ForkStore,
  host: ForkBotsHost,
  projectId: string,
  liveBots: ReadonlySet<string>
): ForkProjectBotsSettings {
  return {
    computer: readProjectComputerChoice(store, projectId),
    botIds: readProjectBotIds(store, projectId).filter((id) => liveBots.has(id)),
    instructions: readProjectInstructions(store, projectId),
    ...readProjectHierarchySettings(store, host, projectId)
  }
}

function isUnset(settings: ForkProjectBotsSettings): boolean {
  return (
    settings.computer === null &&
    settings.botIds.length === 0 &&
    settings.instructions === '' &&
    settings.leaderBotId === null &&
    Object.keys(settings.reportsTo).length === 0
  )
}

export function readForkBotsSettings(store: ForkStore, host: ForkBotsHost): ForkBotsSettings {
  const liveBots = new Set(host.getBots().map((bot) => bot.id))
  const projects: ForkBotsSettings['projects'] = {}
  for (const project of host.getProjects()) {
    const settings = readProjectBotsSettings(store, host, project.id, liveBots)
    if (!isUnset(settings)) {
      projects[project.id] = settings
    }
  }
  const chatProjects: Record<string, string> = {}
  for (const filing of listBotChatProjectsFromStore(store)) {
    chatProjects[filing.chatId] = filing.projectId
  }
  return {
    defaultComputer: readDefaultComputer(store),
    projects,
    botReportsTo: readBotReportsTo(store, host),
    botAgentRules: readAllBotAgentRules(store, host),
    botSkillsOff: readAllBotSkillsOff(store, host),
    botClaudePlugins: readAllBotClaudePlugins(store, host),
    botCodexPluginsOff: readAllBotCodexPluginsOff(store, host),
    botMemorySharing: readAllBotMemorySharing(store, host),
    botMemoryAgentsOff: readAllBotMemoryAgentsOff(store, host),
    assistantBotId: assistantBotId(store),
    archivedChatIds: listArchivedChatIds(store),
    chatProjects
  }
}
