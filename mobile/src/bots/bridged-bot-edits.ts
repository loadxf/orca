import type { RpcEnvelopeFields } from '../transport/rpc/rpc-envelope-fields'
import type { RpcResponse } from '../transport/rpc/rpc-wire-types'
import { botAvatarUpload, botUpdate } from './bot-sheet-operations'
import { publishHostBot } from './host-bot-store'
import { hostBotsKey } from './host-bots-read'

const BOT_EDITS = [botUpdate, botAvatarUpload]

/** A bot edit a WebView page sent through the shell, seen as its reply passes back. The page applies it
 *  in its own JS world; this applies it to the phone's rows of that bot on the computer that answered:
 *  the paired desktop, or the relayed server the request's envelope named. A relayed server sends no
 *  bots notice, so nothing else would redraw them. */
export function publishBridgedBotEdit(
  pairedHostId: string,
  method: string,
  envelope: RpcEnvelopeFields | undefined,
  reply: RpcResponse
): void {
  const edit = BOT_EDITS.find((operation) => operation.operation.method === method)
  if (!edit || !reply.ok) {
    return
  }
  let bot
  try {
    bot = edit.interpret(reply).bot
  } catch {
    // A reply the page can't read either: it reports that itself, and the rows keep what they had.
    return
  }
  const executionHost = envelope?.executionHost
  publishHostBot(
    hostBotsKey(pairedHostId, typeof executionHost === 'string' ? executionHost : undefined),
    bot
  )
}
