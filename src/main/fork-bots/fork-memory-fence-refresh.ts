// A running Claude session working for a bot takes its newest file fence before each input it is
// sent (plan 9.3): a bot made, or "Share with the agents it starts" switched off, after the session
// launched reaches it at its next message, through Claude Code's live settings, with no restart.
import type { ClaudeSession } from '../claude/structured/claude-structured-session-state'
import { claudeTakesFlagSettings } from '../claude/structured/launch/claude-structured-options'
import {
  forkFenceRulesForSession,
  forkLaunchedFence,
  noteForkLaunchedFence
} from './fork-memory-fence'

export const FORK_FENCE_STALE = 'fork_fence_stale'

function sameRules(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((rule, index) => rule === b[index])
}

/** Brings a fenced session's rules up to date; refuses the input when its Claude cannot take them. */
export async function refreshForkClaudeFence(
  session: Pick<ClaudeSession, 'connection' | 'cliFlag' | 'flagSettingsControl'>,
  sessionId: string,
  timeoutMs: number | undefined
): Promise<void> {
  const launched = forkLaunchedFence(sessionId)
  if (!launched) {
    return
  }
  const deny = forkFenceRulesForSession(sessionId)
  if (launched.deny !== null && sameRules(deny, launched.deny)) {
    return
  }
  if (!(await claudeTakesFlagSettings(session))) {
    throw new Error(
      `${FORK_FENCE_STALE}: which bot folders this chat may open changed since it started, and this Claude Code cannot take the change while it runs. Close the chat and open it again, or update Claude Code.`
    )
  }
  // A permissions object sent live replaces the launch's whole one, so it carries the rest again.
  await session.connection.applyFlagSettings(
    { permissions: { ...launched.permissions, deny: [...launched.earlier, ...deny] } },
    { timeoutMs }
  )
  noteForkLaunchedFence(sessionId, { ...launched, deny })
}
