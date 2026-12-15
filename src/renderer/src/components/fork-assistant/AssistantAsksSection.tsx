import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SecuritySurface } from '@/components/ui/security-surface'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../shared/fork-assistant/assistant-asks'
import { answerAssistantAsk, useAssistantAsks } from './use-assistant-asks'

export function AssistantAskRows({
  asks,
  busy,
  onAnswer
}: {
  asks: readonly AssistantAsk[]
  busy: ReadonlySet<string>
  onAnswer: (ask: AssistantAsk, choice: 'approve' | 'decline') => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ul className="flex flex-col divide-y divide-border">
      {asks.map((ask) => (
        <li key={ask.id} className="min-w-0 px-3 py-2">
          <p className="wrap-anywhere text-sm text-foreground">{ask.summary}</p>
          {!ask.origin || ask.origin.sessionId === null ? (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {ask.origin
                ? t('fork.assistant.asks.botLevel', 'Bot-level request')
                : t('fork.assistant.asks.originUnavailable', 'Origin chat unavailable')}
            </p>
          ) : null}
          {ask.approvalUnavailable ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{ask.approvalUnavailable}</p>
          ) : null}
          <details className="mt-1 text-xs text-muted-foreground">
            <summary className="w-fit cursor-pointer rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {t('fork.assistant.asks.showCall', 'Show exactly what runs')}
            </summary>
            <pre className="mt-1 max-h-32 overflow-auto scrollbar-sleek whitespace-pre-wrap wrap-anywhere rounded bg-muted px-2 py-1 font-mono text-xs">
              {`${ask.method}\n${JSON.stringify(ask.params, null, 2)}`}
            </pre>
          </details>
          <div className="mt-1 flex flex-wrap justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy.has(ask.id)}
              onClick={() => onAnswer(ask, 'decline')}
            >
              {t('fork.assistant.asks.decline', 'Decline')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={busy.has(ask.id) || Boolean(ask.approvalUnavailable)}
              onClick={() => onAnswer(ask, 'approve')}
            >
              {t('fork.assistant.asks.approve', 'Approve')}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function AssistantAsksSection({
  scope,
  className
}: {
  scope: AssistantAskScope
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const { asks, busy, failed, retry } = useAssistantAsks(scope)
  const [error, setError] = useState<string | null>(null)
  const [decision, setDecision] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const headingId = useId()
  const title = t('fork.assistant.asks.title', 'Waiting for your OK')
  if (asks.length === 0 && !error && !failed && !decision) {
    return null
  }
  return (
    <SecuritySurface>
      <section
        aria-labelledby={headingId}
        className={cn('min-w-0 rounded-md border bg-card', className)}
      >
        <h3
          id={headingId}
          ref={heading}
          tabIndex={-1}
          className="px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          {asks.length === 0 && decision
            ? t('fork.assistant.asks.decisionTitle', 'Approval decision')
            : title}
        </h3>
        {failed ? (
          <div className="px-3 pb-2 text-sm" role="status">
            {t('fork.assistant.asks.readFailed', 'Could not load requests.')}
            <Button type="button" variant="link" size="sm" onClick={retry}>
              {t('fork.assistant.asks.retry', 'Retry')}
            </Button>
          </div>
        ) : null}
        {error ? (
          <div className="px-3 pb-2 text-sm text-destructive" role="alert">
            {error}
            <Button type="button" variant="link" size="sm" onClick={() => setError(null)}>
              {t('fork.assistant.asks.dismiss', 'Dismiss')}
            </Button>
          </div>
        ) : null}
        {decision ? (
          <div className="flex items-center justify-between px-3 pb-2 text-sm" role="status">
            <span>{decision}</span>
            <Button type="button" variant="link" size="sm" onClick={() => setDecision(null)}>
              {t('fork.assistant.asks.dismiss', 'Dismiss')}
            </Button>
          </div>
        ) : null}
        <div className="max-h-56 overflow-y-auto scrollbar-sleek">
          <AssistantAskRows
            asks={asks}
            busy={busy}
            onAnswer={(ask, choice) => {
              if (
                document.activeElement instanceof HTMLElement &&
                heading.current?.parentElement?.contains(document.activeElement)
              ) {
                heading.current.focus({ preventScroll: true })
              }
              setError(null)
              setDecision(null)
              void answerAssistantAsk(scope, ask, choice).then(
                (result) => {
                  if (!result.ok) {
                    setError(result.message)
                  } else {
                    setDecision(
                      choice === 'approve'
                        ? t('fork.assistant.asks.approved', 'Approved')
                        : t('fork.assistant.asks.declined', 'Declined')
                    )
                  }
                },
                () => {
                  setError(
                    t(
                      'fork.assistant.asks.answerFailed',
                      'Could not confirm the decision. Check the current requests before trying again.'
                    )
                  )
                }
              )
            }}
          />
        </div>
      </section>
    </SecuritySurface>
  )
}

export function NativeChatAssistantAsks({ sessionId }: { sessionId: string | null }) {
  return sessionId ? (
    <AssistantAsksSection key={sessionId} scope={{ hostId: 'local', sessionId }} className="mx-4" />
  ) : null
}
