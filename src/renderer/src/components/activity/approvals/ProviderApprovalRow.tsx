import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { useBotSessionPrompt } from '@/components/bots/use-bot-session-prompt'
import { NativeChatApprovalCard } from '@/components/native-chat/prompts/NativeChatApprovalCard'
import { openOrchestrationDispatch } from '@/lib/agent-session/open/open-agent-message-sender'
import { executionHostIdForStructuredTarget } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import {
  formatOrcaSessionAddress,
  isOrcaSessionId
} from '../../../../../shared/agent-session/identity/orca-session-address'
import { isNewerApprovalSubject } from '../../../../../shared/agent-session/requests/prompts/agent-session-approval-subject'
import { chatApprovalFromJournal } from '../../../../../shared/native-chat/input/native-chat-interactive-prompt'
import { ActivityInboxRow } from '../inbox/ActivityInboxRow'
import type { ProviderApproval } from './provider-approval-observation'

export function ProviderApprovalRow({
  approval
}: {
  approval: ProviderApproval
}): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const permission = t('bots.needs.permission', 'Permission needed')
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ActivityInboxRow
        avatar={<ShieldCheck className="size-4" />}
        title={approval.name || approval.agent}
        line={permission}
        timestamp={approval.at}
        contextIcon={null}
        context={t('bots.accessRequest.review', 'Review')}
        selected={open}
        popupExpanded={open}
        dialogTrigger
        onOpen={() => setOpen(true)}
      />
      {open ? <ProviderApprovalReview approval={approval} /> : null}
    </Dialog>
  )
}

function ProviderApprovalReview({ approval }: { approval: ProviderApproval }): React.JSX.Element {
  const t = useTranslate()
  const { target, itemId, sessionId } = approval
  const { current, prompts, respond, holds } = useBotSessionPrompt(
    { hostId: executionHostIdForStructuredTarget(target) },
    sessionId
  )
  const item = current
    ? prompts.find(
        (prompt) => prompt.body.kind === 'approval' && (itemId === null || prompt.itemId === itemId)
      )
    : undefined
  const address = isOrcaSessionId(sessionId) ? formatOrcaSessionAddress(sessionId) : null
  return (
    <DialogContent surface="security" scrollable>
      <DialogTitle>{t('bots.needs.permission', 'Permission needed')}</DialogTitle>
      <DialogDescription>{approval.name || approval.agent}</DialogDescription>
      {item?.body.kind === 'approval' && !isNewerApprovalSubject(item.body.subject) ? (
        <NativeChatApprovalCard
          approval={chatApprovalFromJournal(item.body)}
          isSubmitting={holds(item)}
          onChoose={(optionId) => void respond(item, { kind: 'option', optionId })}
          placement="stacked"
          wrapOptions
        />
      ) : address ? (
        <Button
          variant="outline"
          onClick={() =>
            void openOrchestrationDispatch(address, approval.name || approval.agent, target)
          }
        >
          {t('bots.needs.open', 'Open')}
        </Button>
      ) : null}
    </DialogContent>
  )
}
