// The blue count of unread chats on a bot or project row; nothing at zero.
import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'

export function UnreadCountBubble({ count }: { count: number }): React.JSX.Element | null {
  const t = useTranslate()
  if (count <= 0) {
    return null
  }
  return (
    <span
      className="ml-auto flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-unread px-1 text-[10px] leading-none font-semibold text-background tabular-nums"
      aria-label={t('fork.bots.unreadChats', '{{count}} unread chats', {
        count,
        defaultValue_one: '{{count}} unread chat'
      })}
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}
