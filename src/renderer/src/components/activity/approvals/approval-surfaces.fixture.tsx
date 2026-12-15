import { useRef, useState } from 'react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { AppRail } from '@/components/app-rail/AppRail'
import { AssistantApprovalService } from '@/components/fork-assistant/AssistantApprovalService'
import { NativeChatAssistantAsks } from '@/components/fork-assistant/AssistantAsksSection'
import BotActivityPanel from '@/components/bots/BotActivityPanel'
import { NO_ACTIVITY } from '@/components/bots/use-bot-activity'
import { publishBots } from '@/lib/bot-catalog-snapshot'
import { Toaster } from '@/components/ui/sonner'
import { NativeChatComposer } from '@/components/native-chat/composer/NativeChatComposer'
import type { NativeChatComposerHandle } from '@/components/native-chat/composer/native-chat-composer-types'
import type { NativeChatStructuredComposerTransport } from '@/components/native-chat/composer/submit/native-chat-structured-composer-transport'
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
const DRAFT =
  'The pickup moved to 3:30 PM at the north gate. Please confirm whether the crew can meet the revised time.\n\nThe loading instructions are unchanged.'
const RECIPIENT_SESSION = '8e4ffa74-7bc6-4bb0-884c-eb5215556cf4'
const RECIPIENT = `orca_session_id:${RECIPIENT_SESSION}`
const BOTS: Bot[] = [
  BOT,
  {
    ...BOT,
    id: 'fixture-dispatch',
    name: 'Dispatch',
    folder: 'dispatch',
    folderWorkspaceId: 'fw-fixture-dispatch',
    chatSessionId: RECIPIENT_SESSION
  }
]
const COMPOSER: NativeChatStructuredComposerTransport = {
  capturePresentation: () => () => true,
  send: () => false,
  dispatchCommand: async () => ({ handled: false, accepted: false, error: null }),
  optionsSurface: {
    getSnapshot: () => [],
    setOption: async () => ({ snapshot: [] }),
    invokeAction: async () => ({ snapshot: [] }),
    subscribe: () => () => {}
  },
  optionSnapshot: [],
  onError: () => {},
  runtime: 'local',
  sessionId: CHAT,
  runtimeEnvironmentId: null
}

function setup(): void {
  useAppStore.setState((state) => ({
    settings: state.settings
      ? { ...state.settings, experimentalAppRail: true, experimentalActivityCenter: true }
      : state.settings
  }))
  publishBots(BOTS)
  Reflect.set(window.api.runtime, 'call', async ({ method }: { method: string }) => ({
    id: 'fixture',
    ok: true,
    result:
      method === 'bots.activity'
        ? { activity: NO_ACTIVITY }
        : method === 'bots.list'
          ? { bots: BOTS }
          : method === 'bots.items.owner.list'
            ? { items: [], counts: {}, seenEventId: '' }
            : method === 'pairedServerAsks.list'
              ? { cards: [] }
              : {},
    _meta: { runtimeId: 'fixture-local' }
  }))
  const ask: AssistantAsk = {
    id: 'fixture-pickup-draft',
    method: 'assistant.outsideReply',
    kind: 'send-outside',
    summary: `Reply to ${RECIPIENT}: "${DRAFT}"`,
    params: { kind: 'mail', id: 'msg_f17e8e4f', mailbox: `orca_session_id:${CHAT}`, text: DRAFT },
    chatSessionId: CHAT,
    origin: { hostId: 'local', botId: BOT.id, sessionId: CHAT },
    draftReview: { action: 'reply', destination: RECIPIENT },
    draftTurn: {
      epoch: 'fixture-epoch',
      sequence: 18,
      turnId: 'fixture-turn',
      destinationKey: 'msg_f17e8e4f'
    },
    fingerprint: 'reviewed-fixture-reply',
    createdAt: Date.now(),
    status: 'waiting'
  }
  const listeners = new Set<() => void>()
  const fixture = document.documentElement.dataset
  fixture.approvalReads = '0'
  fixture.approvalEffects = '0'
  fixture.approvalAttempts = '0'
  let pending = false
  let claimed = false
  const emit = () => listeners.forEach((change) => change())
  window.addEventListener('fixture:outstanding-approval', () => {
    pending = true
    emit()
  })
  window.addEventListener('fixture:interrupted-approval', () => {
    ask.status = 'interrupted'
    ask.decisionUnavailable = 'Orca could not confirm whether this reply took effect.'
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
    fixture.approvalAttempts = String(Number(fixture.approvalAttempts) + 1)
    if (!pending || claimed || ask.status !== 'waiting' || id !== ask.id || !matches(scope)) {
      return { ok: false as const, message: 'Request is no longer waiting in this scope.' }
    }
    claimed = true
    pending = false
    fixture.approvalDecision = choice
    emit()
    const outcome = await new Promise((resolve) =>
      window.addEventListener(
        'fixture:approval-settled',
        (event) => {
          resolve(event instanceof CustomEvent ? event.detail : 'success')
        },
        { once: true }
      )
    )
    fixture.approvalEffects = choice === 'approve' && outcome === 'success' ? '1' : '0'
    fixture.approvalSettled = 'true'
    if (outcome === 'uncertain') {
      pending = true
      emit()
      throw new Error('Synthetic reply channel disconnected during the request')
    }
    if (outcome === 'failure') {
      return {
        ok: false as const,
        message: 'The original request was closed before the reply was sent.'
      }
    }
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
    declineAsk: ({ id, scope }) => answer(id, scope, 'decline'),
    markAskChecked: async ({ id, scope, version }) => {
      if (
        !pending ||
        ask.status !== 'interrupted' ||
        id !== ask.id ||
        version !== ask.fingerprint ||
        !matches(scope)
      ) {
        return { ok: false, message: 'This interrupted request is no longer available here.' }
      }
      ask.status = 'checked'
      pending = false
      emit()
      return { ok: true }
    }
  }
}

function NeedsYou(): React.JSX.Element {
  const [tooltip, setTooltip] = useState<HTMLSpanElement | null>(null)
  const [query, setQuery] = useState('')
  return (
    <>
      <span ref={setTooltip} className="sr-only" />
      <SidebarAgentsList
        readFilter="all"
        setReadFilter={() => {}}
        groupBy="status"
        setGroupBy={() => {}}
        query={query}
        setQuery={setQuery}
        badgeTooltipTarget={tooltip}
      />
    </>
  )
}

function ApprovalSurfaces({ narrow = false }: { narrow?: boolean }): React.JSX.Element {
  const [shown, setShown] = useState(narrow)
  const composer = useRef<NativeChatComposerHandle>(null)
  return (
    <AssistantApprovalService>
      <Toaster closeButton toastOptions={{ className: 'font-sans text-sm' }} />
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
                <section
                  aria-label="Chat"
                  className="flex min-w-0 flex-1 flex-col border-r border-border"
                >
                  <h2 className="border-b border-border p-3 text-sm font-semibold">Chat</h2>
                  <div className="mt-auto flex flex-col gap-2 pb-3">
                    <NativeChatAssistantAsks
                      sessionId={CHAT}
                      focusAfterAnswer={() => composer.current?.focus()}
                    />
                    <NativeChatComposer
                      ref={composer}
                      terminalTabId={CHAT}
                      paneKey={`tab:${CHAT}`}
                      targetPtyId={null}
                      agent="claude"
                      structuredTransport={COMPOSER}
                    />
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
