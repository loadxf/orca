import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

/** Fork bot commands, listed with Orca's own `orca bot` commands. */
export const FORK_BOT_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['bot', 'file'],
    summary: 'File this chat under one of your owner’s projects, when they name it',
    usage: 'orca bot file --project <name or id> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'project'],
    notes: [
      "Run it from a bot's own chat, once, when your owner names the project this conversation's work is for. Named in the chat's first message, this chat is filed; named later, a new chat is filed there and the command says how to hand the work to it.",
      'Two projects with one name are refused and listed: ask your owner which, then pass its id.'
    ]
  }
]
