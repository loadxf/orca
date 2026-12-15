import { useState } from 'react'
import { Shield } from 'lucide-react-native'
import type { PairedServerAskCard } from '../../../../src/shared/rpc-contract/paired-server-asks-params'
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pairedServerAskSlot } from '../../session/native-chat/input/prompts/MobilePairedServerAsk'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { MobileBotRowAge } from './MobileBotItemRow'
import type { PhoneAsk } from './phone-needs-you-asks'

/** A paired server's agent waiting to message the bot. */
export function MobilePairedApprovalRow({
  ask,
  card,
  botName,
  now,
  disabled,
  onOpen
}: {
  ask: PhoneAsk
  card: PairedServerAskCard
  botName: string
  now: number
  disabled: boolean
  onOpen: (() => void) | null
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const [review, setReview] = useState(false)
  const name = card.botName ?? botName
  const title = t('bots.needs.pairedAsk', '{{from}} wants to message {{name}}', {
    from: ask.title,
    name
  })
  return (
    <>
      <ListRow
        title={title}
        emphasis="content"
        subtitle={[card.serverName, card.subject].filter(Boolean).join(' · ')}
        subtitleLines={1}
        leading={<Shield size={17} strokeWidth={2.1} color={colors.agentQuestion} />}
        accessory={ask.at !== null ? <MobileBotRowAge at={ask.at} now={now} /> : undefined}
        disabled={disabled || (!onOpen && !ask.pairedReview)}
        accessibilityRole="button"
        accessibilityLabel={t('bots.needs.actionFor', '{{action}}: {{title}}', {
          action: ask.pairedReview
            ? t('bots.accessRequest.review', 'Review')
            : t('bots.needs.open', 'Open'),
          title
        })}
        expanded={ask.pairedReview ? review : undefined}
        onPress={
          ask.pairedReview
            ? () => {
                ask.pairedReview?.clearNotice()
                setReview((shown) => !shown)
              }
            : (onOpen ?? undefined)
        }
      />
      {review && !disabled && ask.pairedReview
        ? pairedServerAskSlot(
            ask.pairedReview.asks,
            card,
            null,
            () => setReview(false),
            t,
            ask.pairedReview.notice
          ).card
        : null}
    </>
  )
}
