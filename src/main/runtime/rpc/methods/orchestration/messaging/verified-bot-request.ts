import { createHash } from 'node:crypto'
import type { Bot } from '../../../../../../shared/bot-types'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../../../fork-assistant/willy-owner-authority'
import { OrchestrationError } from '../../../../orchestration/orchestration-error'
import type { BotRequestPurpose } from '../../../../../bots/bot-request-policy'
import type { SendBotRequestArgs } from './bot-request-admission'

export function verifiedBotRequest(
  args: Pick<SendBotRequestArgs, 'forkCaller' | 'acting' | 'pairedSender' | 'params' | 'receiving'>,
  target: Bot,
  purpose: BotRequestPurpose
) {
  const { acting, receiving, params } = args
  const authority = willyAuthority(args.forkCaller, 'orchestration.send')
  const verified =
    authority?.grantId === null &&
    args.forkCaller.kind === 'bot' &&
    args.forkCaller.sessionId === acting.sessionId &&
    acting.turn.requestIds.length === 0 &&
    acting.bot?.id === args.forkCaller.botId &&
    !args.pairedSender
      ? {
          rootKey: `verified-owner:${createHash('sha256').update(authority.request.requestId).digest('hex')}`,
          assertCurrent: () => assertWillyAuthorityCurrent(args.forkCaller)
        }
      : undefined
  if (verified && purpose === 'handoff' && target.id === acting.bot?.id) {
    throw new OrchestrationError('handover_loop', 'A verified handoff must go to a different bot.')
  }
  if (
    params.delegation &&
    (!verified || !receiving.newChat || target.agent !== 'claude' || purpose !== 'handoff')
  ) {
    throw new OrchestrationError(
      'assistant_delegation_refused',
      'This handoff needs a new local Claude bot chat and a verified request.'
    )
  }
  return { authority, verified }
}
