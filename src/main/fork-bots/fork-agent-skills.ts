// Agents take on their bot's skills (plan 5.4): an agent a bot's chat started loads, from one folder
// Orca keeps outside the bot's home, links to the bot's own skills and to its linked projects' skills
// that are switched on (fork-bot-skill-switches). Brought up to date at each of the agent's launches.
import { basename, join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import type { Repo } from '../../shared/repository/repo-types'
import type { LinkedSkills } from '../native-chat/native-chat-skill-roots'
import { getProfileUserDataPath } from '../orca-profiles/profile-storage-paths'
import { botHomeFolder } from '../bots/bot-home'
import { readBotOwnSkills } from '../bots/bot-own-skills'
import { botLinkedSkillsFolder, linkedSkillProjects } from '../bots/bot-skill-projects'

/** The folder the bot's agents load skills from; its chats keep their own (botLinkedSkillsFolder). */
export function botAgentSkillsFolder(botId: string): string {
  return join(getProfileUserDataPath(), 'bot-agent-skills', basename(botLinkedSkillsFolder(botId)))
}

/** The agent's skills: the bot's own and its switched-on project skills, linked for this launch. */
export async function forkAgentLinkedSkills(
  bot: Bot,
  repos: readonly Repo[]
): Promise<LinkedSkills> {
  const home = botHomeFolder(bot)
  const own = (await readBotOwnSkills(home)).skills
  const linked = await linkedSkillProjects(bot, repos, botAgentSkillsFolder(bot.id), own)
  return own.length === 0
    ? linked
    : {
        ...linked,
        projects: [
          {
            name: `${bot.name}'s own skills`,
            repoPath: home,
            skills: own.map(({ name, description, skillFile }) => ({
              name,
              description,
              skillFile
            }))
          },
          ...linked.projects
        ]
      }
}
