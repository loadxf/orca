// Plan 5.2 (A25): write another bot's SOUL.md, or a skill in its own skills folder. Only the owner
// runs these; the assistant's calls are held as asks and run as the owner once approved. Each change
// goes on the assistant's activity list with what the file held before (A32).
import { lstatSync, mkdirSync, realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import {
  ForkProposeSkill,
  ForkProposeSoul
} from '../../../../shared/fork-assistant/assistant-propose-params'
import { botHomeFolder, botsRootFolder } from '../../../bots/bot-home'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { assertForkOwner } from '../../../fork-bots/fork-owner-only'
import {
  readFileBefore,
  recordActivity,
  textHash
} from '../../../fork-assistant/assistant-activity'
import { defineMethod, type RpcContext } from '../core'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import { writeFileAtomicallyIfUnchanged } from '../../../filesystem/atomic-file-publication'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../fork-assistant/willy-owner-authority'

function applyScopedBotFile(
  home: string,
  directories: string[],
  name: string,
  text: string,
  caller: ReturnType<typeof forkCallerOf>
) {
  const root = realpathSync(botsRootFolder())
  const target = realpathSync(home)
  if (target !== join(root, basename(home))) {
    throw new Error('bot_file_path_changed: the bot home does not match its registered folder.')
  }
  let directory = target
  for (const part of directories) {
    directory = join(directory, part)
    if (!regularEntry(directory)) {
      assertWillyAuthorityCurrent(caller)
      mkdirSync(directory)
    }
    if (realpathSync(directory) !== directory) {
      throw new Error('bot_file_path_changed: the skills folder leaves its registered path.')
    }
  }
  return publishScopedBotFile(join(directory, name), text, caller)
}

function regularEntry(path: string) {
  try {
    return lstatSync(path)
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      throw error
    }
    return null
  }
}

async function publishScopedBotFile(
  path: string,
  text: string,
  caller: ReturnType<typeof forkCallerOf>
) {
  const file = regularEntry(path)
  if (file && !file.isFile()) {
    throw new Error('bot_file_path_changed: the target is not a regular file.')
  }
  const previous = await readFileBefore(path)
  const after = text.endsWith('\n') ? text : `${text}\n`
  if (realpathSync(dirname(path)) !== dirname(path) || regularEntry(path)?.isSymbolicLink()) {
    throw new Error('bot_file_path_changed: the target changed before the write.')
  }
  assertWillyAuthorityCurrent(caller)
  if (
    !writeFileAtomicallyIfUnchanged(path, previous, after, {
      mode: file ? file.mode & 0o777 : undefined
    })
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
    name: 'bots.fork.proposeSoul',
    permission: 'settings-write',
    params: ForkProposeSoul,
    handler: async (params, context) => {
      const caller = forkCallerOf(context)
      assertForkOwner(caller, 'a bot’s soul')
      const bot = botOf(context, params.botId)
      const path = join(botHomeFolder(bot), 'SOUL.md')
      if (willyAuthority(caller, 'bots.fork.proposeSoul')) {
        return applyScopedBotFile(botHomeFolder(bot), [], 'SOUL.md', params.soul, caller)
      }
      return replaceFile(
        path,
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
      const caller = forkCallerOf(context)
      assertForkOwner(caller, 'a bot’s skills')
      const bot = botOf(context, params.botId)
      if (willyAuthority(caller, 'bots.fork.proposeSkill')) {
        return applyScopedBotFile(
          botHomeFolder(bot),
          ['skills', params.skill],
          'SKILL.md',
          params.content,
          caller
        )
      }
      return replaceFile(
        join(botHomeFolder(bot), 'skills', params.skill, 'SKILL.md'),
        params.content,
        `Gave ${bot.name} the skill ${params.skill}${because(params.reason)}`
      )
    }
  })
]
