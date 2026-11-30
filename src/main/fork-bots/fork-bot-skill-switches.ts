// A switch per skill for each bot (plan 5.3). Orca links a bot's projects for skills one project at a
// time; the owner can switch single skills of those projects off. Kept in the fork store, owner-only
// (decision 28), and applied wherever Orca links or lists the bot's project skills.
import type { ForkStore } from '../fork-store/fork-store'
import { getActiveForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import type { ForkBotsHost } from './fork-project-bots'
import { BOT_NOT_FOUND } from './fork-project-hierarchy'
import { assertForkOwner } from './fork-owner-only'
import type { ForkSkillOff } from '../../shared/fork-bots/fork-bots-settings-types'

const BOT_SKILLS_OFF_KIND = 'bot-skills-off'

function isSkillOff(value: unknown): value is ForkSkillOff {
  return (
    typeof value === 'object' &&
    value !== null &&
    'repoId' in value &&
    typeof value.repoId === 'string' &&
    'skill' in value &&
    typeof value.skill === 'string'
  )
}

/** The bot's project skills the owner switched off. */
export function readBotSkillsOff(store: ForkStore, botId: string): ForkSkillOff[] {
  const value = store.read(BOT_SKILLS_OFF_KIND, botId)
  const off = typeof value === 'object' && value !== null && 'off' in value ? value.off : null
  return Array.isArray(off) ? off.filter(isSkillOff) : []
}

/** Every live bot's switched-off skills, by bot id; a bot with none is absent. */
export function readAllBotSkillsOff(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>
): Record<string, ForkSkillOff[]> {
  const live = new Set(host.getBots().map((bot) => bot.id))
  const all: Record<string, ForkSkillOff[]> = {}
  for (const record of store.list(BOT_SKILLS_OFF_KIND)) {
    const off = readBotSkillsOff(store, record.key)
    if (off.length > 0 && live.has(record.key)) {
      all[record.key] = off
    }
  }
  return all
}

export function setBotSkill(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>,
  caller: ForkCaller,
  args: { botId: string; repoId: string; skill: string; on: boolean }
): void {
  assertForkOwner(caller, "a bot's skills")
  if (!host.getBots().some((bot) => bot.id === args.botId)) {
    throw new Error(`${BOT_NOT_FOUND}: there is no such bot on this computer.`)
  }
  const others = readBotSkillsOff(store, args.botId).filter(
    (entry) => entry.repoId !== args.repoId || entry.skill !== args.skill
  )
  const off = args.on ? others : [...others, { repoId: args.repoId, skill: args.skill }]
  if (off.length === 0) {
    store.delete(BOT_SKILLS_OFF_KIND, args.botId)
  } else {
    store.write(BOT_SKILLS_OFF_KIND, args.botId, { off })
  }
  notifyForkBotsChanged()
}

/** Whether a linked project's skill is on for the bot; every skill is on for no bot or no store. */
export function forkBotSkillOn(
  botId: string | undefined
): (repoId: string, skill: string) => boolean {
  if (!botId) {
    return () => true
  }
  let off: ForkSkillOff[]
  try {
    off = readBotSkillsOff(getActiveForkStore(), botId)
  } catch {
    // No fork store loaded (a test runtime, or a failed profile load): nothing can be switched off.
    return () => true
  }
  return (repoId, skill) => !off.some((entry) => entry.repoId === repoId && entry.skill === skill)
}
