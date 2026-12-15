import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { pairedAskSenderName } from '@/components/bots/BotPairedAskNeedRow'
import { PairedServerAskCardView } from '@/components/native-chat/paired-server-asks/NativeChatPairedServerAskStack'
import { usePairedServerAskDecisions } from '@/components/native-chat/paired-server-asks/use-paired-server-ask-decisions'
import type { PairedServerAskCard } from '../../../../../shared/rpc-contract/paired-server-asks-params'
import { ActivityInboxRow } from '../inbox/ActivityInboxRow'

export function PairedApprovalRow({ card }: { card: PairedServerAskCard }): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const { submitting, decide } = usePairedServerAskDecisions()
  const name = pairedAskSenderName(card)
  const title = t('bots.needs.pairedAsk', '{{from}} wants to message {{name}}', {
    from: name,
    name: card.botName ?? card.botId
  })
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ActivityInboxRow
        avatar={<ShieldCheck className="size-4" />}
        title={name}
        line={title}
        timestamp={Date.parse(card.createdAt)}
        contextIcon={null}
        context={t('bots.accessRequest.review', 'Review')}
        selected={open}
        popupExpanded={open}
        dialogTrigger
        onOpen={() => setOpen(true)}
      />
      {open ? (
        <DialogContent surface="security" scrollable>
          <DialogTitle className="sr-only">{title}</DialogTitle>
          <DialogDescription className="break-words">{card.subject}</DialogDescription>
          <PairedServerAskCardView
            card={card}
            submitting={submitting.get(card.messageId)}
            onDecide={(decision) => decide(card, decision)}
          />
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
