import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { MobileHomeData } from '../use-mobile-home-data'
import type { HomeBotRow } from './home-bot-rows'
import { askBotRowChat } from '../../bots/bot-row-chat'
import { useStartHomeBotChat, type StartableBot } from './use-start-home-bot-chat'

/** Home's bot rows: a bot opens on its latest chat, else its Home Chat; a room on its page. */
export function useHomeBotOpen(
  data: Pick<MobileHomeData, 'allClients' | 'hostStates'>,
  /** Home's page now (null for the menu): moving to another page drops a start still waiting. */
  page: string | null
): (row: HomeBotRow) => void {
  const t = useMobileTranslation()
  const router = useRouter()
  const startBotChat = useStartHomeBotChat(data, page)
  // Started after the commit the tap lands in: a page Home resets in that same pass (a drawer's pick
  // on coming back) is then already shown, so only a page the owner moves to later drops the start.
  const queued = useRef<StartableBot | null>(null)
  const [taps, setTaps] = useState(0)
  useEffect(() => {
    const row = queued.current
    queued.current = null
    if (row) {
      void startBotChat(row, { ask: (client) => askBotRowChat(client, row.bot.id) })
    }
  }, [taps, startBotChat])
  return useCallback(
    (row) => {
      if (row.offline) {
        Alert.alert(
          t('bots.list.cantReach', 'Can’t reach {{host}}. Its bots show when it’s back.', {
            host: row.hostLabel
          })
        )
      } else if (row.kind !== 'bot') {
        router.push(
          `/h/${encodeURIComponent(row.pairedHostId)}/group/${encodeURIComponent(row.group.id)}`
        )
      } else {
        queued.current = row
        setTaps((count) => count + 1)
      }
    },
    [router, t]
  )
}
