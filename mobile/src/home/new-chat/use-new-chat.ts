import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from 'react-native'
import { chatPaneKey } from '../../../../src/shared/agent-session/view/chat-pane-address'
import { readAgentSessionErrorRefusal } from '../../../../src/shared/agent-session/failures/agent-session-write-failure'
import { isBotAgent, type BotAgent } from '../../../../src/shared/bot-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../src/shared/execution-host/execution-host'
import { botSessionStart } from '../../bots/bot-sheet-operations'
import { botHomeWorktreeId } from '../../bots/host-bots-read'
import { readBotAgentChoices } from '../../bots/new-bot-host-reads'
import { botPlaceClient } from '../../bots/use-open-bot-home'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { triggerError } from '../../platform/haptics/haptics'
import { mobileAgentSessionRefusalText } from '../../session/native-chat/agent-session/mobile-agent-session-refusal-text'
import { useOpenMobileSession } from '../../session/use-open-mobile-session'
import type { HomeBotRow } from '../bots/home-bot-rows'
import type { MobileHomeData } from '../use-mobile-home-data'

export type NewChatBot = Extract<HomeBotRow, { kind: 'bot' }>

/** The menu's New chat: which bot and agent, the assistant and its own agent picked each time it opens. */
export function useNewChat(data: MobileHomeData) {
  const t = useMobileTranslation()
  const openMobileSession = useOpenMobileSession()
  const [open, setOpen] = useState(false)
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  const [agentPick, setAgentPick] = useState<{ botKey: string; agent: BotAgent } | null>(null)
  const [choices, setChoices] = useState<{ botKey: string; agents: readonly BotAgent[] } | null>(
    null
  )
  const [starting, setStarting] = useState(false)
  // Two taps in one frame both see `starting` false; this holds the second off.
  const startingRef = useRef(false)
  const { allClients, hostStates } = data
  // Only a bot on a computer connected now can start a chat; a kept row of one still dialing can't.
  const bots = useMemo(
    () =>
      data.bots.rows.filter(
        (row): row is NewChatBot =>
          row.kind === 'bot' && row.offline !== true && hostStates[row.pairedHostId] === 'connected'
      ),
    [data.bots.rows, hostStates]
  )
  const picked =
    bots.find((row) => row.key === pickedKey) ?? bots.find((row) => row.assistant) ?? bots[0]
  const ownAgent = picked && isBotAgent(picked.bot.agent) ? picked.bot.agent : undefined
  const agent = (agentPick?.botKey === picked?.key ? agentPick?.agent : undefined) ?? ownAgent

  const clientFor = useCallback(
    (row: NewChatBot) => {
      const paired = allClients.find((entry) => entry.hostId === row.pairedHostId)?.client
      return paired ? botPlaceClient(paired, row) : null
    },
    [allClients]
  )

  // The agents the bot's computer offers, read for the bot picked while the choice is open. Keyed on
  // the bot and its connection, not the row, which Home redraws on every read.
  const pickedRowKey = picked?.key
  const pickedHostId = picked?.pairedHostId
  const pickedExecutionHost = picked?.executionHost
  const pairedClient = pickedHostId
    ? (allClients.find((entry) => entry.hostId === pickedHostId)?.client ?? null)
    : null
  useEffect(() => {
    if (!open || !pickedRowKey || !pickedHostId || !pickedExecutionHost || !pairedClient) {
      return undefined
    }
    let live = true
    const client = botPlaceClient(pairedClient, {
      pairedHostId: pickedHostId,
      executionHost: pickedExecutionHost
    })
    void readBotAgentChoices(client).then((agents) => {
      if (live) {
        setChoices({ botKey: pickedRowKey, agents })
      }
    })
    return () => {
      live = false
    }
  }, [open, pickedRowKey, pickedHostId, pickedExecutionHost, pairedClient])

  // The bot's own agent first: a new chat with it is what the bot's own chats run on.
  const agents = useMemo((): readonly BotAgent[] => {
    const offered = choices && picked && choices.botKey === picked.key ? choices.agents : []
    return ownAgent ? [ownAgent, ...offered.filter((choice) => choice !== ownAgent)] : offered
  }, [choices, picked, ownAgent])

  // The default is fixed as the choices open, so a re-sort while they show can't swap the bot.
  const show = useCallback(() => {
    setPickedKey((bots.find((row) => row.assistant) ?? bots[0])?.key ?? null)
    setAgentPick(null)
    setOpen(true)
  }, [bots])
  // Not while its chat is starting: the start would still open it once it lands.
  const hide = useCallback(() => {
    if (!startingRef.current) {
      setOpen(false)
    }
  }, [])
  const pickBot = useCallback((row: NewChatBot) => setPickedKey(row.key), [])
  const pickAgent = useCallback(
    (choice: BotAgent) => picked && setAgentPick({ botKey: picked.key, agent: choice }),
    [picked]
  )

  const start = useCallback(async () => {
    if (!picked || startingRef.current) {
      return
    }
    const client = clientFor(picked)
    if (!client) {
      triggerError()
      Alert.alert(
        t('bots.list.cantReach', 'Can’t reach {{host}}. Its bots show when it’s back.', {
          host: picked.hostLabel
        })
      )
      return
    }
    startingRef.current = true
    setStarting(true)
    try {
      const { sessionId } = botSessionStart.interpret(
        await botSessionStart.request(client, {
          botId: picked.bot.id,
          // Its own agent is the host's default for the bot, even one this build can't name.
          ...(agent && agent !== ownAgent ? { agent } : {})
        })
      )
      setOpen(false)
      openMobileSession({
        hostId: picked.pairedHostId,
        worktreeId: botHomeWorktreeId(picked.bot),
        name: picked.bot.name,
        paneKey: chatPaneKey(sessionId),
        standalone: true,
        ...(picked.executionHost === LOCAL_EXECUTION_HOST_ID
          ? {}
          : { executionHost: picked.executionHost })
      })
    } catch (error) {
      triggerError()
      const refusal = readAgentSessionErrorRefusal(error)
      Alert.alert(
        t('bots.chatStartFailed', 'Couldn’t start the chat'),
        refusal ? mobileAgentSessionRefusalText(refusal, t) : undefined
      )
    } finally {
      startingRef.current = false
      setStarting(false)
    }
  }, [picked, clientFor, agent, ownAgent, openMobileSession, t])

  return { open, show, hide, bots, picked, pickBot, agent, agents, pickAgent, starting, start }
}

export type NewChatState = ReturnType<typeof useNewChat>
