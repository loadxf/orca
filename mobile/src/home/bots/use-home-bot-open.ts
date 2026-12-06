import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { useOpenBotHome } from '../../bots/use-open-bot-home'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { MobileHomeData } from '../use-mobile-home-data'
import type { HomeBotRow } from './home-bot-rows'
import { useStartHomeBotChat, type StartableBot } from './use-start-home-bot-chat'

/** `new-chat`: a bot's row is where a new chat with it starts. `home`: its Home Chat. */
export type HomeBotOpen = 'new-chat' | 'home'

/** Home's bot rows: a bot opens on a new chat (or its Home Chat), a room on its page. */
export function useHomeBotOpen(
  data: Pick<MobileHomeData, 'allClients' | 'hostStates'>,
  /** Home's page now (null for the menu): moving to another page drops a start still waiting. */
  page: string | null
): (row: HomeBotRow, open?: HomeBotOpen) => void {
  const t = useMobileTranslation()
  const router = useRouter()
  const openBotHome = useOpenBotHome({ standalone: true })
  const startBotChat = useStartHomeBotChat(data, page)
  // Started after the commit the tap lands in: a page Home resets in that same pass (a drawer's pick
  // on coming back) is then already shown, so only a page the owner moves to later drops the start.
  const queued = useRef<StartableBot | null>(null)
  const [taps, setTaps] = useState(0)
  useEffect(() => {
    const row = queued.current
    queued.current = null
    if (row) {
      void startBotChat(row)
    }
  }, [taps, startBotChat])
  return useCallback(
    (row, open = 'new-chat') => {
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
      } else if (open === 'home') {
        openBotHome(row, row.bot)
      } else {
        queued.current = row
        setTaps((count) => count + 1)
      }
    },
    [openBotHome, router, t]
  )
}
