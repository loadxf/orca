import { createHash, randomUUID } from 'node:crypto'
import { basename, dirname, join } from 'node:path'
import { realpath } from 'node:fs/promises'
import { z } from 'zod'
import type { Bot } from '../../shared/bot-types'
import { botRosterFields, soulSpecialty } from '../../shared/bot-roster'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  readRegularFileVersion,
  replaceScopedLocalFile
} from '../filesystem/scoped-atomic-file-replacement'
import { getActiveForkStore, loadedForkStore, type ForkStore } from '../fork-store/fork-store'
import {
  assertBotOwnsHome,
  botHomeFolder,
  botsRootFolder,
  localBotHomeFilesystem,
  type BotHomeFilesystem
} from './bot-home'

const KIND = 'bots.approvedSoul'
const queues = new Map<string, Promise<void>>()
const warned = new Map<string, string | null>()
const Version = lazyZodSchema(() => z.object({ revision: z.string(), text: z.string().nullable() }))
const State = lazyZodSchema(() => z.object({ approved: Version, pending: Version.optional() }))

export function soulRequestHash(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex')
}

export async function canonicalBotHome(bot: Bot): Promise<string> {
  const expected = botHomeFolder(bot)
  const [root, home] = await Promise.all([realpath(botsRootFolder()), realpath(expected)])
  if (home !== join(root, basename(expected))) {
    throw new Error('The bot home does not match its registered folder.')
  }
  await assertBotOwnsHome(localBotHomeFilesystem, home, bot.id)
  return home
}

function soulState(store: ForkStore, botId: string) {
  const row = store.read(KIND, botId)
  return row === undefined ? undefined : State.parse(row)
}

export function approvedSoulRevision(botId: string, store = getActiveForkStore()): string | null {
  return soulState(store, botId)?.approved.revision ?? null
}

/** Only startup and host-owned creation can take an initial version. Runtime reads never adopt. */
export async function establishApprovedBotSouls(
  bots: readonly Bot[],
  store = getActiveForkStore()
): Promise<void> {
  const migrate = store.read(KIND, '@migrated') !== true
  for (const bot of bots) {
    const state = soulState(store, bot.id)
    if ((!state && !migrate) || (state && !state.pending)) {
      continue
    }
    const text = await registeredSoulText(bot)
    if (state) {
      const approved = state.pending && text === state.pending.text ? state.pending : state.approved
      store.write(KIND, bot.id, { approved })
    } else {
      store.write(KIND, bot.id, { approved: { revision: randomUUID(), text } })
    }
  }
  if (migrate) {
    store.write(KIND, '@migrated', true)
  }
  await store.flush()
}

async function registeredSoulText(bot: Bot): Promise<string | null> {
  try {
    const home = await canonicalBotHome(bot)
    const file = await readRegularFileVersion(join(home, 'SOUL.md'))
    return file?.bytes.toString('utf8') ?? null
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      console.warn('[bots] Could not verify the registered SOUL.md baseline.', { botId: bot.id })
    }
    return null
  }
}

export async function registerSeededBotSoul(botId: string, text: string): Promise<void> {
  const store = loadedForkStore()
  if (store && !soulState(store, botId)) {
    store.write(KIND, botId, { approved: { revision: randomUUID(), text } })
    await store.flush()
  }
}

export async function readApprovedBotSoul(
  botId: string | undefined,
  disk: () => Promise<string | null>
): Promise<string | null> {
  const store = loadedForkStore()
  if (!botId || !store) {
    return null
  }
  const observed = await disk()
  const text = soulState(store, botId)?.approved.text ?? null
  const hash = observed === null ? null : soulRequestHash(observed)
  if (observed !== text && (!warned.has(botId) || warned.get(botId) !== hash)) {
    warned.set(botId, hash)
    console.warn(
      '[bots] SOUL.md on disk differs from the approved version. Review it in Bot Settings.',
      { botId }
    )
  } else if (observed === text) {
    warned.delete(botId)
  }
  return text
}

export function saveApprovedBotSoul(options: {
  bot: Bot
  home: string
  text: string
  expectedRevision: string | null
  matchesDisk: (bytes: Buffer | null) => boolean
  assertStillRegistered: () => void
}): Promise<boolean> {
  const { bot, home, text, expectedRevision, matchesDisk, assertStillRegistered } = options
  const store = getActiveForkStore()
  return runKeyedSerializedOperation(queues, bot.id, async () => {
    if (
      (await canonicalBotHome(bot)) !== home ||
      approvedSoulRevision(bot.id, store) !== expectedRevision
    ) {
      return false
    }
    const path = join(home, 'SOUL.md')
    const current = await readRegularFileVersion(path)
    if (!matchesDisk(current?.bytes ?? null)) {
      return false
    }
    const approved = soulState(store, bot.id)?.approved ?? { revision: randomUUID(), text: null }
    const pending = { revision: randomUUID(), text }
    store.write(KIND, bot.id, { approved, pending })
    await store.flush()
    const written = await replaceScopedLocalFile(
      path,
      current,
      text,
      async () => {
        if ((await realpath(dirname(path))) !== home) {
          throw new Error('The approved bot home changed.')
        }
      },
      assertStillRegistered
    )
    store.write(KIND, bot.id, { approved: written ? pending : approved })
    await store.flush()
    return written
  })
}

export function approvedBotRoster(
  bots: readonly Bot[],
  fs: Pick<BotHomeFilesystem, 'readText'>,
  root: string
) {
  return Promise.all(
    bots.map(async (bot) => ({
      ...botRosterFields(bot),
      specialty: soulSpecialty(
        await readApprovedBotSoul(bot.id, () =>
          fs.readText(join(botHomeFolder(bot, root), 'SOUL.md'))
        )
      )
    }))
  )
}
