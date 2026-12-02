// `orca bot memory read --bot <name>`: another bot's memory as it is shared with this bot, marked as
// notes with who wrote each line; the host refuses a bot whose sharing does not allow it.
import type { CommandHandler } from '../dispatch/dispatch'
import { getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { callBots, findBot } from '../bots/bot'
import { FORK_BOT_FILE_HANDLERS } from './bot-file'

export const FORK_BOT_HANDLERS: Record<string, CommandHandler> = {
  ...FORK_BOT_FILE_HANDLERS,
  'bot memory read': async ({ flags, client, json }) => {
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const result = await callBots<{ note: string }>(client, 'bots.memory.read', { botId: bot.id })
    printResult(result, json, (value) => value.note)
  },
  'bot memory search': async ({ flags, client, json }) => {
    const result = await callBots<{ hits: { bot: string; file: string; line: string }[] }>(
      client,
      'bots.fork.searchMemory',
      { query: getRequiredStringFlag(flags, 'query') }
    )
    printResult(result, json, ({ hits }) =>
      hits.length === 0
        ? 'Nothing found in the memory you may read.'
        : hits.map((hit) => `${hit.bot} ${hit.file}: ${hit.line}`).join('\n')
    )
  }
}
