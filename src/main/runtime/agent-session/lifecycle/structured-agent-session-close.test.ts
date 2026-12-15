import { afterEach, describe, expect, it, vi } from 'vitest'
import { closeCapturedStructuredSession } from './structured-agent-session-close'
import { setStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { makeTestBot } from '../../../../shared/bots/bot.test-fixture'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

type Host = Parameters<typeof closeCapturedStructuredSession>[0]
type Runtime = Parameters<typeof closeCapturedStructuredSession>[4]

const workspaceOf: Record<string, string> = {
  'bot-chat': folderWorkspaceKey('home'),
  'plain-chat': folderWorkspaceKey('other')
}

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a tab close reads only `bots` and these presentation members.
const runtime = {
  bots: { list: () => [makeTestBot({ folderWorkspaceId: 'home' })] },
  currentLocalStructuredSessionPresentation: () => null,
  captureStructuredAgentSessionPresentation: () => ({ raw: null, saved: [] }),
  retireStructuredAgentSessionTabFromSnapshot: () => true,
  removeCapturedStructuredSessionSavedTabs: () => {}
} as unknown as Runtime

async function closeTab(sessionId: string) {
  let tableId: string | null = `tab-${sessionId}`
  const close = vi.fn(async () => {})
  const setSessionTabVisibility = vi.fn(
    async (_id: string, visible: boolean, _at: unknown, opts: { check: () => void }) => {
      opts.check()
      tableId = visible ? tableId : null
    }
  )
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a tab close reads only these members; the bot lookup reads `deps.store.getConversation`.
  const host = {
    close,
    getSessionTabId: () => tableId,
    setSessionTabVisibility,
    notifySessionTabHidden: () => {},
    deps: {
      store: { getConversation: (id: string) => ({ location: { workspaceId: workspaceOf[id] } }) }
    }
  } as unknown as Host
  setStructuredAgentSessionHost(host)
  const surface = { tableId, presentation: { raw: null, saved: [] } }
  const committed = await closeCapturedStructuredSession(
    host,
    sessionId,
    'user-close',
    surface,
    runtime
  )
  return { committed, close, setSessionTabVisibility }
}

// The renderer closes a bot's chat tab without asking only because this keeps its agent running.
describe("closing a chat's tab", () => {
  afterEach(() => setStructuredAgentSessionHost(null))

  it("hides a bot's chat in the background and never stops its agent", async () => {
    const { committed, close, setSessionTabVisibility } = await closeTab('bot-chat')
    expect(committed).toBe(true)
    expect(setSessionTabVisibility).toHaveBeenCalledWith(
      'bot-chat',
      false,
      undefined,
      expect.objectContaining({ background: true })
    )
    expect(close).not.toHaveBeenCalled()
  })

  it('stops the agent of a chat no bot owns', async () => {
    const { close } = await closeTab('plain-chat')
    expect(close).toHaveBeenCalledWith('plain-chat', 'user-close')
  })
})
