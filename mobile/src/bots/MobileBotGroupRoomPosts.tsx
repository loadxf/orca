import { useMemo } from 'react'
import type { BotGroupMessage } from '../../../src/shared/bots/bot-group'
import { botGroupRoomOrder } from '../../../src/shared/bots/bot-group-room-order'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { BotItemAnswerContext } from './bot-item-open'
import type { PhoneBot } from './host-bots-operations'
import { hostBotsKey } from './host-bots-read'
import { MobileBotGroupPost } from './MobileBotGroupPost'
import type { MobileBotGroupSession } from './MobileBotGroupTurns'
import { memberItemReads } from './phone-group-items-freshness'
import type { BotGroupItemReads } from './use-mobile-bot-group-transcript'

/** A group room's posts; members' notes carry their items' Needs you cards, answered on the group's host. */
export function MobileBotGroupRoomPosts({
  messages,
  client,
  bots,
  sessions,
  hostId,
  hostName,
  itemReads,
  connected,
  answers,
  onError,
  onOpenItems,
  onStop,
  onReply
}: {
  messages: readonly BotGroupMessage[]
  client: RpcClient
  bots: readonly PhoneBot[]
  sessions: ReadonlyMap<string, MobileBotGroupSession>
  hostId: string
  hostName: string
  itemReads: BotGroupItemReads
  connected: boolean
  /** The group's host serves items to the phone. */
  answers: boolean
  onError: (message: string) => void
  onOpenItems: () => void
  onStop: (botId: string) => void
  onReply: (botId: string) => void
}) {
  const host = useMemo(
    () =>
      answers
        ? {
            client,
            hostKey: hostBotsKey(hostId),
            hostId,
            hostName,
            reads: (botId: string) => memberItemReads(itemReads, botId),
            open: onOpenItems,
            online: connected,
            showToast: onError
          }
        : null,
    [answers, client, hostId, hostName, itemReads, onOpenItems, connected, onError]
  )
  return (
    <BotItemAnswerContext.Provider value={host}>
      {botGroupRoomOrder(messages).map((message) => (
        <MobileBotGroupPost
          key={message.id}
          message={message}
          client={client}
          bots={bots}
          sessions={sessions}
          onStop={onStop}
          onReply={onReply}
        />
      ))}
    </BotItemAnswerContext.Provider>
  )
}
