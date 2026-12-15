import { useState } from 'react'
import { toast } from 'sonner'
import { ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../../shared/fork-assistant/assistant-asks'
import { ActivityInboxRow } from '../inbox/ActivityInboxRow'
import { AssistantAskRows } from '@/components/fork-assistant/AssistantAsksSection'
import {
  answerAssistantAsk,
  useAssistantAskBusy
} from '@/components/fork-assistant/use-assistant-asks'

export function AssistantApprovalRow({
  ask,
  scope
}: {
  ask: AssistantAsk
  scope: AssistantAskScope
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const busy = useAssistantAskBusy()
  const title = t('fork.assistant.asks.title', 'Waiting for your OK')
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ActivityInboxRow
        avatar={<ShieldCheck className="size-4" />}
        title={title}
        timestamp={ask.createdAt}
        line={ask.summary}
        contextIcon={null}
        context={t('bots.accessRequest.review', 'Review')}
        selected={open}
        popupExpanded={open}
        dialogTrigger
        onOpen={() => setOpen(true)}
      />
      <DialogContent surface="security" scrollable aria-describedby={undefined}>
        <DialogTitle>{title}</DialogTitle>
        <AssistantAskRows
          asks={[ask]}
          busy={busy}
          onAnswer={(request, choice) => {
            void answerAssistantAsk(scope, request, choice).then(
              (result) => {
                if (!result.ok) {
                  toast.error(result.message)
                  return
                }
                setOpen(false)
                toast.success(
                  choice === 'approve'
                    ? t('fork.assistant.asks.approved', 'Approved')
                    : t('fork.assistant.asks.declined', 'Declined')
                )
              },
              () =>
                toast.error(
                  t(
                    'fork.assistant.asks.answerFailed',
                    'Could not confirm the decision. Check the current requests before trying again.'
                  )
                )
            )
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
