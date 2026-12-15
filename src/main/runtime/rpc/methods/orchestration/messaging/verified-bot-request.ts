import { parseOrcaSessionAddress } from '../../../../../../shared/agent-session/identity/orca-session-address'
import { getStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { createHash } from 'node:crypto'
import type { Bot } from '../../../../../../shared/bot-types'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../../../fork-assistant/willy-owner-authority'
import { OrchestrationError } from '../../../../orchestration/orchestration-error'
import type { BotRequestPurpose } from '../../../../../bots/bot-request-policy'
import { willyDelegation } from '../../../../../fork-assistant/willy-delegation'
import type { SendBotRequestArgs } from './bot-request-admission'
import { hasWillyProviderFence } from '../../../../../fork-assistant/assistant-owner-input'

export function verifiedBotRequest(
  args: Pick<SendBotRequestArgs, 'forkCaller' | 'acting' | 'pairedSender' | 'params'>,
  target: Bot,
  purpose: BotRequestPurpose
) {
  const { acting, params } = args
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
    (!verified || !hasWillyProviderFence(target.agent) || purpose !== 'handoff')
  ) {
    throw new OrchestrationError(
      'assistant_delegation_refused',
      'This handoff needs a local bot chat with an isolated provider and a verified request.'
    )
  }
  return { authority, verified }
}

export function mintHandoffGrant({
  requestId,
  originSessionId,
  address,
  botId,
  messageId,
  params
}: {
  requestId: string | undefined
  originSessionId: string | undefined
  address: string | null
  botId: string
  messageId: string
  params: SendBotRequestArgs['params']
}) {
  if (!params.delegation) {
    return undefined
  }
  const ledger = willyDelegation()
  const sessionId = parseOrcaSessionAddress(address)
  const destination = sessionId && getStructuredAgentSessionHost()?.deps.store.getRecord(sessionId)
  if (
    !ledger ||
    !requestId ||
    !sessionId ||
    !destination ||
    destination.location.executionHostId !== LOCAL_EXECUTION_HOST_ID ||
    destination.location.wslDistro ||
    !hasWillyProviderFence(destination.provider)
  ) {
    throw new OrchestrationError(
      'assistant_delegation_refused',
      'The handoff did not resolve to one local chat with an isolated provider.'
    )
  }
  return ledger.create(
    requestId,
    { kind: 'handoff', botId, messageId, sessionId },
    JSON.stringify([params.subject, params.body ?? '']),
    params.delegation,
    undefined,
    originSessionId
  )
}
