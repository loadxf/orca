// Plan 5.2 (A25): write another bot's SOUL.md, or a skill in its own skills folder. Only the owner
// runs these; the assistant's calls are held as asks and run as the owner once approved.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  ForkProposeSkill,
  ForkProposeSoul
} from '../../../../shared/fork-assistant/assistant-propose-params'
import { botHomeFolder } from '../../../bots/bot-home'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { assertForkOwner } from '../../../fork-bots/fork-owner-only'
import { defineMethod, type RpcContext } from '../core'

function botOf(context: RpcContext, botId: string) {
  const bot = context.runtime.bots.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new Error('bot_not_found: there is no such bot on this computer.')
  }
  return bot
}

/** Writes the file and returns what it held before, so the change can be undone. */
async function replaceFile(
  path: string,
  text: string
): Promise<{ path: string; previous: string | null }> {
  const previous = await readFile(path, 'utf8').catch(() => null)
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, text.endsWith('\n') ? text : `${text}\n`, 'utf8')
  return { path, previous }
}

export const FORK_ASSISTANT_PROPOSE_METHODS = [
  defineMethod({
    name: 'bots.fork.proposeSoul',
    permission: 'settings-write',
    params: ForkProposeSoul,
    handler: async (params, context) => {
      assertForkOwner(forkCallerOf(context), 'a bot’s soul')
      return replaceFile(join(botHomeFolder(botOf(context, params.botId)), 'SOUL.md'), params.soul)
    }
  }),
  defineMethod({
    name: 'bots.fork.proposeSkill',
    permission: 'settings-write',
    params: ForkProposeSkill,
    handler: async (params, context) => {
      assertForkOwner(forkCallerOf(context), 'a bot’s skills')
      const home = botHomeFolder(botOf(context, params.botId))
      return replaceFile(join(home, 'skills', params.skill, 'SKILL.md'), params.content)
    }
  })
]
