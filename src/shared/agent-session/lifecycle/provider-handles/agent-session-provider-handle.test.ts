import { expect, it } from 'vitest'
import {
  appendAgentSessionProviderHandleLink,
  isAgentSessionProviderHandleChain,
  type AgentSessionProviderHandleLink
} from './agent-session-provider-handle'

const link = (
  fence: number,
  origin: AgentSessionProviderHandleLink['origin'],
  resumeCursor?: string
): AgentSessionProviderHandleLink => ({
  linkId: `agy-${fence}`,
  handle: {
    transport: 'acp',
    agent: 'antigravity',
    nativeId: 'same-chat',
    ...(resumeCursor ? { resumeCursor } : {})
  },
  origin,
  mintedAtFence: fence,
  observedAt: fence
})

it('retains the latest proof during repeated identical resumes and reads existing histories', () => {
  const first = link(1, 'created')
  const legacy = Array.from({ length: 255 }, (_, index) => link(index + 2, 'resumed'))
  expect(isAgentSessionProviderHandleChain([first, ...legacy])).toBe(true)
  const after = link(257, 'resumed')
  expect(appendAgentSessionProviderHandleLink([first, ...legacy], after)).toEqual([first, after])
  const advanced = link(258, 'resumed', 'changed-context')
  expect(appendAgentSessionProviderHandleLink([first, after], advanced)).toEqual([
    first,
    after,
    advanced
  ])
})
