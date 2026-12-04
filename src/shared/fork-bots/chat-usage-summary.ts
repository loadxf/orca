import type { RateLimitWindow } from '../agent-usage/rate-limits/rate-limit-types'
import { formatWindowLabel } from '../agent-usage/rate-limits/rate-limit-window-label'

type UsageSlot = 'claude' | 'codex' | 'antigravity' | 'grok' | 'cursor' | 'kimi'

// Only agents whose usage Orca reads for the same account the chat runs on.
const AGENT_USAGE_SLOTS: Readonly<Record<string, UsageSlot>> = {
  claude: 'claude',
  codex: 'codex',
  antigravity: 'antigravity',
  grok: 'grok',
  cursor: 'cursor',
  kimi: 'kimi'
}

/** The usage slot of `RateLimitState` that reports for this chat agent, or null when none does. */
export function chatAgentUsageSlot(agent: string | null | undefined): UsageSlot | null {
  return agent ? (AGENT_USAGE_SLOTS[agent] ?? null) : null
}

type UsageWindows = {
  session: RateLimitWindow | null
  weekly: RateLimitWindow | null
  monthly?: RateLimitWindow | null
}

/** "5h 23% · wk 41%": each reported window's share used, shortest window first; null with none. */
export function chatUsageSummary(limits: UsageWindows | null | undefined): string | null {
  if (!limits) {
    return null
  }
  const parts = [limits.session, limits.weekly, limits.monthly ?? null]
    .filter((window): window is RateLimitWindow => window !== null && window !== undefined)
    .filter((window) => Number.isFinite(window.usedPercent))
    .map(
      (window) => `${formatWindowLabel(window.windowMinutes)} ${Math.round(window.usedPercent)}%`
    )
  return parts.length > 0 ? parts.join(' · ') : null
}
