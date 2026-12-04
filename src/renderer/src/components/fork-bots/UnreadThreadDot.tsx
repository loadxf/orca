// The green leading dot on an unread thread row. A read row keeps the empty slot, so titles line up.
import type React from 'react'
import { cn } from '@/lib/class-names'

export function UnreadThreadDot({
  unread,
  className
}: {
  unread: boolean
  className?: string
}): React.JSX.Element {
  return (
    <span
      aria-hidden
      data-unread-thread-dot={unread ? '' : undefined}
      className={cn(
        'pointer-events-none flex size-1.5 shrink-0 items-center justify-center',
        className
      )}
    >
      {unread ? <span className="size-1.5 rounded-full bg-status-success" /> : null}
    </span>
  )
}
