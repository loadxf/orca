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
import {
  NativeChatOfferActions,
  OFFER_REFUSAL_SHOWN,
  useNativeChatOffer
} from '../native-chat/NativeChatOfferActions'
import { forkRefusalText } from './use-fork-bots-settings'

const APPROVED = 'approved'
// The host's code for a request that expired or was already used.
const OFFER_GONE = 'project_join_offer_gone:'

/** The host assigns the bot, files the chat and tells the bot. An error the host answered with means
 *  it refused or failed before the bot was told, so the card is given back with the host's reason;
 *  a request no longer open is not offered again. */
async function approveJoin(
  offerId: string,
  gone: () => void
): Promise<true | typeof OFFER_REFUSAL_SHOWN> {
  try {
    await callRuntimeRpc(ownBotHost().target, 'bots.fork.approveProjectJoin', { offerId })
    return true
  } catch (error) {
    if (!(error instanceof RuntimeRpcCallError)) {
      throw error
    }
    toast.error(forkRefusalText(error) ?? botErrorMessage(error))
    if (error.message.startsWith(OFFER_GONE)) {
      gone()
    }
    return OFFER_REFUSAL_SHOWN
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
  const [gone, setGone] = useState(false)
  if (!bot || !isLocalExecutionHost(bot.hostId)) {
    return <p className="text-sm text-chat-foreground-faint">{fallback}</p>
  }
  const names = { bot: bot.name, project: card.projectName }
  const approved = offer.sent?.includes(APPROVED) === true
  const approve = (): void => {
    setApproving(true)
    void offer
      .answer(() => approveJoin(card.offerId, () => setGone(true)), [APPROVED])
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
        ) : gone ? (
          <NativeChatCardStatus tone="muted">
            {t('fork.bots.projectJoin.gone', 'No longer open')}
          </NativeChatCardStatus>
        ) : null
      }
      title={t('fork.bots.projectJoin.title', '{{bot}} asks to join {{project}}', names)}
      footer={
        approved || gone || offer.dismissed ? undefined : (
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
