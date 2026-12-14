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

/** Each bot's last read, by row key: its Needs you items, or null when they couldn't be read. */
const NO_READS: ReadonlyMap<string, readonly BotItem[] | null> = new Map()

/** The bots whose list counts Needs you items, read through their own computer while `showing`. */
function itemBots(rows: readonly HomeBotRow[]): ItemBot[] {
  return rows.filter(
    (row): row is ItemBot => row.kind === 'bot' && !row.offline && (row.itemsNeedingYou ?? 0) > 0
  )
}

/** Each Needs you item of every bot that has one, as its Items tab groups them (stale and snoozed
 *  ones are not), newest activity first. A bot's items are read again whenever its computer's bots
 *  are (an item changing there reads them), or its count changes, and each bot shows its answer as it
 *  comes; a bot whose read failed is left out, so it stays listed as a bot, and tries again then. */
export function useNeedsMeItems(
  data: Pick<MobileHomeData, 'bots' | 'botsByHost' | 'allClients' | 'hostStates'>,
  showing: boolean
): readonly NeedsMeItem[] {
  const bots = useMemo(() => itemBots(data.bots.rows), [data.bots.rows])
  const { allClients, hostStates, botsByHost } = data
  // Rows and clients change identity on every redraw; a read is due when the bot's computer read its
  // bots again (its time), its count changes, or its computer connects.
  const dueByBot = new Map(
    bots.map((row) => [
      row.key,
      [
        row.itemsNeedingYou,
        botsByHost[row.pairedHostId]?.readAt ?? 0,
        hostStates[row.pairedHostId] === 'connected'
      ].join('\u0000')
    ])
  )
  const due = [...dueByBot].map((entry) => entry.join('\u0000')).join('\n')
  const latest = useRef({ bots, allClients, hostStates, dueByBot })
  latest.current = { bots, allClients, hostStates, dueByBot }
  const [reads, setReads] = useState(NO_READS)
  // What each bot was last asked at; a hidden page asks again when shown.
  const asked = useRef(new Map<string, string>())
  useEffect(() => {
    if (!showing) {
      asked.current.clear()
      return
    }
    const { bots: rows, allClients: clients, hostStates: states, dueByBot: dues } = latest.current
    for (const row of rows) {
      const rowDue = dues.get(row.key) ?? ''
      if (asked.current.get(row.key) === rowDue) {
        continue
      }
      asked.current.set(row.key, rowDue)
      const paired =
        states[row.pairedHostId] === 'connected'
          ? clients.find((entry) => entry.hostId === row.pairedHostId)?.client
          : undefined
      const settle = (items: readonly BotItem[] | null) => {
        // A later ask of this bot, or the page hiding, makes this answer stale.
        if (asked.current.get(row.key) === rowDue) {
          setReads((current) => new Map(current).set(row.key, items))
        }
      }
      if (!paired) {
        settle(null)
        continue
      }
      void readBotItems(botPlaceClient(paired, row), row.bot.id).then((answer) => {
        if (answer.kind !== 'read') {
          settle(null)
          return
        }
        const staleDays = botItemStaleDays(row.bot.itemsStale)
        settle(
          answer.value.items.filter(
            (item) => botItemGroupOf(item, staleDays, Date.now()) === 'needs_you'
          )
        )
      })
    }
  }, [due, showing])
  return useMemo(() => {
    // Only bots listed now, each with its row now: a bot gone from the list takes its items with it.
    const items = bots.flatMap((row) => (reads.get(row.key) ?? []).map((item) => ({ row, item })))
    return items.sort((a, b) => b.item.lastActivityAt - a.item.lastActivityAt)
  }, [bots, reads])
}
