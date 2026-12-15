import { useState } from 'react'
import { toast } from 'sonner'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type { AssistantAsk } from '../../../../../shared/fork-assistant/assistant-asks'
import { ActivityInboxRow } from '../inbox/ActivityInboxRow'
import { answerAssistantApproval } from './assistant-approval-observation'

export function AssistantApprovalRow({ ask }: { ask: AssistantAsk }): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const title = t('fork.assistant.asks.title', 'Waiting for your OK')
  const decide = (approve: boolean): void => {
    setBusy(true)
    setError(null)
    void answerAssistantApproval(ask, approve)
      .catch((failure) => {
        const message = failure instanceof Error ? failure.message : String(failure)
        setError(message)
        toast.error(message)
      })
      .finally(() => setBusy(false))
  }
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
        onOpen={() => {
          setError(null)
        }}
      />
      <DialogContent surface="security" scrollable>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="break-words">{ask.summary}</DialogDescription>
        <pre className="max-h-60 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-md bg-muted p-3 font-mono text-xs scrollbar-sleek">
          {`${ask.method}\n${JSON.stringify(ask.params, null, 2)}`}
        </pre>
        {error ? (
          <p role="alert" className="break-words text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => decide(false)}>
            {t('fork.assistant.asks.decline', 'Decline')}
          </Button>
          <Button disabled={busy} onClick={() => decide(true)}>
            {t('fork.assistant.asks.approve', 'Approve')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
