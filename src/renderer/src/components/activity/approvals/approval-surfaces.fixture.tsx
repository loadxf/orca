import { useEffect, useState } from 'react'
import { waitFor, within } from '@testing-library/react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { useAppStore } from '@/store'
import { AppRail } from '@/components/app-rail/AppRail'
import type { AssistantAsk } from '../../../../../shared/fork-assistant/assistant-asks'
import ActivityInbox from '../inbox/ActivityInbox'
import SidebarAgentsList from '../sidebar/SidebarAgentsList'
import { watchAssistantApprovals } from './assistant-approval-observation'

const draft = 'Send the revised pickup schedule and ask the recipient to confirm the new time.'
const ASK: AssistantAsk = {
  id: 'ask-41',
  method: 'assistant.outsideReply',
  kind: 'send-outside',
  summary: draft,
  params: { text: draft },
  chatSessionId: 'fixture-outside-chat',
  fingerprint: 'fixture-reply',
  createdAt: Date.now(),
  status: 'waiting'
}

function setup(): void {
  useAppStore.setState((state) => ({
    settings: state.settings
      ? { ...state.settings, experimentalAppRail: true, experimentalActivityCenter: true }
      : state.settings,
    sidebarOpen: true,
    sidebarBody: 'agents',
    activeView: 'terminal'
  }))
  const listeners = new Set<() => void>()
  let waiting: AssistantAsk[] = []
  const answer = async (): Promise<{ ok: true }> => {
    waiting = []
    listeners.forEach((change) => change())
    return { ok: true }
  }
  const forkBots = window.api.forkBots
  window.api.forkBots = {
    ...forkBots,
    listAsks: async () => waiting,
    onChanged: (listener) => {
      listeners.add(listener)
      if (listeners.size === 1) {
        window.setTimeout(() => {
          waiting = [ASK]
          listeners.forEach((change) => change())
        }, 100)
      }
      return () => listeners.delete(listener)
    },
    approveAsk: answer,
    declineAsk: answer
  }
}

function ApprovalSurface({
  activity,
  observe = true
}: {
  activity: boolean
  observe?: boolean
}): React.JSX.Element {
  useEffect(() => (observe ? watchAssistantApprovals() : undefined), [observe])
  const [tooltip, setTooltip] = useState<HTMLSpanElement | null>(null)
  return (
    <div className="flex h-[768px] bg-background text-foreground">
      {activity ? (
        <div className="flex min-h-0 shrink-0 flex-col">
          <AppRail listVisible />
        </div>
      ) : null}
      <div className="flex min-w-0 w-full max-w-80 flex-col border-r border-border bg-worktree-sidebar">
        <h2 className="flex justify-between border-b border-border p-3 text-sm font-semibold">
          {activity ? 'Activity' : 'Needs You'}
          <span ref={setTooltip} />
        </h2>
        {activity ? (
          <ActivityInbox />
        ) : (
          <SidebarAgentsList
            readFilter="all"
            setReadFilter={() => {}}
            groupBy="status"
            setGroupBy={() => {}}
            query=""
            setQuery={() => {}}
            badgeTooltipTarget={tooltip}
          />
        )}
      </div>
    </div>
  )
}

export const activityWide = defineFixture({
  width: 1280,
  setup,
  render: () => <ApprovalSurface activity />,
  interact: async (frame) => {
    const row = await within(frame).findByRole('button', { name: /Waiting for your OK/ })
    row.focus()
  }
})

export const needsYouNarrow = defineFixture({
  width: 300,
  setup,
  render: () => <ApprovalSurface activity={false} />,
  interact: async (frame) => {
    const row = await within(frame).findByRole('button', { name: /Waiting for your OK/ })
    row.focus()
    row.click()
    await within(document.body).findByRole('dialog')
  }
})

export const activitySettled = defineFixture({
  width: 340,
  setup,
  render: () => <ApprovalSurface activity />,
  interact: async (frame) => {
    const row = await within(frame).findByRole('button', { name: /Waiting for your OK/ })
    row.click()
    const decline = await within(document.body).findByRole('button', {
      name: 'Decline'
    })
    decline.click()
    await waitFor(() => {
      if (row.isConnected) {
        throw new Error('The decided request is still listed.')
      }
    })
  }
})

function CrossSurfaceFrame(): React.JSX.Element {
  useEffect(watchAssistantApprovals, [])
  return (
    <div className="flex">
      <ApprovalSurface activity observe={false} />
      <ApprovalSurface activity={false} observe={false} />
    </div>
  )
}

export const crossSurfaceSettled = defineFixture({
  width: 690,
  setup,
  render: () => <CrossSurfaceFrame />,
  interact: async (frame) => {
    const rows = await within(frame).findAllByRole('button', { name: /Waiting for your OK/ })
    if (rows.length !== 2) {
      throw new Error(`Expected a pending request in each surface, saw ${rows.length}.`)
    }
    rows[1].click()
    const decline = await within(document.body).findByRole('button', { name: 'Decline' })
    decline.click()
    await waitFor(() => {
      if (
        rows.some((row) => row.isConnected) ||
        /Needs You: 1|New activity/.test(frame.textContent ?? '')
      ) {
        throw new Error('The decided request still appears in a list or badge.')
      }
    })
  }
})
