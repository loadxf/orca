// `orca bot propose-soul` and `orca bot propose-skill`: change another bot's soul, or give it a skill.
// From the assistant these wait for the owner's OK; from the owner they write the file.
import { readFile } from 'node:fs/promises'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printIfHeld, printResult } from '../output/command-result-output'
import { callBots, findBot } from '../bots/bot'
import type { Bot } from '../../shared/bot-types'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  DELEGATION_CONTROL_PROPOSAL,
  DelegationControlProposal
} from '../../shared/fork-assistant/delegation-control-approval'

const wrote = (value: { path?: string }) => `Wrote ${value.path ?? 'the file'}.`

export const FORK_BOT_PROPOSE_HANDLERS: Record<string, CommandHandler> = {
  'bot settings delegation': async ({ flags, client, json }) => {
    const action = getRequiredStringFlag(flags, 'action')
    if (action !== 'enable' && action !== 'disable' && action !== 'revoke') {
      throw new RuntimeClientError('invalid_argument', 'Use enable, disable, or revoke.')
    }
    const change = DelegationControlProposal.parse(
      action === 'revoke'
        ? { action, grantId: getRequiredStringFlag(flags, 'grant-id') }
        : { action: 'setEnabled', enabled: action === 'enable' }
    )
    const result = await callBots(client, DELEGATION_CONTROL_PROPOSAL, change)
    printResult(result, json, () => 'Waiting for your owner’s approval in Orca.')
  },
  'bot settings project': async ({ flags, client, json }) => {
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const action = getRequiredStringFlag(flags, 'action')
    if (action !== 'add' && action !== 'remove') {
      throw new RuntimeClientError('invalid_argument', 'Use add or remove.')
    }
    const result = await callBots(client, 'bots.fork.setBotProject', {
      botId: bot.id,
      projectId: getRequiredStringFlag(flags, 'project-id'),
      assigned: action === 'add'
    })
    printResult(result, json, () => `Saved project membership for ${bot.name}.`)
  },
  'bot settings skill': async ({ flags, client, json }) => {
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const action = getRequiredStringFlag(flags, 'action')
    if (action !== 'enable' && action !== 'disable') {
      throw new RuntimeClientError('invalid_argument', 'Use enable or disable.')
    }
    const result = await callBots(client, 'bots.fork.setBotSkill', {
      botId: bot.id,
      repoId: getRequiredStringFlag(flags, 'repo-id'),
      skill: getRequiredStringFlag(flags, 'skill'),
      on: action === 'enable'
    })
    printResult(result, json, () => `Saved the project skill setting for ${bot.name}.`)
  },
  'bot model set': async ({ flags, client, json }) => {
    const model = getOptionalStringFlag(flags, 'model')
    const effort = getOptionalStringFlag(flags, 'effort')
    if (!model && !effort) {
      throw new RuntimeClientError('invalid_argument', 'Pass --model, --effort, or both.')
    }
    const bot = await findBot(client, getRequiredStringFlag(flags, 'bot'))
    const result = await callBots<{ bot: Bot }>(client, 'bots.update', {
      botId: bot.id,
      updates: {},
      launchSelection: { model, effort }
    })
    if (printIfHeld(result, json)) {
      return
    }
    const saved = result.result.bot.launch
    if ((model && saved?.model !== model) || (effort && saved?.options?.effort !== effort)) {
      throw new RuntimeClientError('invalid_argument', 'Orca did not save that model or effort.')
    }
    printResult(result, json, () => `Updated launch defaults for ${bot.name}.`)
  },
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
