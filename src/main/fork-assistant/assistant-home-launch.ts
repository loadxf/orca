// Decision 35 and plan 8: nothing but Orca and the owner starts a chat in the assistant's home. A chat
// there is given its memory (the preamble is chosen by folder), so one started by anything else, such
// as `orca agent launch` into the folder, could read it. Checked on every launch and relaunch.
import type { ForkCallerGrant } from '../fork-bots/fork-caller-tokens'
import { isAssistantBot } from './assistant-mark'

export const ASSISTANT_HOME_CLOSED =
  'assistant_home_closed: only Orca and you start a chat in the assistant’s home. Ask the assistant through a request instead.'

/** `grant`: what Orca recorded for this chat (its own chats, its Home chat, its workers). `orcaRun`:
 *  Orca's own background run of the bot (Tidy-up, Look around). */
export function assertAssistantHomeLaunch(
  bot: { id: string } | null,
  grant: ForkCallerGrant | null,
  orcaRun: boolean,
  isAssistant: (botId: string) => boolean = isAssistantBot
): void {
  if (!bot || orcaRun || !isAssistant(bot.id) || grant?.botId === bot.id) {
    return
  }
  throw new Error(ASSISTANT_HOME_CLOSED)
}
