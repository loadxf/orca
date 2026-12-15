import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useHostBots } from '@/lib/bot-catalog'
import type { BotRef } from '@/lib/bot-hosts'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { useAssistantAsks } from './use-assistant-asks'

type Observation = {
  scope: Extract<AssistantAskScope, { botId: string }>
  ask: AssistantAsk
}
const EMPTY: readonly Observation[] = []
const AssistantApprovals = createContext(EMPTY)

function BotApprovalObservation({
  botId,
  publish
}: {
  botId: string
  publish: (botId: string, asks: readonly AssistantAsk[] | null) => void
}): null {
  const { asks } = useAssistantAsks({ hostId: 'local', botId })
  useEffect(() => {
    publish(botId, asks)
  }, [asks, botId, publish])
  useEffect(() => () => publish(botId, null), [botId, publish])
  return null
}

function LocalAssistantApprovalService({ children }: { children: ReactNode }): React.JSX.Element {
  const bots = useHostBots('local')
  const [reads, setReads] = useState<ReadonlyMap<string, readonly AssistantAsk[]>>(new Map())
  const publish = useCallback((botId: string, asks: readonly AssistantAsk[] | null) => {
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
      for (const ask of reads.get(bot.id) ?? []) {
        seen.set(ask.id, { scope: { hostId: 'local', botId: bot.id }, ask })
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
    ? approvals.filter(({ scope }) => scope.botId === bot.id).length
    : 0
}
