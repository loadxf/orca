import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useHostBots } from '@/lib/bot-catalog'
import type { BotRef } from '@/lib/bot-hosts'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { useAssistantAsks, type AssistantAskChoice } from './use-assistant-asks'

type Observation = {
  scope: Extract<AssistantAskScope, { botId: string }>
  ask: AssistantAsk
  phase: 'waiting' | 'blocked' | 'unconfirmed' | AssistantAskChoice
}
const EMPTY: readonly Observation[] = []
const AssistantApprovals = createContext(EMPTY)

function BotApprovalObservation({
  botId,
  publish
}: {
  botId: string
  publish: (botId: string, asks: readonly Observation[] | null) => void
}): null {
  const { asks, inFlight, unconfirmed } = useAssistantAsks({ hostId: 'local', botId })
  const rows = useMemo(() => {
    const scope = { hostId: 'local' as const, botId }
    return [
      ...asks.map((ask) => ({
        scope,
        ask,
        phase: ask.decisionUnavailable ? ('blocked' as const) : ('waiting' as const)
      })),
      ...inFlight.map(({ ask, choice }) => ({ scope, ask, phase: choice })),
      ...unconfirmed.map((ask) => ({ scope, ask, phase: 'unconfirmed' as const }))
    ]
  }, [asks, botId, inFlight, unconfirmed])
  useEffect(() => {
    publish(botId, rows)
  }, [rows, botId, publish])
  useEffect(() => () => publish(botId, null), [botId, publish])
  return null
}

function LocalAssistantApprovalService({ children }: { children: ReactNode }): React.JSX.Element {
  const bots = useHostBots('local')
  const [reads, setReads] = useState<ReadonlyMap<string, readonly Observation[]>>(new Map())
  const publish = useCallback((botId: string, asks: readonly Observation[] | null) => {
    setReads((current) => {
      if (current.get(botId) === asks || (asks === null && !current.has(botId))) {
        return current
      }
      const next = new Map(current)
      if (asks === null) {
        next.delete(botId)
      } else {
        next.set(botId, asks)
      }
      return next
    })
  }, [])
  const approvals = useMemo(() => {
    const seen = new Map<string, Observation>()
    for (const bot of bots) {
      if (bot.hostId !== 'local') {
        continue
      }
      for (const row of reads.get(bot.id) ?? []) {
        seen.set(row.ask.id, row)
      }
    }
    return [...seen.values()]
  }, [bots, reads])
  return (
    <AssistantApprovals value={approvals}>
      {bots.map((bot) =>
        bot.hostId === 'local' ? (
          <BotApprovalObservation key={bot.id} botId={bot.id} publish={publish} />
        ) : null
      )}
      {children}
    </AssistantApprovals>
  )
}

export function AssistantApprovalService({ children }: { children: ReactNode }): React.JSX.Element {
  return isWebClientLocation() ? (
    <>{children}</>
  ) : (
    <LocalAssistantApprovalService>{children}</LocalAssistantApprovalService>
  )
}

export function useAssistantApprovals(): readonly Observation[] {
  return useContext(AssistantApprovals)
}

export function useBotAssistantApprovalCount(bot: BotRef | null): number {
  const approvals = useAssistantApprovals()
  return bot?.hostId === 'local'
    ? approvals.filter(({ scope, phase }) => scope.botId === bot.id && phase === 'waiting').length
    : 0
}

export function useBotHasAssistantReview(bot: BotRef): boolean {
  const approvals = useAssistantApprovals()
  return bot.hostId === 'local' && approvals.some(({ scope }) => scope.botId === bot.id)
}
