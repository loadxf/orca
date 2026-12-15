import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SecuritySurface } from '@/components/ui/security-surface'
import { useTranslate } from '@/i18n/use-translate'
import { useHostBots } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { AssistantAskDestination, AssistantAskUnconfirmed } from './AssistantAskDestination'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { DELEGATION_CONTROL_PROPOSAL } from '../../../../shared/fork-assistant/delegation-control-approval'
import { assistantAskProcessing, assistantAskTitle, submitAssistantAsk } from './assistant-ask-copy'
import { useAssistantAsks, type AssistantAskChoice } from './use-assistant-asks'

export function AssistantAskReview({
  ask,
  onAnswer
}: {
  ask: AssistantAsk
  onAnswer: (choice: AssistantAskChoice) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [reviewedVersion, setReviewedVersion] = useState<string | null>(null)
  const soulReview = ask.method === 'bots.fork.proposeSoul'
  const exact = soulReview || ask.method === DELEGATION_CONTROL_PROPOSAL
  const bots = useHostBots('local')
  const requester = bots.find(({ id, hostId }) => hostId === 'local' && id === ask.origin?.botId)
  const draft = ask.draftReview
  const text =
    draft && ask.params && typeof ask.params === 'object' && 'text' in ask.params
      ? ask.params.text
      : null
  const details =
    soulReview && ask.params && typeof ask.params === 'object' && 'soul' in ask.params
      ? String(ask.params.soul)
      : `${ask.method}\n${JSON.stringify(ask.params, null, 2)}`
  return (
    <div className="min-w-0 space-y-2">
      <p className="wrap-anywhere text-xs text-muted-foreground">
        {ask.origin
          ? t('fork.assistant.asks.requester', 'Requested by {{bot}}', {
              bot: requester?.name ?? ask.origin.botId
            })
          : t('fork.assistant.asks.originUnavailable', 'Orca can’t verify who requested this.')}
        {ask.origin?.sessionId === null ? (
          <> · {t('fork.assistant.asks.botLevel', 'Bot-level request')}</>
        ) : null}
      </p>
      {draft && typeof text === 'string' ? (
        <>
          <AssistantAskDestination ask={ask} showReference={Boolean(ask.decisionUnavailable)} />
          <blockquote className="max-h-40 overflow-y-auto scrollbar-sleek whitespace-pre-wrap wrap-anywhere border-l-2 border-border pl-2 text-sm text-foreground">
            {text}
          </blockquote>
        </>
      ) : (
        <p className="wrap-anywhere text-sm text-foreground">{ask.summary}</p>
      )}
      {ask.decisionUnavailable || ask.approvalUnavailable ? (
        <p className="text-xs text-muted-foreground">
          {ask.decisionUnavailable ?? ask.approvalUnavailable}
        </p>
      ) : null}
      <details
        key={ask.fingerprint}
        className="text-xs text-muted-foreground"
        onToggle={(event) => setReviewedVersion(event.currentTarget.open ? ask.fingerprint : null)}
      >
        <summary className="w-fit cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground">
          {t('fork.assistant.asks.showCall', 'Show exactly what runs')}
        </summary>
        <pre className="mt-1 max-h-32 overflow-auto scrollbar-sleek whitespace-pre-wrap wrap-anywhere rounded bg-muted px-2 py-1 font-mono text-xs">
          {details}
        </pre>
      </details>
      {ask.status === 'interrupted' ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {t(
              'fork.assistant.asks.markCheckedHint',
              'After checking the original destination, mark this request checked. Any later action needs a new review.'
            )}
          </p>
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              focusRing="strong"
              onClick={() => onAnswer('check')}
            >
              {t('fork.assistant.asks.markChecked', 'Mark checked')}
            </Button>
          </div>
        </div>
      ) : null}
      {ask.status === 'waiting' ? (
        <div className="flex flex-wrap justify-end gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            focusRing="strong"
            className="h-auto min-h-8 min-w-0 max-w-full whitespace-normal wrap-anywhere"
            onClick={() => onAnswer('decline')}
          >
            {t('fork.assistant.asks.decline', 'Decline')}
          </Button>
          {!ask.decisionUnavailable ? (
            <Button
              type="button"
              size="sm"
              focusRing="strong"
              className="h-auto min-h-8 min-w-0 max-w-full whitespace-normal wrap-anywhere"
              disabled={
                Boolean(ask.approvalUnavailable) || (exact && reviewedVersion !== ask.fingerprint)
              }
              onClick={() => onAnswer('approve')}
            >
              {t('fork.assistant.asks.approve', 'Approve')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function AssistantAsksSection({
  scope,
  className,
  focusAfterAnswer
}: {
  scope: AssistantAskScope
  className?: string
  focusAfterAnswer?: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { asks, inFlight, unconfirmed, failed, retry } = useAssistantAsks(scope)
  const headingId = useId()
  if (!asks.length && !inFlight.length && !unconfirmed.length && !failed) {
    return null
  }
  return (
    <SecuritySurface>
      <section
        aria-labelledby={headingId}
        className={cn('min-w-0 rounded-md border bg-card', className)}
      >
        <h3 id={headingId} className="px-3 py-2 text-sm font-medium">
          {asks.some((ask) => !ask.decisionUnavailable)
            ? t('fork.assistant.asks.title', 'Waiting for your OK')
            : t('fork.assistant.asks.decisionTitle', 'Approval decisions')}
        </h3>
        {failed ? (
          <div className="px-3 pb-2 text-sm" role="status">
            {t('fork.assistant.asks.readFailed', 'Could not load requests.')}
            <Button type="button" variant="link" size="sm" onClick={retry}>
              {t('fork.assistant.asks.retry', 'Retry')}
            </Button>
          </div>
        ) : null}
        <ul
          className={cn(
            'divide-y divide-border',
            asks.length > 1 && 'max-h-80 overflow-y-auto scrollbar-sleek'
          )}
        >
          {asks.map((ask) => (
            <li key={ask.id} className="min-w-0 space-y-2 px-3 py-2">
              <h4 className="text-sm font-medium">{assistantAskTitle(ask)}</h4>
              <AssistantAskReview
                ask={ask}
                onAnswer={(choice) => {
                  focusAfterAnswer?.()
                  void submitAssistantAsk(scope, ask, choice)
                }}
              />
            </li>
          ))}
          {inFlight.map(({ ask, choice }) => (
            <li key={ask.id} className="px-3 pb-2 text-sm">
              {assistantAskProcessing(choice)}
            </li>
          ))}
          {unconfirmed.map((ask) => (
            <li key={ask.id} className="px-3 pb-2 text-sm text-muted-foreground">
              <AssistantAskUnconfirmed ask={ask} />
            </li>
          ))}
        </ul>
      </section>
    </SecuritySurface>
  )
}

export function NativeChatAssistantAsks({
  sessionId,
  focusAfterAnswer
}: {
  sessionId: string | null
  focusAfterAnswer?: () => void
}) {
  return sessionId ? (
    <AssistantAsksSection
      key={sessionId}
      scope={{ hostId: 'local', sessionId }}
      className="mx-4 [[data-queue-panel]+&]:mt-2"
      focusAfterAnswer={focusAfterAnswer}
    />
  ) : null
}
