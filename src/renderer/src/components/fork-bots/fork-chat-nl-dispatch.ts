import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { readHostBots } from '@/lib/bot-catalog-snapshot'
import { botHostIdOfTarget } from '@/lib/bot-hosts'
import { openBotSession } from '@/components/bots/bot-session-open'
import { botErrorMessage } from '@/components/bots/bot-presentation'
import { parseChatNlCommand } from '../../../../shared/fork-bots/chat-nl-commands'
import type {
  ForkHandoffChatResult,
  ForkSwitchChatModelResult
} from '../../../../shared/fork-bots/fork-chat-actions'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { forkRefusalText } from './use-fork-bots-settings'

const NL_ACTION_TIMEOUT_MS = 120_000

/**
 * Intercepts explicit in-chat natural-language commands ("switch to neon", "handoff to Tom").
 * Returns true if matched and handled; returns false when the message should send normally.
 */
export async function tryHandleForkChatNlCommand({
  text,
  sessionId,
  target
}: {
  text: string
  sessionId: string
  target: RuntimeClientTarget
}): Promise<boolean> {
  const command = parseChatNlCommand(text)
  if (!command) {
    return false
  }
  try {
    if (command.kind === 'switch') {
      const result = await callRuntimeRpc<ForkSwitchChatModelResult>(
        target,
        'bots.fork.switchChatModel',
        { sessionId, query: command.target },
        { timeoutMs: NL_ACTION_TIMEOUT_MS }
      )
      if (result.kind === 'unmatched') {
        return false
      }
      toast.success(
        translate('fork.switchModel.switched', 'Switched to {{label}}', { label: result.label })
      )
      if (result.kind === 'switched') {
        await activateAiVaultStructuredSession(
          { structuredSession: { sessionId: result.sessionId, workspaceId: result.workspaceId } },
          undefined,
          target
        )
      }
      return true
    }

    const result = await callRuntimeRpc<ForkHandoffChatResult>(
      target,
      'bots.fork.handoffChat',
      {
        sessionId,
        targetBotName: command.targetBot,
        ...(command.note ? { note: command.note } : {})
      },
      { timeoutMs: NL_ACTION_TIMEOUT_MS }
    )
    if (result.kind === 'unmatched') {
      return false
    }
    toast.success(
      translate('fork.handoffBot.handedOff', 'Handed off to {{bot}}', { bot: result.botName })
    )
    const bot = readHostBots(botHostIdOfTarget(target)).find((entry) => entry.id === result.botId)
    if (bot) {
      openBotSession(bot, result.sessionId)
    }
    return true
  } catch (error) {
    toast.error(forkRefusalText(error) ?? botErrorMessage(error))
    return true
  }
}
