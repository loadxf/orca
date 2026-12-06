import { useCallback, useEffect, useRef } from 'react'
import { Alert } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { readAgentSessionErrorRefusal } from '../../../src/shared/agent-session/failures/agent-session-write-failure'
import type { BotAgent } from '../../../src/shared/bot-types'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { triggerError } from '../platform/haptics/haptics'
import { mobileAgentSessionRefusalText } from '../session/native-chat/agent-session/mobile-agent-session-refusal-text'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { botSessionStart } from './bot-sheet-operations'

export type BotChatStart = {
  /** The bot on its computer: one start at a time each. */
  key: string
  /** Its computer's client scoped to where the bot runs; null unless connected now. */
  client: RpcClient | null
  hostLabel: string
  botId: string
  agent?: BotAgent
  /** Opens the chat the host started; skipped once the screen that asked is gone or another start followed. */
  open: (sessionId: string) => void
  /** Called just before `open`. */
  onStarted?: () => void
}

// A disconnect fails the start at once; a host that never answers frees the bot after this.
const START_OPTIONS = { failWhenDisconnected: true, timeoutMs: 20_000 }

/**
 * Starts a new chat with a bot and opens it. The host hands back an empty chat already open rather
 * than another, so a blank chat becomes a thread only once something is sent. Resolves false when it
 * didn't open one, having said why when the owner is still there to hear it.
 */
export function useStartBotChat(
  /** What the screen shows, for a screen that swaps its own pages: a change drops the starts before it. */
  view?: string | null
): (start: BotChatStart) => Promise<boolean> {
  const t = useMobileTranslation()
  const starting = useRef(new Set<string>())
  const latest = useRef(0)
  useEffect(() => {
    latest.current += 1
  }, [view])
  const present = useRef({ mounted: true, focused: true })
  useEffect(() => {
    present.current.mounted = true
    return () => {
      present.current.mounted = false
    }
  }, [])
  useFocusEffect(
    useCallback(() => {
      present.current.focused = true
      return () => {
        present.current.focused = false
      }
    }, [])
  )
  return useCallback(
    async ({ key, client, hostLabel, botId, agent, open, onStarted }) => {
      if (starting.current.has(key)) {
        return false
      }
      if (!client) {
        triggerError()
        Alert.alert(
          t('bots.list.cantReach', 'Can’t reach {{host}}. Its bots show when it’s back.', {
            host: hostLabel
          })
        )
        return false
      }
      latest.current += 1
      const attempt = latest.current
      // The owner tapped something else, or left this screen, while the host answered.
      const superseded = () =>
        attempt !== latest.current || !present.current.mounted || !present.current.focused
      starting.current.add(key)
      try {
        const { sessionId } = botSessionStart.interpret(
          await botSessionStart.request(
            client,
            { botId, ...(agent ? { agent } : {}) },
            START_OPTIONS
          )
        )
        if (superseded()) {
          return false
        }
        onStarted?.()
        open(sessionId)
        return true
      } catch (error) {
        if (!superseded()) {
          triggerError()
          const refusal = readAgentSessionErrorRefusal(error)
          Alert.alert(
            t('bots.chatStartFailed', 'Couldn’t start the chat'),
            refusal ? mobileAgentSessionRefusalText(refusal, t) : undefined
          )
        }
        return false
      } finally {
        starting.current.delete(key)
      }
    },
    [t]
  )
}
