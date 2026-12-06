import type { Translate } from '../i18n/mobile-i18n'
import { createNonSecureContextUuid } from '../../../src/shared/identifiers/non-secure-context-uuid'
import type { MobileNativeChatSendIntent } from '../session/native-chat/composer/delivery/mobile-native-chat-send'

/** What Get status sends to a chat as the person's own message, naming its goal when it has one. */
export function forkChatStatusPrompt(t: Translate, goal: string | null | undefined): string {
  const ask = t(
    'fork.getStatus.prompt',
    'Status check: what is the current status of this chat and everything it’s running (tasks, workers, subagents)? Summarize progress against the goal, what’s done, what’s in progress, what’s blocked or waiting on me, and the next steps.'
  )
  const objective = goal?.trim()
  return objective
    ? `${ask}\n\n${t('fork.getStatus.goal', 'Goal: {{goal}}', { goal: objective })}`
    : ask
}

/** Sends the status check through the chat's own send (queued or steered behind a running turn as
 *  a typed message) carrying its own empty inputs, as an offline-queued message does: it takes none
 *  of the draft's chips or skills, and a refusal never puts it in the composer. Resolves false when
 *  it wasn't sent. */
export function sendForkChatStatusCheck(
  send: (text: string, intent?: MobileNativeChatSendIntent) => Promise<boolean>,
  t: Translate,
  goal: string | null | undefined
): Promise<boolean> {
  return send(forkChatStatusPrompt(t, goal), {
    queued: {
      id: createNonSecureContextUuid(),
      images: [],
      files: [],
      skills: [],
      skillOrigin: null
    }
  }).catch(() => false)
}
