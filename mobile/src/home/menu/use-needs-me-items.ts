import { useEffect, useMemo, useRef, useState } from 'react'
import { botItemGroupOf, botItemStaleDays } from '../../../../src/shared/bots/bot-item-groups'
import type { BotItem } from '../../../../src/shared/bots/bot-items'
import { readBotItems } from '../../bots/items/bot-item-operations'
import { botPlaceClient } from '../../bots/use-open-bot-home'
import type { HomeBotRow } from '../bots/home-bot-rows'
import type { MobileHomeData } from '../use-mobile-home-data'

type ItemBot = Extract<HomeBotRow, { kind: 'bot' }>

/** One item that waits on the owner, with the bot row it opens through. */
export type NeedsMeItem = { row: ItemBot; item: BotItem }

export type NeedsMeItems = {
  /** Newest activity first. */
  items: readonly NeedsMeItem[]
  /** Bot rows whose items couldn't be read: they stay listed as bots. */
  unread: ReadonlySet<string>
}

const NONE: NeedsMeItems = { items: [], unread: new Set() }

/** The bots whose list counts Needs you items, read through their own computer while `showing`. */
function itemBots(rows: readonly HomeBotRow[]): ItemBot[] {
  return rows.filter(
    (row): row is ItemBot => row.kind === 'bot' && !row.offline && (row.itemsNeedingYou ?? 0) > 0
  )
}

/** Each Needs you item of every bot that has one, as its Items tab groups them (stale and snoozed
 *  ones are not), read again when a bot's count changes or the page shows. */
export function useNeedsMeItems(
  data: Pick<MobileHomeData, 'bots' | 'allClients' | 'hostStates'>,
  showing: boolean
): NeedsMeItems {
  const bots = useMemo(() => itemBots(data.bots.rows), [data.bots.rows])
  // Rows and clients change identity every poll; a read is due only when which bots wait, or how
  // many items, changes, and takes the latest of them.
  const due = bots.map((row) => `${row.key}\u0000${row.itemsNeedingYou}`).join('\n')
  const latest = useRef({ bots, allClients: data.allClients, hostStates: data.hostStates })
  latest.current = { bots, allClients: data.allClients, hostStates: data.hostStates }
  const [read, setRead] = useState<NeedsMeItems | null>(null)
  useEffect(() => {
    if (!showing || due === '') {
      return
    }
    let current = true
    const { bots: asked, allClients, hostStates } = latest.current
    void Promise.all(
      asked.map(async (row) => {
        const paired =
          hostStates[row.pairedHostId] === 'connected'
            ? allClients.find((entry) => entry.hostId === row.pairedHostId)?.client
            : undefined
        if (!paired) {
          return { row, items: null }
        }
        const answer = await readBotItems(botPlaceClient(paired, row), row.bot.id)
        return { row, items: answer.kind === 'read' ? answer.value.items : null }
      })
    ).then((answers) => {
      if (!current) {
        return
      }
      const unread = new Set<string>()
      const items: NeedsMeItem[] = []
      for (const { row, items: read } of answers) {
        if (read === null) {
          unread.add(row.key)
          continue
        }
        const staleDays = botItemStaleDays(row.bot.itemsStale)
        for (const item of read) {
          if (botItemGroupOf(item, staleDays, Date.now()) === 'needs_you') {
            items.push({ row, item })
          }
        }
      }
      items.sort((a, b) => b.item.lastActivityAt - a.item.lastActivityAt)
      setRead({ items, unread })
    })
    return () => {
      current = false
    }
  }, [due, showing])
  return due === '' ? NONE : (read ?? NONE)
}
