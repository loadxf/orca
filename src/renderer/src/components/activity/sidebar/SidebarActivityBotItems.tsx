import { useState } from 'react'
import { botRefKey } from '@/lib/bot-hosts'
import { ActivityInboxEntryRow } from '../inbox/activity-inbox-entries'
import type { ActivityInboxBot } from '../inbox/activity-inbox'
import {
  ActivityInboxBotItemsReader,
  useActivityInboxBotItems
} from '../inbox/ActivityInboxBotRows'

export function SidebarActivityBotItems({
  sources
}: {
  sources: readonly ActivityInboxBot[]
}): React.JSX.Element {
  const { itemsByBot, onItems } = useActivityInboxBotItems()
  const [openItem, setOpenItem] = useState<string | null>(null)
  const close = (): void => setOpenItem(null)
  const items = sources.flatMap(({ bot }) => {
    const botKey = botRefKey(bot)
    return (itemsByBot.get(botKey)?.items ?? []).map((item) => ({
      key: `item:${botKey}:${item.uid}`,
      bot,
      item
    }))
  })
  if (openItem !== null && !items.some(({ key }) => key === openItem)) {
    setOpenItem(null)
  }
  return (
    <>
      {sources.map(({ bot }) => (
        <ActivityInboxBotItemsReader key={botRefKey(bot)} bot={bot} onItems={onItems} />
      ))}
      {items.map(({ key, bot, item }) => (
        <ActivityInboxEntryRow
          key={key}
          entry={{ kind: 'item', key, at: item.lastActivityAt, bot, item, todo: true }}
          selected={openItem === key}
          popoverOpen={openItem === key}
          onPopoverOpenChange={(id, open) =>
            setOpenItem((current) => (open ? id : current === id ? null : current))
          }
          onClosePopover={close}
          onOpened={() => {}}
          onOpenThread={() => {}}
        />
      ))}
    </>
  )
}
