// A bot's agent rules (plan 5.3): standing instructions for every agent the bot starts. Kept in the
// fork store, not in the bot's home, which the bot can write; owner-only (decision 28).
import { MAX_BOT_AGENT_RULES_LENGTH } from '../../shared/fork-bots/fork-bots-settings-types'
import type { ForkStore } from '../fork-store/fork-store'
import type { ForkCaller } from './fork-caller'
import { notifyForkBotsChanged } from './fork-bots-changed'
import type { ForkBotsHost } from './fork-project-bots'
import { BOT_NOT_FOUND } from './fork-project-hierarchy'
import { assertForkOwner } from './fork-owner-only'

const BOT_AGENT_RULES_KIND = 'bot-agent-rules'

export const BOT_AGENT_RULES_TOO_LONG = 'bot_agent_rules_too_long'

/** The bot's agent rules as the owner wrote them; empty when none. */
export function readBotAgentRules(store: ForkStore, botId: string): string {
  const value = store.read(BOT_AGENT_RULES_KIND, botId)
  return typeof value === 'object' &&
    value !== null &&
    'text' in value &&
    typeof value.text === 'string'
    ? value.text
    : ''
}

/** Every live bot's agent rules, by bot id; a bot with none is absent. */
export function readAllBotAgentRules(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>
): Record<string, string> {
  const live = new Set(host.getBots().map((bot) => bot.id))
  const rules: Record<string, string> = {}
  for (const record of store.list(BOT_AGENT_RULES_KIND)) {
    const text = readBotAgentRules(store, record.key)
    if (text !== '' && live.has(record.key)) {
      rules[record.key] = text
    }
  }
  return rules
}

export function setBotAgentRules(
  store: ForkStore,
  host: Pick<ForkBotsHost, 'getBots'>,
  caller: ForkCaller,
  args: { botId: string; text: string }
): void {
  assertForkOwner(caller, "a bot's agent rules")
  if (args.text.trim() === '') {
    store.delete(BOT_AGENT_RULES_KIND, args.botId)
    notifyForkBotsChanged()
    return
  }
  if (args.text.length > MAX_BOT_AGENT_RULES_LENGTH) {
    throw new Error(
      `${BOT_AGENT_RULES_TOO_LONG}: agent rules hold at most ${MAX_BOT_AGENT_RULES_LENGTH} characters.`
    )
  }
  if (!host.getBots().some((bot) => bot.id === args.botId)) {
    throw new Error(`${BOT_NOT_FOUND}: there is no such bot on this computer.`)
  }
  store.write(BOT_AGENT_RULES_KIND, args.botId, { text: args.text })
  notifyForkBotsChanged()
}

/** What an agent of the bot reads ahead of each turn's message; null when the bot has no rules. */
export function botAgentRulesNote(botName: string, rules: string): string | null {
  if (rules.trim() === '') {
    return null
  }
  return [
    `## Rules from ${botName}`,
    '',
    `${botName}, the bot whose chat started you, has standing rules for every agent it starts. Your owner set them; follow them in this work:`,
    '',
    rules
  ].join('\n')
}
