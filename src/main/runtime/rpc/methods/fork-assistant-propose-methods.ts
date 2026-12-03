// Plan 5.2 (A25): write another bot's SOUL.md, or a skill in its own skills folder. Only the owner
// runs these; the assistant's calls are held as asks and run as the owner once approved. Each change
// goes on the assistant's activity list with what the file held before (A32).
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  ForkProposeSkill,
  ForkProposeSoul
} from '../../../../shared/fork-assistant/assistant-propose-params'
import { botHomeFolder } from '../../../bots/bot-home'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { assertForkOwner } from '../../../fork-bots/fork-owner-only'
import {
  readFileBefore,
  recordActivity,
  textHash
} from '../../../fork-assistant/assistant-activity'
import { defineMethod, type RpcContext } from '../core'

function botOf(context: RpcContext, botId: string) {
  const bot = context.runtime.bots.list().find((entry) => entry.id === botId)
  if (!bot) {
    throw new Error('bot_not_found: there is no such bot on this computer.')
  }
  return bot
}

/** Writes the file and returns what it held before; the activity list can put it back. */
async function replaceFile(
  path: string,
  text: string,
  why: string
): Promise<{ path: string; previous: string | null }> {
  const previous = await readFileBefore(path)
  const after = text.endsWith('\n') ? text : `${text}\n`
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, after, 'utf8')
  recordActivity({ line: why, undo: { path, previous, afterHash: textHash(after) } })
  return { path, previous }
}

const because = (reason: string | undefined) => (reason ? `: ${reason}` : '')

export const FORK_ASSISTANT_PROPOSE_METHODS = [
  defineMethod({
    name: 'bots.fork.proposeSoul',
    permission: 'settings-write',
    params: ForkProposeSoul,
    handler: async (params, context) => {
      assertForkOwner(forkCallerOf(context), 'a bot’s soul')
      const bot = botOf(context, params.botId)
      return replaceFile(
        join(botHomeFolder(bot), 'SOUL.md'),
        params.soul,
        `Changed ${bot.name}'s SOUL.md${because(params.reason)}`
      )
    }
  }),
  defineMethod({
    name: 'bots.fork.proposeSkill',
    permission: 'settings-write',
    params: ForkProposeSkill,
    handler: async (params, context) => {
      assertForkOwner(forkCallerOf(context), 'a bot’s skills')
      const bot = botOf(context, params.botId)
      return replaceFile(
        join(botHomeFolder(bot), 'skills', params.skill, 'SKILL.md'),
        params.content,
        `Gave ${bot.name} the skill ${params.skill}${because(params.reason)}`
      )
    }
  })
]
