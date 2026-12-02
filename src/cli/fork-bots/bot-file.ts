// `orca bot file --project <name>`: the calling bot chat files itself (or a new chat) under a
// project; the host decides which chat from the caller token, never from anything the bot names.
import type { ForkFileChatResult } from '../../shared/fork-bots/fork-file-chat-types'
import type { CommandHandler } from '../dispatch/dispatch'
import { getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { callBots } from '../bots/bot'

export const FORK_BOT_FILE_HANDLERS: Record<string, CommandHandler> = {
  'bot file': async ({ flags, client, json }) => {
    const result = await callBots<ForkFileChatResult>(client, 'bots.fork.fileChat', {
      project: getRequiredStringFlag(flags, 'project')
    })
    printResult(result, json, (value) => value.message)
  }
}
