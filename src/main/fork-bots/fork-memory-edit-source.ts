// A bot's own memory edit through Orca's command (plan 9.4): the lines it writes carry whom its running
// turn acts for, as a turn end marks the lines a bot writes itself, so a line written for someone other
// than the owner is not shared with other bots and its history row names that source.
import {
  applyBotMemoryChange,
  botMemoryChange,
  type BotMemoryChange,
  tagBotMemoryChanges
} from '../../shared/bot-memory-lines'
import { botMemorySourceLabel, botMemorySourcesOf } from '../../shared/bots/bot-memory-source'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { NO_RUNNING_TURN, readRunningTurn } from './fork-chat-running-turn'
import type { ForkMemoryChanger } from './fork-memory-access'

/** Whom the changer's edit is for: null for the owner, or a bot turn its owner opened. */
export async function forkMemoryEditSource(
  runtime: OrcaRuntimeService,
  by: ForkMemoryChanger
): Promise<string | null> {
  if (by.kind === 'owner') {
    return null
  }
  const turn = await readRunningTurn(runtime, by.sessionId)
  if (!turn) {
    // Outside a turn nothing says whom the edit is for, and an unmarked line would be shared.
    throw new Error(
      `${NO_RUNNING_TURN}: a bot changes its memory with this command only in a turn.`
    )
  }
  return botMemorySourceLabel([botMemorySourcesOf(turn.messages.map(({ body }) => body))])
}

/** A bot's edit, with the lines it writes marked as a turn end marks them. */
export function withForkMemorySource(
  by: ForkMemoryChanger,
  source: string | null,
  edit: (file: string) => BotMemoryChange
): (file: string) => BotMemoryChange {
  if (by.kind === 'owner') {
    return edit
  }
  return (file) =>
    botMemoryChange(file, tagBotMemoryChanges(file, applyBotMemoryChange(file, edit(file)), source))
}
