import * as z from 'zod'
import { CONNECTOR_PROMPT_LIMITS } from '../../../src/shared/connector-prompt-contract'

const Target = z.object({
  sessionId: z.string().min(1).max(CONNECTOR_PROMPT_LIMITS.maxOpaqueIdLength),
  itemId: z.string().min(1).max(CONNECTOR_PROMPT_LIMITS.maxOpaqueIdLength)
})

export type MobileSessionItemTarget = z.output<typeof Target>
export type MobileSessionItemOutcome = 'landed' | 'missing' | 'aborted'
export type MobileSessionItemNavigation = {
  target: MobileSessionItemTarget
  pendingPrompt?: boolean
  complete: (outcome: MobileSessionItemOutcome) => void
}
export type MobileSessionItemPresentation = { itemNavigation?: MobileSessionItemNavigation | null }
export type MobileSessionItemLink = {
  selection: MobileSessionItemTarget | null
  navigation: MobileSessionItemNavigation | null
  /** An access request the route asks to review, until `reviewed`. */
  access: { requestId: string; reviewed: () => void } | null
  /** The route asks to open its bot's Settings, until `opened`. */
  botSettings: { opened: () => void } | null
  /** The route asks to open its bot's Items, on `item`'s card when it names one, until `opened`. */
  botItems: (MobileSessionBotItemsTarget & { opened: () => void }) | null
  /** A list's long-press asks a chat for its options sheet or its status, until `opened`. */
  chatPanel: (MobileSessionChatPanelTarget & { opened: () => void }) | null
  /** The same ask from this page's own tab list, which needs no route. */
  requestChatPanel: (target: MobileSessionChatPanelTarget) => void
}

export function parseMobileSessionItemTarget(
  value: string | undefined
): MobileSessionItemTarget | null {
  try {
    const parsed = Target.safeParse(JSON.parse(value ?? 'null'))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

// The route's one-shot request param also carries an access request to review, from its push.
const AccessTarget = z.object({
  accessRequestId: z.string().min(1).max(CONNECTOR_PROMPT_LIMITS.maxOpaqueIdLength)
})

export function mobileSessionAccessTarget(accessRequestId: string): string {
  return JSON.stringify({ accessRequestId })
}

/** The access request a route asks to review; null for anything else. */
export function parseMobileSessionAccessTarget(value: string | undefined): string | null {
  try {
    const parsed = AccessTarget.safeParse(JSON.parse(value ?? 'null'))
    return parsed.success ? parsed.data.accessRequestId : null
  } catch {
    return null
  }
}

// Settings › Computers opens a bot's home on its Settings through the same one-shot param.
const BotSettingsTarget = z.object({ botSettings: z.literal(true) })

export function mobileSessionBotSettingsTarget(): string {
  return JSON.stringify({ botSettings: true })
}

/** Whether a route asks to open its bot's Settings. */
export function isMobileSessionBotSettingsTarget(value: string | undefined): boolean {
  try {
    return BotSettingsTarget.safeParse(JSON.parse(value ?? 'null')).success
  } catch {
    return false
  }
}

// A bot's long-press Items opens its home on the Items tab through the same param; Needs me names the
// item whose card it brings into view.
const BotItemsTarget = z.object({
  botPanel: z.literal('items'),
  item: z.string().min(1).max(CONNECTOR_PROMPT_LIMITS.maxOpaqueIdLength).optional()
})

export type MobileSessionBotItemsTarget = { item: string | null }

export function mobileSessionBotItemsTarget(item?: string): string {
  return JSON.stringify(item ? { botPanel: 'items', item } : { botPanel: 'items' })
}

/** The Items a route asks to open its bot on; null for anything else. */
export function parseMobileSessionBotItemsTarget(
  value: string | undefined
): MobileSessionBotItemsTarget | null {
  try {
    const parsed = BotItemsTarget.safeParse(JSON.parse(value ?? 'null'))
    return parsed.success ? { item: parsed.data.item ?? null } : null
  } catch {
    return null
  }
}

// A chat row's long-press opens the chat on its options sheet, or sends its Get status, the same way.
const ChatPanelTarget = z.object({
  chatPanel: z.enum(['options', 'status']),
  sessionId: z.string().min(1).max(CONNECTOR_PROMPT_LIMITS.maxOpaqueIdLength)
})

export type MobileSessionChatPanelTarget = z.output<typeof ChatPanelTarget>

export function mobileSessionChatPanelTarget(target: MobileSessionChatPanelTarget): string {
  return JSON.stringify(target)
}

/** The chat panel a route asks for; null for anything else. */
export function parseMobileSessionChatPanelTarget(
  value: string | undefined
): MobileSessionChatPanelTarget | null {
  try {
    const parsed = ChatPanelTarget.safeParse(JSON.parse(value ?? 'null'))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** A request for the bot's panel (an access review, its Settings or its Items) or a chat's options,
 *  safe on any page. */
export function isMobileSessionBotPanelTarget(value: string | undefined): boolean {
  return (
    parseMobileSessionAccessTarget(value) !== null ||
    isMobileSessionBotSettingsTarget(value) ||
    parseMobileSessionBotItemsTarget(value) !== null ||
    parseMobileSessionChatPanelTarget(value) !== null
  )
}
