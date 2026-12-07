// A bot chat a phone asks for is listed in that phone's own tab view before the reply, so the chat it
// opens next is already there: a reused empty chat the phone closed earlier stays closed for it otherwise.
import type { Bot } from '../../shared/bot-types'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import type { RpcContext } from '../runtime/rpc/core'
import { showBotSessionTab } from './bot-session-tab-show'

/** Bookkeeping, never a gate: the chat exists either way, so a failure leaves the phone's view as it was. */
export async function showBotChatToCaller(
  context: Pick<RpcContext, 'runtime' | 'caller'>,
  bot: Pick<Bot, 'folderWorkspaceId' | 'agent'>,
  sessionId: string
): Promise<{ sessionId: string }> {
  const { runtime, caller } = context
  // A person's phone only: an agent's CLI over a pairing moves no one's view.
  if (caller?.kind !== 'paired-device' || caller.agent === true) {
    return { sessionId }
  }
  const select = () =>
    runtime.selectCreatedMobileSessionTabForClient(
      folderWorkspaceKey(bot.folderWorkspaceId),
      { sessionId },
      caller.deviceId
    )
  try {
    // A chat whose tab publication failed at its start is published again, as its next showing would.
    if (!(await select()) && !(await showBotSessionTab(runtime, bot, sessionId).then(select))) {
      console.warn('[bots] the chat is ready; its tab was not published to show the caller')
    }
  } catch (error) {
    console.warn('[bots] the chat is ready; showing its tab to the caller did not', error)
  }
  return { sessionId }
}
