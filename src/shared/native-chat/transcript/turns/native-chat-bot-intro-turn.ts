import type { NativeChatMessage } from '../../native-chat-types'
import type { NativeChatTurnStatus } from './native-chat-turn-status'

/** A new bot's first turn when it only greeted: the intro already shows its start time, so its
 *  bar and response actions don't draw. One that ran tools (an import) or failed keeps them.
 *  Desktop and mobile both read it. */
export function nativeChatBotIntroTurn(
  input: {
    turnKeys: readonly (string | undefined)[]
    turnStatuses: {
      completedByTurn: Readonly<Record<string, Pick<NativeChatTurnStatus, 'verdict'>>>
    }
  },
  messages: readonly NativeChatMessage[]
): string | undefined {
  const { turnKeys, turnStatuses } = input
  const kickoff = messages.findIndex((message) => message.orcaNotice === 'bot-created')
  const key = kickoff === -1 ? undefined : turnKeys[kickoff]
  if (key === undefined) {
    return undefined
  }
  const verdict = turnStatuses.completedByTurn[key]?.verdict
  const ranTools = messages.some(
    (message, index) =>
      turnKeys[index] === key && message.blocks.some((block) => block.type === 'tool-call')
  )
  return ranTools || (verdict !== undefined && verdict !== 'success') ? undefined : key
}
