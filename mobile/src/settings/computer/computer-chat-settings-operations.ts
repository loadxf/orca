// Settings › a computer › Chat: the computer's Suggest next message switch and the model it uses.
import * as z from 'zod'
import { bindDeferredRpcOperation, defineRpcOperation } from '../../transport/rpc/rpc-operation'
import type { RpcCompatibleReader } from '../../transport/rpc/rpc-operation-contract'
import { rpcResultVariant } from '../../transport/rpc/rpc-operation-result-reader'
import { settingsMember } from '../mobile-settings-projection'
import { readHostOwnedSetting } from '../../../../src/shared/settings/host-owned-settings'
import type { NativeChatSuggestionModel } from '../../../../src/shared/native-chat/settings/native-chat-suggested-replies'

/** The computer's choice, or null from a computer too old to suggest replies. */
export type ComputerChatSuggestions = {
  enabled: boolean
  model: NativeChatSuggestionModel
  /** The computer's disabled agents, which can't write its suggestions. */
  disabledAgents: readonly string[]
} | null

function disabledAgentsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((agent) => typeof agent === 'string') : []
}

const suggestionsReader: RpcCompatibleReader<
  unknown,
  'chat-suggestions',
  ComputerChatSuggestions
> = (raw) => {
  const member = raw == null ? undefined : settingsMember(raw)
  const settings: Record<string, unknown> =
    member !== null && typeof member === 'object' ? { ...member } : {}
  const enabled = readHostOwnedSetting(settings, 'nativeChatSuggestNextMessage')
  const model = readHostOwnedSetting(settings, 'nativeChatSuggestionModel')
  return {
    compatible: true,
    variant: 'chat-suggestions',
    value:
      enabled === undefined || model === undefined
        ? null
        : { enabled, model, disabledAgents: disabledAgentsOf(settings.disabledTuiAgents) },
    salvage: { droppedPaths: [], droppedCount: 0 }
  }
}

export const computerChatSuggestionsRead = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'settings.chat-suggestions',
    method: 'settings.get',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: suggestionsReader
  })
)

export const computerChatSuggestionsWrite = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'settings.update-chat-suggestions',
    method: 'settings.update',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('chat-suggestions-written', z.unknown())
  })
)
