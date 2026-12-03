// The Join card (plan 5.2): a bot asks to be added to a project so it can file its chat there. Only
// the owner's Approve adds it; Not now tells the bot Dismiss, as every offer card does.
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useCardBot } from '@/lib/bot-catalog'
import { ownBotHost } from '@/lib/bot-hosts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import { toast } from 'sonner'
import { botErrorMessage } from '../bots/bot-presentation'
import { isLocalExecutionHost } from '../../../../shared/execution-host/execution-host'
import type { ForkProjectJoinCard } from '../../../../shared/fork-bots/fork-project-join-card'
import { BotAvatar } from '../bots/BotAvatar'
import { NativeChatCardFrame, NativeChatCardStatus } from '../native-chat/NativeChatCardFrame'
import { NativeChatOfferActions, useNativeChatOffer } from '../native-chat/NativeChatOfferActions'

const APPROVED = 'approved'

/** The host assigns the bot, files the chat and tells the bot. An error the host answered with means
 *  it refused or failed before the bot was told (a retry approves again), so the card is given back. */
async function approveJoin(offerId: string): Promise<boolean> {
  try {
    await callRuntimeRpc(ownBotHost().target, 'bots.fork.approveProjectJoin', { offerId })
    return true
  } catch (error) {
    if (!(error instanceof RuntimeRpcCallError)) {
      throw error
    }
    toast.error(botErrorMessage(error))
    return false
  }
}

export function ForkProjectJoinChatCard({
  card,
  messageId,
  fallback
}: {
  card: ForkProjectJoinCard
  messageId: string
  /** The host's line, for a bot this window doesn't list. */
  fallback: string
}): React.JSX.Element {
  const t = useTranslate()
  const { bot } = useCardBot(card.botId)
  const offer = useNativeChatOffer(card.botId, messageId)
  const [approving, setApproving] = useState(false)
  if (!bot || !isLocalExecutionHost(bot.hostId)) {
    return <p className="text-sm text-chat-foreground-faint">{fallback}</p>
  }
  const names = { bot: bot.name, project: card.projectName }
  const approved = offer.sent?.includes(APPROVED) === true
  const approve = (): void => {
    setApproving(true)
    void offer
      .answer(() => approveJoin(card.offerId), [APPROVED])
      .finally(() => setApproving(false))
  }
  return (
    <NativeChatCardFrame
      avatar={<BotAvatar bot={bot} className="mt-0.5 size-8 rounded-lg" />}
      heading={t('fork.bots.projectJoin.heading', 'Join project')}
      status={
        approved ? (
          <NativeChatCardStatus tone="success">
            {t('fork.bots.projectJoin.approved', 'Joined')}
          </NativeChatCardStatus>
        ) : null
      }
      title={t('fork.bots.projectJoin.title', '{{bot}} asks to join {{project}}', names)}
      footer={
        approved || offer.dismissed ? undefined : (
          <NativeChatOfferActions offer={offer}>
            <Button type="button" size="sm" disabled={approving} onClick={approve}>
              {t('fork.bots.projectJoin.approve', 'Approve')}
            </Button>
          </NativeChatOfferActions>
        )
      }
    >
      <p className="text-xs text-muted-foreground">
        {t(
          'fork.bots.projectJoin.body',
          'Approving adds {{bot}} to {{project}}’s assigned bots and files this conversation there.',
          names
        )}
      </p>
    </NativeChatCardFrame>
  )
}
