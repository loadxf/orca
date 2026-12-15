// `orca bot composio …`: the bot asks Orca for its next Composio setup card.
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { callBots } from './bot'

function callerSessionId(): string {
  const id = readInjectedAgentSessionId()
  if (!id) {
    throw new RuntimeClientError('invalid_argument', "Run this from a bot's chat.")
  }
  return id
}

export const BOT_COMPOSIO_HANDLERS: Record<string, CommandHandler> = {
  'bot composio add': async ({ client, flags, json }) => {
    const result = await callBots<{ added: boolean; message?: string }>(
      client,
      'bots.composio.add',
      { botId: getRequiredStringFlag(flags, 'bot') }
    )
    printResult(result, json, (value) => value.message ?? 'Composio was added to the bot.')
  },
  'bot composio decline-key': async ({ client, flags, json }) => {
    const promptId = getOptionalStringFlag(flags, 'prompt')
    const result = await callBots(client, 'bots.composio.declineKey', {
      botId: getRequiredStringFlag(flags, 'bot'),
      ...(promptId ? { promptId } : {})
    })
    printResult(result, json, () => 'The credential prompt was declined.')
  },
  'bot composio prompt': async ({ client, flags, json }) => {
    const result = await callBots<{ credentialPromptId?: string }>(client, 'bots.composio.status', {
      botId: getRequiredStringFlag(flags, 'bot')
    })
    printResult(
      { ...result, result: { promptId: result.result.credentialPromptId ?? null } },
      json,
      (value) => value.promptId ?? 'No Composio credential prompt is pending.'
    )
  },
  'bot composio project': async ({ client, json }) => {
    const result = await callBots<{ project: string | null }>(
      client,
      'bots.composio.key',
      undefined
    )
    printResult(
      { ...result, result: { project: result.result.project } },
      json,
      (value) => value.project ?? 'No Composio project is connected.'
    )
  },
  'bot composio remove-key': async ({ client, flags, json }) => {
    const result = await callBots(client, 'bots.composio.removeKey', {
      project: getRequiredStringFlag(flags, 'project'),
      alsoEvents: flags.get('also-events') === true
    })
    printResult(result, json, () => 'The Composio key was removed.')
  },
  'bot composio events': async ({ client, flags, json }) => {
    const config = getOptionalStringFlag(flags, 'config')
    const result = await callBots<{ message: string }>(client, 'bots.composio.events', {
      callerSessionId: callerSessionId(),
      hookId: getRequiredStringFlag(flags, 'hook'),
      trigger: getRequiredStringFlag(flags, 'trigger'),
      ...(config ? { config } : {})
    })
    printResult(result, json, (value) => value.message)
  },
  'bot composio setup': async ({ client, flags, json }) => {
    const app = getOptionalStringFlag(flags, 'app')
    const name = getOptionalStringFlag(flags, 'name')
    const result = await callBots<{ card: string | null; message: string }>(
      client,
      'bots.composio.setup',
      { callerSessionId: callerSessionId(), ...(app ? { app } : {}), ...(name ? { name } : {}) }
    )
    printResult(result, json, (value) => value.message)
  }
}
