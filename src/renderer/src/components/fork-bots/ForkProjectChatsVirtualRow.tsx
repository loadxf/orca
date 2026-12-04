// A project's room and the bot chats filed under it, listed right under its header in the sidebar
// (fork-owned).
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { useTranslate } from '@/i18n/use-translate'
import { useBots } from '@/lib/bot-catalog'
import { cn } from '@/lib/class-names'
import { formatShortTimeAgo } from '../../../../shared/time-format/short-time-ago'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'
import { isLocalExecutionHost } from '../../../../shared/execution-host/execution-host'
import { BotChatStatusSlot } from '../bots/BotChatOriginIcon'
import { BotChatContextMenu } from '../bots/BotChatRowMenu'
import { openBotSession } from '../bots/bot-session-open'
import { useBotChatTree } from '../bots/use-bot-chat-tree'
import { getVirtualRowTransform } from '../sidebar/worktree-list/viewport/virtual-rows'
import type { ForkProjectChatsRow } from '../../../../shared/fork-bots/fork-project-chats-row-type'
import { ForkProjectRoomLine } from './ForkProjectRoomLine'
import { classifyBotChatCondition } from '../../../../shared/fork-bots/chat-condition-status'
import { ChatConditionBadge } from './ChatConditionBadge'
import { ChatFinishPill } from './ChatFinishPill'
import { UnreadThreadDot } from './UnreadThreadDot'
import { botTarget } from '@/lib/bot-hosts'

type FiledChat = { bot: Bot; chat: BotChatTreeChat }

/** Reads one bot's chats and reports the filed ones; renders nothing. */
function BotFiledChatsReader({
  bot,
  chatIds,
  onChats
}: {
  bot: Bot
  chatIds: ReadonlySet<string>
  onChats: (botId: string, chats: FiledChat[]) => void
}): null {
  const { chats } = useBotChatTree(bot)
  useEffect(() => {
    onChats(
      bot.id,
      chats.filter((chat) => chatIds.has(chat.chatId)).map((chat) => ({ bot, chat }))
    )
  }, [bot, chats, chatIds, onChats])
  return null
}

function FiledChatLine({ bot, chat }: FiledChat): React.JSX.Element {
  const t = useTranslate()
  const open = (): void => openBotSession(bot, chat.chatId)
  const condition = classifyBotChatCondition(chat)
  const canFinish =
    !chat.closed &&
    !chat.run &&
    (condition === 'done' || condition === 'resolve') &&
    chat.live === 'idle' &&
    chat.runningTotal === 0
  return (
    <BotChatContextMenu bot={bot} chat={chat} onOpen={open}>
      <div
        role="button"
        tabIndex={0}
        data-fork-project-chat={chat.chatId}
        aria-label={[
          t('fork.bots.projectChats.rowLabel', '{{title}}, with {{bot}}', {
            title: chat.title,
            bot: bot.name
          }),
          chat.unread ? t('bots.chats.unread', 'Unread') : null
        ]
          .filter(Boolean)
          .join(' · ')}
        className="group/fork-chat flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded-md pr-2 pl-1 text-xs text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onClick={open}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            open()
          }
        }}
      >
        <UnreadThreadDot unread={chat.unread} />
        <BotChatStatusSlot chat={chat} />
        <span
          className={cn('min-w-0 flex-1 truncate text-foreground', chat.unread && 'font-semibold')}
        >
          {chat.title}
        </span>
        <span className="max-w-[30%] shrink-0 truncate rounded-sm bg-muted px-1 text-2xs">
          {bot.name}
        </span>
        {canFinish ? (
          <ChatFinishPill
            target={botTarget(bot)}
            sessionId={chat.liveSessionId ?? chat.chatId}
            className="group-hover/fork-chat:opacity-90"
          />
        ) : null}
        {condition ? (
          <ChatConditionBadge condition={condition} />
        ) : chat.lastActiveAt > 0 ? (
          <span className="shrink-0 text-2xs tabular-nums">
            {formatShortTimeAgo(chat.lastActiveAt)}
          </span>
        ) : null}
      </div>
    </BotChatContextMenu>
  )
}

function ForkProjectChats({ row }: { row: ForkProjectChatsRow }): React.JSX.Element | null {
  const bots = useBots()
  const [byBot, setByBot] = useState<ReadonlyMap<string, FiledChat[]>>(new Map())
  const filedBots = useMemo(() => {
    const chatIdsByBot = new Map<string, Set<string>>()
    for (const filing of row.filings) {
      const ids = chatIdsByBot.get(filing.botId) ?? new Set<string>()
      ids.add(filing.chatId)
      chatIdsByBot.set(filing.botId, ids)
    }
    return bots
      .filter((bot) => isLocalExecutionHost(bot.hostId) && chatIdsByBot.has(bot.id))
      .map((bot) => ({ bot, chatIds: chatIdsByBot.get(bot.id) ?? new Set<string>() }))
  }, [bots, row.filings])
  const onChats = useCallback((botId: string, chats: FiledChat[]) => {
    setByBot((previous) => new Map(previous).set(botId, chats))
  }, [])
  const listed = useMemo(
    () =>
      filedBots
        .flatMap(({ bot }) => byBot.get(bot.id) ?? [])
        .sort((left, right) => right.chat.lastActiveAt - left.chat.lastActiveAt),
    [filedBots, byBot]
  )
  return (
    <>
      {filedBots.map(({ bot, chatIds }) => (
        <BotFiledChatsReader key={bot.id} bot={bot} chatIds={chatIds} onChats={onChats} />
      ))}
      {listed.length > 0 || row.roomGroupId ? (
        <div className="flex flex-col gap-0.5 pb-1 pl-5">
          {row.roomGroupId ? <ForkProjectRoomLine groupId={row.roomGroupId} /> : null}
          {listed.map(({ bot, chat }) => (
            <FiledChatLine key={chat.chatId} bot={bot} chat={chat} />
          ))}
        </div>
      ) : null}
    </>
  )
}

export function renderForkProjectChatsVirtualRow(args: {
  row: ForkProjectChatsRow
  vItem: VirtualItem
  measureVirtualRowElement: (element: HTMLDivElement | null) => void
}): React.JSX.Element {
  const { row, vItem } = args
  return (
    <div
      key={vItem.key}
      role="presentation"
      data-worktree-virtual-row
      data-worktree-virtual-row-key={String(vItem.key)}
      data-worktree-virtual-row-start={vItem.start}
      data-index={vItem.index}
      ref={args.measureVirtualRowElement}
      className="absolute top-0 right-0 left-0"
      style={{ transform: getVirtualRowTransform(vItem.start) }}
    >
      <ForkProjectChats row={row} />
    </div>
  )
}
