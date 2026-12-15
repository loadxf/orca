import type {
  BotChatProjectFiling,
  SetBotChatProjectArgs
} from '../../../shared/fork-bots/bot-chat-project-types'
import type { ForkProjectRoom } from '../../../shared/fork-bots/fork-project-room-types'
import type {
  AlwaysAllowSettings,
  AssistantActivity,
  AssistantAsk,
  AssistantAskAnswer,
  AssistantAskScope,
  AssistantLimits,
  ProviderCheck
} from '../../../shared/fork-assistant/assistant-asks'
import type { WillyDelegationView } from '../../../shared/fork-assistant/willy-delegation-scope'
import type { BotSoulView } from '../../../shared/bots/bot-soul-view'
import type { FileWriteResult } from '../../../shared/file-write/file-write-disk-precondition'

/** Fork-owned bots features: which project each bot chat is filed under. */
export type ForkBotsApi = {
  listChatProjects: () => Promise<BotChatProjectFiling[]>
  setChatProject: (args: SetBotChatProjectArgs) => Promise<void>
  /** Each project's room (plan 7). */
  listProjectRooms: () => Promise<ForkProjectRoom[]>
  onChanged: (callback: () => void) => () => void
  /** The assistant's asks waiting for the owner (plan 5.2); the window's main frame only. */
  listAsks: (scope: AssistantAskScope) => Promise<AssistantAsk[]>
  declineAsk: (args: {
    id: string
    scope: AssistantAskScope
    version: string
  }) => Promise<AssistantAskAnswer>
  /** Runs the stored command once, as the owner. */
  approveAsk: (args: {
    id: string
    scope: AssistantAskScope
    version: string
  }) => Promise<AssistantAskAnswer>
  markAskChecked: (args: {
    id: string
    scope: AssistantAskScope
    version: string
  }) => Promise<AssistantAskAnswer>
  saveSoul: (args: {
    botId: string
    content: string
    revision: string | null
    diskSignature: string | null
  }) => Promise<FileWriteResult>
  readSoul: (botId: string, retry?: boolean) => Promise<BotSoulView>
  /** What the assistant did without being asked (plan 5.6), newest first. */
  listActivity: () => Promise<AssistantActivity[]>
  willyDelegation: (update?: boolean | string) => Promise<WillyDelegationView | null>
  undoActivity: (args: { id: string }) => Promise<AssistantAskAnswer>
  /** Per kind, whether the assistant may act without asking (plan 5.3). */
  readAlwaysAllow: () => Promise<AlwaysAllowSettings>
  writeAlwaysAllow: (settings: AlwaysAllowSettings) => Promise<AssistantAskAnswer>
  /** Plan 4.2: the last provider check, and a new one (two short runs; minutes). */
  lastProviderCheck: () => Promise<ProviderCheck | null>
  checkProvider: () => Promise<ProviderCheck | null>
  /** Plan 4.3: the agent its tool-free parts run on; null is its own agent. */
  readToolFreeAgent: () => Promise<string | null>
  writeToolFreeAgent: (agent: string | null) => Promise<AssistantAskAnswer>
  /** Plan 7.4: quiet hours, message level and daily caps. */
  readLimits: () => Promise<AssistantLimits | null>
  writeLimits: (limits: AssistantLimits) => Promise<AssistantAskAnswer>
  /** Plan 9.2: review every chat now; one line per run. */
  reviewNow: () => Promise<string[]>
  /** Plan 7.2: the gather routines, each on or off at an hour. */
  readRoutines: () => Promise<Record<string, { on: boolean; hour?: number }>>
  /** Plan 7.3: the follow-up routine, a schedule with tools. */
  followUpsOn: () => Promise<boolean>
  /** Plan 9.1: ask the assistant to make what was just done a skill. */
  learnThis: () => Promise<AssistantAskAnswer>
  setFollowUps: (on: boolean) => Promise<AssistantAskAnswer>
  writeRoutines: (
    value: Record<string, { on: boolean; hour?: number }>
  ) => Promise<AssistantAskAnswer>
}
