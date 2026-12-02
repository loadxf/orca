import { useMemo, useState } from 'react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { ProviderAccountChatButton } from '@/components/status-bar/accounts/ProviderAccountChatButton'
import {
  NativeChatOrcaStopContext,
  type NativeChatOrcaStopView
} from '../native-chat/messages/notices/native-chat-orca-stop-context'
import { NativeChatNoticeRow } from '../native-chat/messages/notices/NativeChatNoticeRow'
import {
  UsageLimitActionsContext,
  type UsageLimitActions
} from '../native-chat/usage/NativeChatUsageLimitActions'
import {
  ForkContinueWithModel,
  ForkContinueWithModelTool,
  type ForkContinueChat
} from './ForkContinueWithModel'
import { ForkModelSwitchDivider } from './ForkModelSwitchDivider'

const MINUTE = 60_000

function UsageLimitNotice(): React.JSX.Element {
  const [now] = useState(Date.now)
  const view = useMemo<NativeChatOrcaStopView>(
    () => ({
      hostLabel: null,
      remoteHost: false,
      continueAvailable: false,
      offeredTurnItemId: null,
      continueNow: () => {},
      usageLimitTurnItemId: 'cut-turn',
      usageLimitAutoContinue: null,
      continueUsageLimit: () => {}
    }),
    []
  )
  const actions = useMemo<UsageLimitActions>(
    () => ({
      account: (
        <ProviderAccountChatButton provider="claude" target={{ kind: 'local' }} disabled={false} />
      ),
      // slop-ok: a fixture shows the tool only; the dialog fixture below presses it
      continueWithModel: <ForkContinueWithModelTool onClick={() => {}} />,
      disabled: false,
      preparing: false
    }),
    []
  )
  return (
    <NativeChatOrcaStopContext.Provider value={view}>
      <UsageLimitActionsContext.Provider value={actions}>
        <div className="native-chat-appearance p-3">
          <NativeChatNoticeRow
            agentName="Claude"
            block={{
              type: 'text',
              tone: 'warning',
              text: 'Claude hit its usage limit.',
              usageLimitTurnItemId: 'cut-turn',
              failure: {
                kind: 'usageLimitReached',
                usageLimit: { window: 'session', resetsAt: now + 134 * MINUTE + 30_000 }
              }
            }}
          />
        </div>
      </UsageLimitActionsContext.Provider>
    </NativeChatOrcaStopContext.Provider>
  )
}

/** The usage-limit notice: account switch, then Continue with another model; no Hand off. */
export const onUsageLimitNotice = defineFixture({
  width: 520,
  render: () => <UsageLimitNotice />
})

const CHAT: ForkContinueChat = {
  pane: {
    tabId: 'tab-1',
    sessionId: 'session-fixture-1',
    target: { kind: 'local' },
    agent: 'claude',
    isVisible: true,
    isFocusedGroup: true
  },
  directory: {
    worktreeId: 'folder:bot-1',
    worktreePath: '/home/me/bots/forktest',
    runtimeEnvironmentId: null
  },
  messages: [],
  epoch: 'epoch-1'
}

const openDialog = async (frame: HTMLElement): Promise<void> => {
  frame
    .querySelector<HTMLButtonElement>('button[aria-label="Continue with another model"]')
    ?.click()
  await new Promise((resolve) => setTimeout(resolve, 400))
}

/** The dialog the tool opens: an agent and its model. */
export const dialog = defineFixture({
  width: 520,
  store: { localDetectedAgentIdsByContext: { host: ['claude', 'codex'] } },
  render: () => <ForkContinueWithModel chat={CHAT} />,
  interact: openDialog
})

/** A restricted bot's chat: Claude Code only, and why (plan 5.7, decision 27). */
export const dialogOnlyClaude = defineFixture({
  width: 520,
  store: { localDetectedAgentIdsByContext: { host: ['claude', 'codex'] } },
  setup: () => {
    window.api.runtime.call = async ({ method }) =>
      method === 'bots.fork.continueWithModelLimit'
        ? { id: 'fixture', ok: true, result: { onlyClaude: true }, _meta: { runtimeId: 'fixture' } }
        : { id: 'fixture', ok: false, error: { code: 'runtime_error', message: method } }
  },
  render: () => <ForkContinueWithModel chat={CHAT} />,
  interact: openDialog
})

/** Where the chat continued, as the transcript draws it. */
export const divider = defineFixture({
  width: 520,
  render: () => (
    <div className="native-chat-appearance p-3">
      <ForkModelSwitchDivider
        continued={{ fromAgent: 'claude', agent: 'codex', model: 'gpt-5.5' }}
        timestamp={Date.now()}
      />
    </div>
  )
})
