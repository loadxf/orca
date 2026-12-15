import type { BotUpdateParams } from '../../../../shared/rpc-contract/bots-params'
import type { Bot } from '../../../../shared/bot-types'
import { ownerOnly } from './bots-caller-gates'
import { assertForkBotAgentFenceable } from '../../../fork-bots/fork-fenceable-agents'
import { dropUnreadBotRequests } from './orchestration/messaging/bot-request-outcome'
import { releaseHeldBotMail } from '../../../bots/bot-paused-mail'
import { InvalidArgumentError, type RpcContext } from '../core'
import { relinkBotSkills } from '../../../bots/bot-skill-projects'
import { linkBotOwnSkills } from '../../../bots/bot-own-skills'
import { botHomeFolder } from '../../../bots/bot-home'
import { isOwnerRpcCaller } from '../../../fork-pairing/owner-caller'
import { humanBotUpdate } from '../../../fork-assistant/assistant-explicit-approval'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../fork-assistant/willy-owner-authority'
import { assistantOwnerUsesSharedRoute } from '../../../fork-assistant/assistant-owner-turn'
import { resolveBotLaunchSelection } from './bot-launch-selection'
import { isDeepStrictEqual } from 'node:util'

export async function updateBot(
  params: BotUpdateParams,
  context: RpcContext,
  assertTarget?: (bot: Bot) => void
) {
  const human = humanBotUpdate(params.updates)
  if (human) {
    ownerOnly(context, human)
  }
  assertForkBotAgentFenceable(params.botId, params.updates.agent)
  const caller = forkCallerOf(context)
  if (
    params.updates.paused !== undefined &&
    caller.kind === 'bot' &&
    (caller.agent || caller.botId !== params.botId) &&
    !willyAuthority(caller, 'bots.update') &&
    !assistantOwnerUsesSharedRoute(context) &&
    !assertTarget
  ) {
    throw new InvalidArgumentError('Pausing another bot requires a verified owner request.')
  }
  const ownLaunchReset =
    caller.kind === 'bot' &&
    caller.botId === params.botId &&
    !caller.agent &&
    params.updates.launch === null
  if (
    (params.launchSelection || (params.updates.launch !== undefined && !ownLaunchReset)) &&
    !isOwnerRpcCaller(context.caller) &&
    !willyAuthority(caller, 'bots.update') &&
    !assistantOwnerUsesSharedRoute(context)
  ) {
    throw new InvalidArgumentError(
      'Changing a bot’s launch settings requires a verified owner request.'
    )
  }
  let edit: Parameters<typeof context.runtime.bots.update>[1] = params.updates
  if (params.launchSelection) {
    if (Object.keys(params.updates).length > 0) {
      throw new InvalidArgumentError('Set the model and effort separately from other bot settings.')
    }
    const previous = context.runtime.bots.list().find(({ id }) => id === params.botId)
    if (!previous) {
      throw new InvalidArgumentError('There is no such bot on this computer.')
    }
    const launch = await resolveBotLaunchSelection(
      context.runtime,
      previous,
      params.launchSelection
    )
    edit = (current) => {
      assertWillyAuthorityCurrent(caller)
      if (current.agent !== previous.agent || !isDeepStrictEqual(current.launch, previous.launch)) {
        throw new InvalidArgumentError('The bot’s launch settings changed. Read them and retry.')
      }
      return { launch }
    }
  } else if (assertTarget || willyAuthority(caller, 'bots.update')) {
    edit = (current) => {
      assertWillyAuthorityCurrent(caller)
      assertTarget?.(current)
      return params.updates
    }
  }
  const bot = await context.runtime.bots.update(params.botId, edit)
  if (params.updates.skillProjects !== undefined) {
    // Replies after the links and caches change, so a `/` menu opened next lists them.
    await relinkBotSkills(bot, context.runtime.listRepos())
  }
  if (params.updates.agent !== undefined) {
    void linkBotOwnSkills(botHomeFolder(bot)).catch(() => {})
  }
  if (params.updates.paused === true) {
    await dropUnreadBotRequests(context.runtime, bot.id, 'paused')
  } else if (params.updates.paused === false && !bot.paused) {
    // Every resume, not only a seen transition: a pause still being saved reads as unpaused here.
    releaseHeldBotMail(context.runtime, bot)
  }
  const { removeMember, removeMembers = [], addMembers = [] } = params.updates
  // Who can ask decides who may make this host run commands, so the device that changed it is kept on record.
  const changes = [
    ...[...(removeMember ? [removeMember] : []), ...removeMembers].map((key) => ({
      change: 'removed',
      key
    })),
    ...addMembers.map((member) => ({ change: 'added', key: member }))
  ]
  for (const { change, key } of changes) {
    console.info(`[bots] person ${change} ${change === 'added' ? 'to' : 'from'} Who can ask`, {
      botId: params.botId,
      source: key.source ?? 'slack',
      memberId: key.id,
      deviceId: context.pairedDeviceId ?? null
    })
  }
  return { bot }
}
