import { useRef, useState, type RefObject } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type {
  AssistantAsk,
  AssistantAskScope
} from '../../../../../shared/fork-assistant/assistant-asks'
import { ActivityInboxRow } from '../inbox/ActivityInboxRow'
import { AssistantAskReview } from '@/components/fork-assistant/AssistantAsksSection'
import {
  assistantAskTitle,
  submitAssistantAsk
} from '@/components/fork-assistant/assistant-ask-copy'

export function AssistantApprovalRow({
  ask,
  scope,
  focusFallback
}: {
  ask: AssistantAsk
  scope: AssistantAskScope
  focusFallback: RefObject<HTMLElement | null>
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const row = useRef<HTMLLIElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const title = assistantAskTitle(ask)
  const warning = ask.decisionUnavailable ?? ask.approvalUnavailable
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ActivityInboxRow
        ref={row}
        avatar={<ShieldCheck className="size-4" />}
        title={title}
        timestamp={ask.createdAt}
        line={warning ?? ask.draftReview?.destination ?? ask.summary}
        wrapLine={Boolean(warning)}
        contextIcon={null}
        context={t('bots.accessRequest.review', 'Review')}
        selected={open}
        popupExpanded={open}
        dialogTrigger
        buttonClassName="focus-visible:ring-inset focus-visible:ring-foreground"
        onOpen={() => setOpen(true)}
      />
      <DialogContent
        surface="security-opaque"
        density="compact"
        scrollable
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          heading.current?.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={(event) => {
          if (!row.current?.isConnected && focusFallback.current) {
            event.preventDefault()
            focusFallback.current.focus({ preventScroll: true })
          }
        }}
      >
        <DialogHeader>
          <div className="mx-6 sm:ml-0">
            <DialogTitle ref={heading} tabIndex={-1}>
              {title}
            </DialogTitle>
          </div>
        </DialogHeader>
        <AssistantAskReview
          ask={ask}
          onAnswer={(choice) => {
            setOpen(false)
            void submitAssistantAsk(scope, ask, choice)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
