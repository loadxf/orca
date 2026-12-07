import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import type { NativeChatMessage } from '../../../../../../src/shared/native-chat/native-chat-types'
import type { AgentJournalMessageItem } from '../../../../../../src/shared/agent-session/journal/agent-session-journal-types'
import type { AgentSessionRewindSurface } from '../../../../../../src/shared/agent-session/lifecycle/rewind/agent-session-rewind-request'
import { readForkChatEarlier } from '../../../../../../src/shared/fork-bots/fork-chat-earlier'
import {
  chatAgentGoesBackInPlace,
  chatRowBeforeReply,
  chatRowResendText,
  isPersonsChatRow,
  latestChatReplyId
} from '../../../../../../src/shared/fork-bots/fork-chat-redo'
import { appendReturnedDraftText } from '../../../../../../src/shared/native-chat/input/drafts/returned-draft-text'
import type { MobileForkChatContextValue } from '../../../../fork-bots/mobile-fork-chat-context'
import { sendMobileRpc } from '../../../../fork-bots/mobile-fork-chat-actions'
import type { RpcClient } from '../../../../transport/rpc/rpc-client-contract'
import { translate } from '../../../../i18n/mobile-i18n'
import { useMobileTranslation } from '../../../../i18n/use-mobile-translation'
import { returnMobileNativeChatMessageToComposer } from '../../composer/delivery/mobile-native-chat-message-hand-back'
import {
  readMobileNativeChatDraftText,
  setMobileNativeChatDraftText
} from '../../composer/drafts/mobile-native-chat-draft-store'
import {
  readMobileNativeChatDraftInputs,
  updateMobileNativeChatDraftInputs
} from '../../composer/drafts/mobile-native-chat-draft-inputs'

/** Retry on the chat's newest reply, while the chat is idle and a message of the person's comes
 *  before it. */
export type MobileNativeChatRedo = {
  busy: boolean
  latestReplyId: string | null
  retry: (replyId: string) => void
}

export const MobileNativeChatRedoContext = createContext<MobileNativeChatRedo | null>(null)

type Blocks = AgentJournalMessageItem['blocks']
type Moved = { blocks: Blocks | null; text: string; images: ReturnType<typeof readImages> }

const NONE: NativeChatMessage[] = []
const earlierReads = new Map<string, Promise<NativeChatMessage[]>>()
/** What waits for a new record's composer: the message (unless sent again) and the old draft. */
const moved = new Map<string, Moved>()
const readImages = (key: string) => readMobileNativeChatDraftInputs(key).images

/** Puts what an Edit or Retry carried into the new chat's composer, once its draft is open. */
export function placeMobileChatMove(sessionId: string | null, draftKey: string): void {
  const move = sessionId ? moved.get(sessionId) : undefined
  if (!sessionId || !move) {
    return
  }
  moved.delete(sessionId)
  // The old draft first, then the message, as an in-place Edit leaves them; the message's image
  // markers count past the images already there.
  if (move.text) {
    setMobileNativeChatDraftText(draftKey, (draft) => appendReturnedDraftText(draft, move.text))
  }
  if (move.images.length > 0) {
    updateMobileNativeChatDraftInputs(draftKey, (held) => ({
      ...held,
      images: [...held.images, ...move.images]
    }))
  }
  if (move.blocks) {
    returnMobileNativeChatMessageToComposer(draftKey, `rewound-${sessionId}`, move.blocks)
  }
}

const TIMEOUT_MS = 120_000
const request = (client: RpcClient, method: string, params: unknown) =>
  sendMobileRpc(client, method, params, TIMEOUT_MS)

function readEarlier(client: RpcClient, sessionId: string): Promise<NativeChatMessage[]> {
  let read = earlierReads.get(sessionId)
  if (!read) {
    read = request(client, 'bots.fork.readChatEarlier', { sessionId })
      .then(readForkChatEarlier)
      .catch(() => {
        earlierReads.delete(sessionId)
        return NONE
      })
    earlierReads.set(sessionId, read)
  }
  return read
}

/** A chat that went on from earlier records shows their rows first, and its rows' Edit and Retry:
 *  in place where the agent goes back (Claude, Codex), else in a new record of the same agent. */
