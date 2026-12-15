import { createHash } from 'node:crypto'
import type { AgentSessionProviderContextBoundary } from '../../../../shared/agent-session/conversation-context/agent-session-provider-context'

export function isolatedOwnerContextBoundary(
  spawnToken: string,
  fence: number,
  now: number
): AgentSessionProviderContextBoundary {
  return {
    operationId: createHash('sha256').update(`owner-context:${spawnToken}`).digest('hex'),
    afterFence: fence - 1,
    clearedAt: now
  }
}
