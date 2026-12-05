// Decision 33 / plan 3.1: Orca creates the assistant once per profile, where it has its window, the
// first time bots are on; if its bot is ever gone (it can't be deleted), it is made again. Created with nothing reaching outside: no connectors, no schedules, and
// "Who can ask" holding only the owner, until the steps that keep strangers away are built.
import type { Bot } from '../../shared/bot-types'
import type { ForkStore } from '../fork-store/fork-store'
import { assistantBotId, markAssistant } from './assistant-mark'
import { notifyForkBotsChanged } from '../fork-bots/fork-bots-changed'
import { LOOK_AROUND_DEFAULTS } from '../../shared/bots/bot-look-around'
import { giveAssistantDefaultPicture } from './assistant-default-picture'

export const ASSISTANT_NAME = 'Willy'

export type AssistantHost = {
  bots: {
    enabled(): boolean
    list(): Bot[]
    create(input: { name: string; agent?: Bot['agent'] }): Promise<Bot>
    update(botId: string, edit: Pick<Bot, 'lookAround'>): Promise<Bot>
    endFirstRun(botId: string): Promise<void>
    setAvatarImage(
      botId: string,
      png: Uint8Array,
      expectedAvatarRevision?: number,
      expectedAvatarEpoch?: string
    ): Promise<Bot>
  }
  /** The agent a new bot gets on this host now: the host's ready default, else the first ready one. */
  newBotAgent(): Promise<Bot['agent'] | undefined>
  /** Orca's blue mark, the assistant's picture until the owner picks another. */
  readDefaultPicture(): Promise<Uint8Array>
}

let ensuring: Promise<Bot | null> | null = null

/** The assistant, made if bots are on and there is none; null while bots are off. One at a time, so
 *  two calls never make two. */
export function ensureAssistant(host: AssistantHost, store: ForkStore): Promise<Bot | null> {
  ensuring ??= makeIfMissing(host, store).finally(() => {
    ensuring = null
  })
  return ensuring
}

async function makeIfMissing(host: AssistantHost, store: ForkStore): Promise<Bot | null> {
  if (!host.bots.enabled()) {
    return null
  }
  const markedId = assistantBotId(store)
  const existing = markedId ? host.bots.list().find((bot) => bot.id === markedId) : undefined
  if (existing) {
    return withDefaultPicture(host, store, existing)
  }
  const agent = await host.newBotAgent()
  const bot = await host.bots.create({ name: ASSISTANT_NAME, ...(agent ? { agent } : {}) })
  // No first-run setup turn: the owner's first message starts it.
  await host.bots.endFirstRun(bot.id)
  // Plan 4.1: it doesn't use Look around (Claude Code and Codex only); its unasked work is schedules.
  await host.bots.update(bot.id, { lookAround: { ...LOOK_AROUND_DEFAULTS, on: false } })
  markAssistant(store, bot.id)
  notifyForkBotsChanged()
  return withDefaultPicture(host, store, bot)
}

// A picture that can't be read or written leaves the assistant as it is, to be given on the next start.
async function withDefaultPicture(host: AssistantHost, store: ForkStore, bot: Bot): Promise<Bot> {
  try {
    return await giveAssistantDefaultPicture(
      {
        setAvatarImage: (botId, png, revision, epoch) =>
          host.bots.setAvatarImage(botId, png, revision, epoch),
        readDefaultPicture: () => host.readDefaultPicture()
      },
      store,
      bot
    )
  } catch (error) {
    console.error('[assistant] could not give the assistant its picture', error)
    return bot
  }
}
