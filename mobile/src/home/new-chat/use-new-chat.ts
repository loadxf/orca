import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isBotAgent, type BotAgent } from '../../../../src/shared/bot-types'
import { readBotAgentChoices } from '../../bots/new-bot-host-reads'
import { botPlaceClient } from '../../bots/use-open-bot-home'
import { useStartHomeBotChat, type StartableBot } from '../bots/use-start-home-bot-chat'
import type { MobileHomeData } from '../use-mobile-home-data'

export type NewChatBot = StartableBot

/** The menu's New chat: which bot and agent, the assistant and its own agent picked each time it opens. */
export function useNewChat(data: MobileHomeData) {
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
  const startBotChat = useStartHomeBotChat(data)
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
    startingRef.current = true
    setStarting(true)
    try {
      await startBotChat(picked, {
        // Its own agent is the host's default for the bot, even one this build can't name.
        agent: agent !== ownAgent ? agent : undefined,
        onStarted: () => setOpen(false)
      })
    } finally {
      startingRef.current = false
      setStarting(false)
    }
  }, [picked, startBotChat, agent, ownAgent])

  return { open, show, hide, bots, picked, pickBot, agent, agents, pickAgent, starting, start }
}

export type NewChatState = ReturnType<typeof useNewChat>
