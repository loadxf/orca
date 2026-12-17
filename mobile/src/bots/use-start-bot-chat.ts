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
  /** The bot on its computer: one ask of its host at a time each, which a repeated tap shares. */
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
  /** What asks the host for the chat; a new chat by default. Its refusal is said as a start's is. */
  ask?: (client: RpcClient) => Promise<string>
  /** Says why it failed where an alert can't show (the web shell); an alert by default. */
  reportError?: (message: string) => void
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
  const asking = useRef(new Map<string, Promise<string>>())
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
    async ({ key, client, hostLabel, botId, agent, open, onStarted, ask, reportError }) => {
      const say = reportError ?? ((message: string) => Alert.alert(message))
      if (!client) {
        triggerError()
        say(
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
      // A tap on a bot whose ask is still out waits on that ask, so only the newest tap opens.
      let pending = asking.current.get(key)
      if (!pending) {
        const started = ask
          ? ask(client)
          : botSessionStart
              .request(client, { botId, ...(agent ? { agent } : {}) }, START_OPTIONS)
              .then((reply) => botSessionStart.interpret(reply).sessionId)
        pending = started.finally(() => {
          if (asking.current.get(key) === pending) {
            asking.current.delete(key)
          }
        })
        asking.current.set(key, pending)
      }
      try {
        const sessionId = await pending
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
          const title = t('bots.chatStartFailed', 'Couldn’t start the chat')
          const reason = refusal ? mobileAgentSessionRefusalText(refusal, t) : undefined
          if (reportError) {
            reportError(reason ?? title)
          } else {
            Alert.alert(title, reason)
          }
        }
        return false
      }
    },
    [t]
  )
}
