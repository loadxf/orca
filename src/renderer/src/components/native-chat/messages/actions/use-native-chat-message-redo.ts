import {
  createContext,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { forkRefusalText } from '@/components/fork-bots/use-fork-bots-settings'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ForkRewindChatResult } from '../../../../../../shared/fork-bots/fork-chat-earlier'
import {
  chatRowBeforeReply,
  chatRowResendText,
  isPersonsChatRow,
  latestChatReplyId
} from '../../../../../../shared/fork-bots/fork-chat-redo'
import {
  appendToNativeChatComposerDraft,
  readNativeChatComposerDraft
} from '../../drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '../../drafts/native-chat-draft-scope'
import { returnMessageToComposer } from '../../session/structured/delivery/structured-agent-session-message-hand-back'
import { nativeChatRewindReasonCopy } from './native-chat-rewind-copy'
import { nativeChatEditConfirmation } from './use-native-chat-rewind'
import type { NativeChatRewindSurface } from './use-native-chat-rewind-host'

/** A reply's Retry, offered while the chat is idle and only where a message of the person's comes
 *  before the reply; absent in a chat that has neither. */
export type NativeChatMessageRedo = {
  busy: boolean
  /** The newest reply follows a message of the person's, so it has one to send again. */
  retryable: boolean
  retry: (replyId: string) => void
}

export const NativeChatMessageRedoContext = createContext<NativeChatMessageRedo | undefined>(
  undefined
)

const REWIND_IN_NEW_RECORD_TIMEOUT_MS = 120_000

/** The new chat's composer takes what the old one held, then the message (unless it was sent
 *  again), in the order an in-place Edit leaves them. */
function carryComposer(from: string, result: ForkRewindChatResult): void {
  const scope = structuredAgentSessionDraftScopeKey(result.sessionId)
  const { text, document, pastedTextFiles, images } = readNativeChatComposerDraft(
    structuredAgentSessionDraftScopeKey(from)
  )
  if (text || images.length > 0) {
    appendToNativeChatComposerDraft(scope, {
      text,
      images,
      ...(document ? { document } : {}),
      ...(pastedTextFiles ? { pastedTextFiles } : {})
    })
  }
  if (!result.resent) {
    returnMessageToComposer(scope, `rewound-${result.sessionId}`, result.blocks)
  }
}

/** Goes on in a new record from the person's message, opening it; a failure shows as a toast and
 *  never throws, so the caller's busy state always clears. */
async function rewindInNewRecord(
  target: RuntimeClientTarget,
  sessionId: string,
  itemId: string,
  again: boolean
): Promise<void> {
  try {
    const result = await callRuntimeRpc<ForkRewindChatResult>(
      target,
      'bots.fork.rewindChat',
      { sessionId, itemId, ...(again ? { resend: true } : {}) },
      { timeoutMs: REWIND_IN_NEW_RECORD_TIMEOUT_MS }
    )
    carryComposer(sessionId, result)
    if (again && !result.resent) {
      toast.message(
        translate(
          'fork.messageActions.notResent',
          'Your message wasn’t sent again. It’s in the message box of the new chat.'
        )
      )
    }
    await activateAiVaultStructuredSession(
      { structuredSession: { sessionId: result.sessionId, workspaceId: result.workspaceId } },
      undefined,
      target
    )
  } catch (error) {
    toast.error(
      forkRefusalText(error) ??
        translate('fork.messageActions.failed', 'Couldn’t go back to that message.')
    )
  }
}

/** Edit and Retry. Where the agent goes back in place (Claude, Codex) Retry rewinds to the person's
 *  message and sends it again; elsewhere both go on in a new record of the same agent, which the
 *  host seeds with the chat up to that message, and Edit's message waits in its composer. */
export function useNativeChatMessageRedo(args: {
  sessionId: string
  target: RuntimeClientTarget
  messages: readonly NativeChatMessage[]
  busy: boolean
  rewind: {
    /** Whether the host has said if this chat's agent goes back in place. */
    known: boolean
    surface: NativeChatRewindSurface | undefined
    requestResend: (itemId: string, onDone: () => void) => Promise<void>
  }
  send: (text: string) => unknown
}): { redo: NativeChatMessageRedo; editSurface: NativeChatRewindSurface | undefined } {
  const { sessionId, target, messages, send } = args
  // One going back at a time: Edit and Retry wait while one is on its way to the host.
  const [moving, setMoving] = useState(false)
  const busy = args.busy || moving
  const latest = useRef({ ...args, busy })
  useLayoutEffect(() => {
    latest.current = { ...args, busy }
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
    } else if (!busy && !messages.some((m) => m.id === resend.itemId)) {
      spent.current = resend
      send(resend.text)
    }
  }, [busy, messages, resend, send, sessionId])

  const inNewRecord = useCallback(
    async (itemId: string, again: boolean) => {
      if (latest.current.busy) {
        return
      }
      setMoving(true)
      latest.current = { ...latest.current, busy: true }
      await rewindInNewRecord(target, sessionId, itemId, again)
      setMoving(false)
    },
    [sessionId, target]
  )

  // Read from this render's rows, so a chat that finishes loading draws Retry.
  const replyId = latestChatReplyId(messages)
  const retryable = replyId !== null && chatRowBeforeReply(messages, replyId) !== null
  const retry = useCallback(
    (replyId: string) => {
      const current = latest.current
      const person =
        current.busy || !current.rewind.known ? null : chatRowBeforeReply(current.messages, replyId)
      if (!person) {
        return
      }
      const text = chatRowResendText(person)
      if (text && current.rewind.surface?.eligibleItemIds?.has(person.id)) {
        void current.rewind.requestResend(person.id, () =>
          setResend({ sessionId: current.sessionId, itemId: person.id, text })
        )
        return
      }
      void inNewRecord(replyId, true)
    },
    [inNewRecord]
  )
  // Until the host says whether the agent goes back in place, Retry waits rather than guess.
  const redo = useMemo(
    () => ({ busy: busy || !args.rewind.known, retryable, retry }),
    [busy, args.rewind.known, retryable, retry]
  )

  // Edit where the agent cannot go back in place: drawn on the rows as the in-place Edit is, and
  // asked the same question. Keyed by the person's rows, so a streaming reply redraws no row.
  const offersInPlace = !args.rewind.known || args.rewind.surface !== undefined
  const personIds = offersInPlace
    ? '[]'
    : JSON.stringify(messages.filter(isPersonsChatRow).map((row) => row.id))
  const editSurface = useMemo<NativeChatRewindSurface | undefined>(() => {
    if (offersInPlace) {
      return undefined
    }
    const ids: unknown = JSON.parse(personIds)
    return {
      disabledReason: busy ? nativeChatRewindReasonCopy('busy') : null,
      eligibleItemIds: new Set(Array.isArray(ids) ? ids.map(String) : []),
      request: async (itemId, confirm) => {
        if (!latest.current.busy && (await confirm(nativeChatEditConfirmation()))) {
          await inNewRecord(itemId, false)
        }
      }
    }
  }, [busy, inNewRecord, personIds, offersInPlace])
  return { redo, editSurface }
}
