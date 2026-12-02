// A handoff or question one bot sends another by name opens a new chat for the receiving bot, as
// `--chat new` does, instead of landing in its Home Chat (plan decision 25). The owner's own mail,
// status notes, item mail, a bot's mail to itself and group sessions keep their old routes.
import { botOfAddress, parseBotAddress } from '../../shared/bot-roster'
import { isBotGroupMemberSession } from '../../shared/bots/bot-group'
import type { OrchestrationPartyIdentity } from '../../shared/orchestration/mailbox/orchestration-party-identity'
import { botOfSession } from '../bots/bot-session-tabs'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { creatorSession } from '../runtime/rpc/methods/orchestration/messaging/bot-recipient'

/** Whether mail with no `--chat` defaults to a new chat on the bot it names. The sending chat is the
 *  caller's own, or for a worker the chat that started it, as Orca reads who sends a request. */
export function opensBotRequestChat(
  runtime: OrcaRuntimeService,
  mail: {
    to: string
    sender: OrchestrationPartyIdentity
    callerSessionId: string | undefined
    params: { type?: string; item?: string }
  }
): boolean {
  const { to, params } = mail
  const name = parseBotAddress(to)
  if (name === null || params.item !== undefined) {
    return false
  }
  if (params.type !== 'handoff' && params.type !== 'question') {
    return false
  }
  const receiving = botOfAddress(runtime.bots.list(), name)
  const creator = creatorSession(runtime.getOrchestrationDb(), mail.sender)
  const sending = creator.dispatchId ? creator.sessionId : (mail.callerSessionId ?? null)
  if (!receiving || !sending || isBotGroupMemberSession(sending)) {
    return false
  }
  const sender = botOfSession(runtime.bots, sending)
  return sender !== null && sender.id !== receiving.id
}
