import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { SpinnerFrame } from '@/components/ui/LoadingSpinner'
import type { ChatConditionStatus } from '../../../../shared/fork-bots/chat-condition-status'

export function ChatConditionBadge({
  condition,
  size = 'xs',
  className,
  onClick
}: {
  condition: ChatConditionStatus | null | undefined
  size?: 'xs' | 'sm'
  className?: string
  /** Makes the badge a button, e.g. Resolve asking the chat to fix itself. */
  onClick?: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!condition) {
    return null
  }
  // The icon alone stands for the status; its word is the tooltip and what a screen reader says.
  const iconClass = size === 'sm' ? 'size-4 shrink-0' : 'size-3.5 shrink-0'

  const label =
    condition === 'done'
      ? t('fork.chatCondition.done', 'Done')
      : condition === 'resolve'
        ? t('fork.chatCondition.resolve', 'Resolve')
        : condition === 'working'
          ? t('fork.chatCondition.working', 'Working')
          : t('fork.chatCondition.needsYou', 'Needs You')

  const toneClass =
    condition === 'done'
      ? 'text-chat-condition-done'
      : condition === 'resolve'
        ? 'text-chat-condition-resolve'
        : condition === 'working'
          ? 'text-chat-condition-working'
          : 'text-chat-condition-needs-you'

  const icon =
    condition === 'done' ? (
      <CircleCheck className={iconClass} aria-hidden="true" />
    ) : condition === 'resolve' ? (
      <CircleAlert className={iconClass} aria-hidden="true" />
    ) : condition === 'working' ? (
      <SpinnerFrame>
        <CircleDashed className={cn(iconClass, 'block')} aria-hidden="true" />
      </SpinnerFrame>
    ) : (
      <TriangleAlert className={iconClass} aria-hidden="true" />
    )

  const classes = cn('inline-flex shrink-0 items-center gap-1 leading-none', toneClass, className)
  if (onClick) {
    return (
      <button
        type="button"
        data-chat-condition={condition}
        className={cn(
          classes,
          'cursor-pointer rounded-sm hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
        )}
        title={t('fork.chatCondition.resolveAction', 'Resolve: ask the chat to fix it')}
        aria-label={t('fork.chatCondition.resolveAction', 'Resolve: ask the chat to fix it')}
        onClick={onClick}
      >
        {icon}
        {/* A button, not a status: its word says what a click does (sends the chat a fix request). */}
        <span className={size === 'sm' ? 'text-xs font-medium' : 'text-2xs font-medium'}>
          {label}
        </span>
      </button>
    )
  }
  return (
    <span
      data-chat-condition={condition}
      className={classes}
      role="img"
      aria-label={label}
      title={label}
    >
      {icon}
    </span>
  )
}
