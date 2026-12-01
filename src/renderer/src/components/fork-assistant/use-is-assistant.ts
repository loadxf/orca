import { useForkBotsSettings } from '../fork-bots/use-fork-bots-settings'

/** Whether this bot is the assistant (decision 33); false until the fork settings first answer. */
export function useIsAssistant(botId: string): boolean {
  return useForkBotsSettings()?.assistantBotId === botId
}