export function useMobileNativeChatChain(args: {
  chat: MobileForkChatContextValue | null
  agent: string | null
  draftKey: string | null
  messages: NativeChatMessage[]
  startLoaded: boolean
  busy: boolean
  rewind: AgentSessionRewindSurface | undefined
  send: (text: string) => Promise<boolean>
}) {
  const { chat, rewind, send } = args
  const client = chat?.client ?? null
  const sessionId = chat?.sessionId ?? null
  const [earlier, setEarlier] = useState({ sessionId, rows: NONE })
  useEffect(() => {
    let live = true
    if (client && sessionId) {
      void readEarlier(client, sessionId).then((rows) => live && setEarlier({ sessionId, rows }))
    }
    return () => {
      live = false
    }
  }, [client, sessionId])
  const rows = earlier.sessionId === sessionId && args.startLoaded ? earlier.rows : NONE
  const messages = useMemo(
    () => (rows.length > 0 ? [...rows, ...args.messages] : args.messages),
    [rows, args.messages]
  )
  // One going back at a time, and none while the chat works or an in-place rewind settles.
  const [moving, setMoving] = useState(false)
  const busy = args.busy || moving || (rewind?.disabledReason ?? null) !== null
  const latest = useRef({ ...args, busy, messages })
  useLayoutEffect(() => {
    latest.current = { ...args, busy, messages }
  })
  // Held in state, so a rewind whose reset lands before its reply still sends, once, in its chat.
  const [resend, setResend] = useState<{ sessionId: string; itemId: string; text: string } | null>(
    null
  )
  // Each one is spent once: sent, or dropped when the chat changes first.
  const spent = useRef<typeof resend>(null)
  useEffect(() => {
    if (!resend || spent.current === resend) {
      return
    }
    if (resend.sessionId !== sessionId) {
      spent.current = resend
    } else if (!busy && !messages.some((row) => row.id === resend.itemId)) {
      spent.current = resend
      void send(resend.text)
    }
  }, [busy, messages, resend, send, sessionId])

  const inNewRecord = useCallback(async (itemId: string, again: boolean) => {
    const { chat: current, draftKey, busy: held } = latest.current
    if (held || !current?.client || !current.sessionId) {
      return
    }
    setMoving(true)
    latest.current = { ...latest.current, busy: true }
    try {
      const result = await request(current.client, 'bots.fork.rewindChat', {
        sessionId: current.sessionId,
        itemId,
        ...(again ? { resend: true } : {})
      })
      const next = typeof result === 'object' && result !== null ? result : {}
      if (!('sessionId' in next) || typeof next.sessionId !== 'string') {
        return
      }
      const resent = 'resent' in next && next.resent === true
      if (again && !resent) {
        current.showToast?.(
          translate(
            'fork.messageActions.notResent',
            'Your message wasn’t sent again. It’s in the message box of the new chat.'
          )
        )
      }
      moved.set(next.sessionId, {
        blocks: resent ? null : messageBlocks('blocks' in next ? next.blocks : null),
        text: draftKey ? readMobileNativeChatDraftText(draftKey) : '',
        images: draftKey ? readImages(draftKey) : []
      })
      current.openChat?.({ kind: 'chat', sessionId: next.sessionId })
    } catch (error) {
      current.showToast?.(
        error instanceof Error && error.message
          ? error.message.replace(/^[a-z_]+: /, '')
          : translate('fork.messageActions.failed', 'Couldn’t go back to that message.')
      )
    } finally {
      setMoving(false)
    }
  }, [])

  const retry = useCallback(
    (replyId: string) => {
      const current = latest.current
      const person = current.busy ? null : chatRowBeforeReply(current.messages, replyId)
      const text = person ? chatRowResendText(person) : null
      const inPlace = current.rewind
      if (person && text && inPlace?.eligibleItemIds.has(person.id)) {
        const at = current.chat?.sessionId ?? ''
        void inPlace.request(person.id, () => Promise.resolve(true), {
          keepMessage: true,
          onDone: () => setResend({ sessionId: at, itemId: person.id, text })
        })
      } else if (person && (inPlace || !chatAgentGoesBackInPlace(current.agent))) {
        void inNewRecord(replyId, true)
      }
    },
    [inNewRecord]
  )
  // Claude and Codex retry only in place: none until (or unless) the chat can go back.
  const replyId = latestChatReplyId(messages)
  const latestReplyId =
    replyId &&
    chatRowBeforeReply(messages, replyId) &&
    (rewind || !chatAgentGoesBackInPlace(args.agent))
      ? replyId
      : null
  const redo = useMemo(
    () => (client ? { busy, latestReplyId, retry } : null),
    [busy, client, latestReplyId, retry]
  )

  // Edit where the agent never goes back in place: the rows draw it, and ask, as the in-place one.
  const t = useMobileTranslation()
  const fallback = !rewind && client !== null && !chatAgentGoesBackInPlace(args.agent)
  const personIds = fallback
    ? JSON.stringify(args.messages.filter(isPersonsChatRow).map((row) => row.id))
    : '[]'
  const editSurface = useMemo<AgentSessionRewindSurface | undefined>(() => {
    const ids: unknown = JSON.parse(personIds)
    return fallback
      ? {
          disabledReason: busy ? t('chat.rewind.busy', 'Available when chat is idle') : null,
          eligibleItemIds: new Set(Array.isArray(ids) ? ids.map(String) : []),
          request: async (itemId, confirm) => {
            if (await confirm()) {
              await inNewRecord(itemId, false)
            }
          }
        }
      : rewind
  }, [busy, fallback, inNewRecord, personIds, rewind, t])
  return { messages, rewind: editSurface, redo }
}

/** The host's message as blocks the composer takes back: its words and its images. */
function messageBlocks(value: unknown): Blocks {
  return (Array.isArray(value) ? value : []).flatMap((block: unknown): Blocks => {
    if (typeof block !== 'object' || block === null || !('type' in block)) {
      return []
    }
    if (block.type === 'text' && 'text' in block && typeof block.text === 'string') {
      return [{ type: 'text', text: block.text }]
    }
    return block.type === 'image-ref' && 'path' in block && typeof block.path === 'string'
      ? [{ type: 'image-ref', path: block.path }]
      : []
  })
}
