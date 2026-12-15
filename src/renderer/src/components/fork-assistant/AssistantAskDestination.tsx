import { useHostBots } from '@/lib/bot-catalog'
import { useTranslate } from '@/i18n/use-translate'
import { useStructuredConversationName } from '@/runtime/native-chat/naming/structured-conversation-name'
import { parseOrcaSessionAddress } from '../../../../shared/agent-session/identity/orca-session-address'
import type { AssistantAsk } from '../../../../shared/fork-assistant/assistant-asks'
import { assistantAskUnconfirmed } from './assistant-ask-copy'

export function AssistantAskDestination({
  ask,
  showReference = false
}: {
  ask: AssistantAsk
  showReference?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const draft = ask.draftReview
  const params = ask.params && typeof ask.params === 'object' ? ask.params : null
  const kind = params && 'kind' in params ? params.kind : null
  const sessionId = kind === 'mail' ? parseOrcaSessionAddress(draft?.destination) : null
  const bots = useHostBots('local')
  const chatName = useStructuredConversationName('local', sessionId)
  const name = sessionId
    ? (bots.find((bot) => bot.chatSessionId === sessionId)?.name ?? chatName)
    : null
  const thread =
    kind === 'connector' &&
    params &&
    'conversation' in params &&
    params.conversation &&
    typeof params.conversation === 'object' &&
    'externalId' in params.conversation &&
    typeof params.conversation.externalId === 'string'
      ? params.conversation.externalId
      : null
  const destination = thread ?? draft?.destination
  const label = name ?? draft?.destination
  const reference =
    kind === 'mail'
      ? ask.draftTurn?.destinationKey
      : kind === 'connector' &&
          params &&
          'deliveryId' in params &&
          typeof params.deliveryId === 'string'
        ? params.deliveryId
        : null
  return (
    <div className="wrap-anywhere text-sm">
      <p>
        {destination
          ? t('fork.assistant.asks.destination', 'To {{destination}}', {
              destination:
                label && label !== destination ? `${label} (${destination})` : destination
            })
          : ask.summary}
      </p>
      {showReference ? (
        <p className="text-xs text-muted-foreground">
          {t('fork.assistant.asks.requestReference', 'Request {{reference}}', {
            reference: reference ?? ask.id
          })}
        </p>
      ) : null}
    </div>
  )
}

export function AssistantAskUnconfirmed({ ask }: { ask: AssistantAsk }): React.JSX.Element {
  return (
    <div className="space-y-1">
      <AssistantAskDestination ask={ask} showReference />
      <p>{assistantAskUnconfirmed()}</p>
    </div>
  )
}
