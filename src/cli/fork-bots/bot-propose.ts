// `orca bot propose-soul` and `orca bot propose-skill`: change another bot's soul, or give it a skill.
// From the assistant these wait for the owner's OK; from the owner they write the file.
import { readFile } from 'node:fs/promises'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { callBots, findBot } from '../bots/bot'

const wrote = (value: { path?: string }) => `Wrote ${value.path ?? 'the file'}.`

export const FORK_BOT_PROPOSE_HANDLERS: Record<string, CommandHandler> = {
  'bot propose-soul': async ({ flags, client, json }) => {
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const soul = await readFile(getRequiredStringFlag(flags, 'file'), 'utf8')
    const reason = getOptionalStringFlag(flags, 'reason')
    const result = await callBots<{ path?: string }>(client, 'bots.fork.proposeSoul', {
      botId: bot.id,
      soul,
      ...(reason ? { reason } : {})
    })
    printResult(result, json, wrote)
  },
  'bot propose-skill': async ({ flags, client, json }) => {
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const content = await readFile(getRequiredStringFlag(flags, 'file'), 'utf8')
    const reason = getOptionalStringFlag(flags, 'reason')
    const result = await callBots<{ path?: string }>(client, 'bots.fork.proposeSkill', {
      botId: bot.id,
      skill: getRequiredStringFlag(flags, 'skill'),
      content,
      ...(reason ? { reason } : {})
    })
    printResult(result, json, wrote)
  }
}
