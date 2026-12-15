import { useEffect, useState } from 'react'
import { soulDescription } from '../../../../shared/bot-soul'
import { botTemplateText } from '../../../../shared/bots/bot-template-text'
import { useTranslate } from '@/i18n/use-translate'
import { useBotHostOffline } from '@/lib/bot-host-views'
import { type BotHome, readBotSoul } from '../settings/bots/bot-home-files'
import { useStableBotHome } from '../settings/bots/use-bot-home-file'

export function useBotSoulDescription(listedHome: BotHome | null): string | null {
  const t = useTranslate()
  const [description, setDescription] = useState<string | null>(null)
  const home = useStableBotHome(listedHome)
  const offline = useBotHostOffline(listedHome?.bot.hostId ?? 'local')
  useEffect(() => {
    setDescription(null)
    if (!home || offline) {
      return
    }
    let latest = 0
    const read = () => {
      const ticket = ++latest
      void readBotSoul(home).then(
        ({ approved }) => {
          if (ticket === latest) {
            setDescription(approved?.text ? soulDescription(approved.text) : null)
          }
        },
        () => {
          if (ticket === latest) {
            setDescription(null)
          }
        }
      )
    }
    const stop = window.api.forkBots.onChanged(read)
    window.addEventListener('focus', read)
    read()
    return () => {
      latest += 1
      stop()
      window.removeEventListener('focus', read)
    }
  }, [home, offline])
  return description === null ? null : botTemplateText(description, t)
}
