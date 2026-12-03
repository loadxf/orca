import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'

// One Chat change per bot at a time, so two first messages cannot each create a Chat.
const queues = new Map<string, Promise<void>>()

/** Runs `work` while no other change to this bot's Chat runs (fork: a model switch takes it too). */
export function underBotChatLock<T>(botId: string, work: () => Promise<T>): Promise<T> {
  return runKeyedSerializedOperation(queues, botId, work)
}
