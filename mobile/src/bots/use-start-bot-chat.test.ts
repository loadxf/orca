// The owner's taps on bot rows while the hosts answer: the newest tap opens, once.
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, expect, it, vi } from 'vitest'
import { createFakeRpcClient } from '../mobile-web-shell/test-support/bridge-host-test-fakes'
import { useStartBotChat } from './use-start-bot-chat'

vi.mock('expo-router', () => ({ useFocusEffect: () => {} }))
vi.mock('react-native', () => ({
  Alert: { alert: () => {} },
  I18nManager: { isRTL: false },
  NativeModules: {},
  Platform: { OS: 'web', select: (options: { web?: unknown; default?: unknown }) => options.web }
}))

let start: ReturnType<typeof useStartBotChat>
let renderer: ReactTestRenderer | null = null

function Harness() {
  start = useStartBotChat()
  return null
}

afterEach(async () => {
  await act(async () => renderer?.unmount())
  renderer = null
})

it('opens the last tapped bot when an earlier tap on it is still asking its host', async () => {
  await act(async () => {
    renderer = create(createElement(Harness))
  })
  const answers = new Map<string, (chat: string) => void>()
  const asks: string[] = []
  const opened: string[] = []
  const tap = (key: string) =>
    start({
      key,
      botId: key,
      client: createFakeRpcClient(),
      hostLabel: 'Desk',
      ask: () => {
        asks.push(key)
        return new Promise((resolve) => answers.set(key, resolve))
      },
      open: (chat) => opened.push(chat)
    })
  const taps = [tap('a'), tap('b'), tap('a')]
  answers.get('b')?.('b-chat')
  answers.get('a')?.('a-chat')
  await Promise.all(taps)
  expect(opened).toEqual(['a-chat'])
  // The repeated tap waits on the ask already out rather than asking again.
  expect(asks).toEqual(['a', 'b'])
})
