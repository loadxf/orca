// SOUL changes enter exact owner review. Skill writes keep their separate business authority.
import { mkdir, realpath, writeFile } from 'node:fs/promises'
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
import {
  readRegularFileVersion,
  replaceScopedLocalFile
} from '../../../filesystem/scoped-atomic-file-replacement'
import {
  canonicalBotHome,
  queueSoulReview,
  SOUL_PROPOSAL_METHOD,
  soulRequestHash
} from '../../../fork-assistant/assistant-soul-approval'
import { assistantBotId } from '../../../fork-assistant/assistant-mark'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../fork-assistant/willy-owner-authority'

async function applyScopedBotFile(
  bot: ReturnType<typeof botOf>,
  directories: string[],
  name: string,
  text: string,
  caller: ReturnType<typeof forkCallerOf>
) {
  let directory = await canonicalBotHome(bot)
  for (const part of directories) {
    directory = join(directory, part)
    assertWillyAuthorityCurrent(caller)
    await mkdir(directory, { recursive: true })
    if ((await realpath(directory)) !== directory) {
      throw new Error('bot_file_path_changed: the skills folder leaves its registered path.')
    }
  }
  const path = join(directory, name)
  const previous = await readRegularFileVersion(path)
  const after = text.endsWith('\n') ? text : `${text}\n`
  if (
    !(await replaceScopedLocalFile(
      path,
      previous,
      after,
      async () => {
        if ((await realpath(directory)) !== directory) {
          throw new Error('bot_file_path_changed: the skills folder changed before the write.')
        }
      },
      () => assertWillyAuthorityCurrent(caller)
    ))
  ) {
    throw new Error('bot_file_changed: the file changed before the write.')
  }
  return { path, previous: null }
}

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
    name: SOUL_PROPOSAL_METHOD,
    permission: 'settings-write',
    params: ForkProposeSoul,
    handler: async (params, context) => {
      const caller = forkCallerOf(context)
      const authority = willyAuthority(caller, SOUL_PROPOSAL_METHOD)
      if (
        caller.kind !== 'bot' ||
        !context.localAgentSocket ||
        context.caller?.kind !== 'local-cli' ||
        context.pairedDeviceId !== undefined ||
        (context.callerScope !== undefined && context.callerScope.kind !== 'owner')
      ) {
        throw new Error('A SOUL draft requires the assistant’s local chat or an active task grant.')
      }
      const bot = botOf(context, params.botId)
      if (
        !authority &&
        (caller.agent ||
          (caller.botId !== assistantBotId() && !(caller.botId === bot.id && bot.firstRun)))
      ) {
        throw new Error(
          'A SOUL draft requires an assistant, the bot’s own setup chat, or an active task grant.'
        )
      }
      return queueSoulReview(
        context.runtime,
        bot,
        params.soul,
        {
          actor: caller.botId,
          actorSessionId: caller.sessionId,
          actorKind: caller.agent ? 'worker' : 'bot',
          request: soulRequestHash(authority?.request.requestId ?? `draft:${caller.sessionId}`),
          grantId: authority?.grantId ?? null
        },
        () => assertWillyAuthorityCurrent(caller)
      )
    }
  }),
  defineMethod({
    name: 'bots.fork.proposeSkill',
    permission: 'settings-write',
    params: ForkProposeSkill,
    handler: async (params, context) => {
      const caller = forkCallerOf(context)
      assertForkOwner(caller, 'a bot’s skills')
      const bot = botOf(context, params.botId)
      if (willyAuthority(caller, 'bots.fork.proposeSkill')) {
        return applyScopedBotFile(bot, ['skills', params.skill], 'SKILL.md', params.content, caller)
      }
      return replaceFile(
        join(botHomeFolder(bot), 'skills', params.skill, 'SKILL.md'),
        params.content,
        `Gave ${bot.name} the skill ${params.skill}${because(params.reason)}`
      )
    }
  })
]
