import { useState } from 'react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { AppRail } from '@/components/app-rail/AppRail'
import { AssistantApprovalService } from '@/components/fork-assistant/AssistantApprovalService'
import { NativeChatAssistantAsks } from '@/components/fork-assistant/AssistantAsksSection'
import BotActivityPanel from '@/components/bots/BotActivityPanel'
import { NO_ACTIVITY } from '@/components/bots/use-bot-activity'
import { publishBots } from '@/lib/bot-catalog-snapshot'
import {
  askMatchesScope,
  type AssistantAsk,
  type AssistantAskScope
} from '../../../../../shared/fork-assistant/assistant-asks'
import type { Bot } from '../../../../../shared/bot-types'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import ActivityInbox from '../inbox/ActivityInbox'
import SidebarAgentsList from '../sidebar/SidebarAgentsList'

const BOT: Bot = {
  id: 'fixture-ranger',
  name: 'Ranger',
  hostId: 'local',
  folder: 'ranger',
  folderWorkspaceId: 'fw-fixture-ranger',
  agent: 'claude',
  avatar: null,
  paused: false,
  notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
  members: [],
  slack: null,
  linear: null,
  github: null,
  chatSessionId: 'fixture-home',
  createdAt: 1,
  updatedAt: 1
}
const CHAT = 'fixture-outside-chat'
const DRAFT = 'The pickup moved to 3:30 PM. Please confirm the revised pickup time.'

function setup(): void {
  useAppStore.setState((state) => ({
    settings: state.settings
      ? { ...state.settings, experimentalAppRail: true, experimentalActivityCenter: true }
      : state.settings
  }))
  publishBots([BOT])
  Reflect.set(window.api.runtime, 'call', async ({ method }: { method: string }) => ({
    id: 'fixture',
    ok: true,
    result:
      method === 'bots.activity'
        ? { activity: NO_ACTIVITY }
        : method === 'bots.list'
          ? { bots: [BOT] }
          : method === 'bots.items.owner.list'
            ? { items: [], counts: {}, seenEventId: '' }
            : {},
    _meta: { runtimeId: 'fixture-local' }
  }))
  const ask: AssistantAsk = {
    id: 'fixture-pickup-draft',
    method: 'assistant.outsideReply',
    kind: 'send-outside',
    summary: DRAFT,
    params: { kind: 'mail', id: 'msg_fixture', text: DRAFT },
    chatSessionId: CHAT,
    origin: { hostId: 'local', botId: BOT.id, sessionId: CHAT },
    fingerprint: 'reviewed-fixture-reply',
    createdAt: Date.now(),
    status: 'waiting'
  }
  const listeners = new Set<() => void>()
  const fixture = document.documentElement.dataset
  fixture.approvalReads = '0'
  fixture.approvalEffects = '0'
  let pending = false
  let claimed = false
  const emit = () => listeners.forEach((change) => change())
  window.addEventListener('fixture:outstanding-approval', () => {
    pending = true
    emit()
  })
  const matches = (scope: AssistantAskScope) =>
    scope.hostId === BOT.hostId &&
    askMatchesScope(
      ask,
      {
        botId: 'botId' in scope ? scope.botId : BOT.id,
        ...('sessionId' in scope && { sessionId: scope.sessionId })
      },
      BOT.chatSessionId ?? null,
      BOT.id
    )
  const answer = async (id: string, scope: AssistantAskScope, choice: 'approve' | 'decline') => {
    if (!pending || claimed || id !== ask.id || !matches(scope)) {
      return { ok: false as const, message: 'Request is no longer waiting in this scope.' }
    }
    claimed = true
    pending = false
    fixture.approvalDecision = choice
    emit()
    await new Promise<void>((resolve) =>
      window.addEventListener('fixture:approval-settled', () => resolve(), { once: true })
    )
    fixture.approvalEffects = choice === 'approve' ? '1' : '0'
    fixture.approvalSettled = 'true'
    return { ok: true as const }
  }
  window.api.forkBots = {
    ...window.api.forkBots,
    listAsks: async (scope) => {
      fixture.approvalReads = String(Number(fixture.approvalReads) + 1)
      return pending && matches(scope) ? [ask] : []
    },
    onChanged: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    approveAsk: ({ id, scope, version }) =>
      version === ask.fingerprint
        ? answer(id, scope, 'approve')
        : Promise.resolve({ ok: false, message: 'The draft changed before you approved it.' }),
    declineAsk: ({ id, scope }) => answer(id, scope, 'decline')
  }
}

function NeedsYou(): React.JSX.Element {
  const [tooltip, setTooltip] = useState<HTMLSpanElement | null>(null)
  return (
    <>
      <span ref={setTooltip} />
      <SidebarAgentsList
        readFilter="all"
        setReadFilter={() => {}}
        groupBy="status"
        setGroupBy={() => {}}
        query=""
        setQuery={() => {}}
        badgeTooltipTarget={tooltip}
      />
    </>
  )
}

function ApprovalSurfaces({ narrow = false }: { narrow?: boolean }): React.JSX.Element {
  const [shown, setShown] = useState(narrow)
  return (
    <AssistantApprovalService>
      <div className="flex h-[700px] bg-background text-foreground">
        {!narrow ? (
          <div className="flex shrink-0 flex-col">
            <AppRail listVisible />
          </div>
        ) : null}
        {shown ? (
          <div className="flex min-w-0 flex-1">
            {!narrow ? (
              <>
                <section aria-label="Chat" className="min-w-0 flex-1 border-r border-border">
                  <h2 className="border-b border-border p-3 text-sm font-semibold">Chat</h2>
                  <div className="pt-3">
                    <NativeChatAssistantAsks sessionId={CHAT} />
                  </div>
                </section>
                <section
                  aria-label="Bot Home"
                  className="flex min-w-0 flex-1 flex-col border-r border-border"
                >
                  <h2 className="border-b border-border p-3 text-sm font-semibold">Bot Home</h2>
                  <BotActivityPanel />
                </section>
              </>
            ) : null}
            <section
              aria-label="Needs You"
              className="flex min-w-0 flex-1 flex-col border-r border-border"
            >
              <h2 className="border-b border-border p-3 text-sm font-semibold">Needs You</h2>
              <NeedsYou />
            </section>
            {!narrow ? (
              <section aria-label="Activity" className="flex min-w-0 flex-1 flex-col">
                <h2 className="border-b border-border p-3 text-sm font-semibold">Activity</h2>
                <ActivityInbox />
              </section>
            ) : null}
          </div>
        ) : (
          <button type="button" className="m-auto" onClick={() => setShown(true)}>
            Show approval surfaces
          </button>
        )}
      </div>
    </AssistantApprovalService>
  )
}

const store = {
  activeWorktreeId: folderWorkspaceKey(BOT.folderWorkspaceId),
  sidebarOpen: true,
  sidebarBody: 'agents',
  activeView: 'terminal'
} satisfies Partial<ReturnType<typeof useAppStore.getState>>

export const fourSurfaces = defineFixture({
  width: 1320,
  store,
  setup,
  render: () => <ApprovalSurfaces />
})

export const needsYouNarrow = defineFixture({
  width: 300,
  store,
  setup,
  render: () => <ApprovalSurfaces narrow />
})
