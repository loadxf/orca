import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatWorkerApprovalStack } from '@/components/native-chat/worker-approvals/NativeChatWorkerApprovals'
import { ActivityInboxRow } from '../inbox/ActivityInboxRow'
import type { ActivityWorkerApproval } from './activity-worker-approvals'

export function WorkerApprovalRow({ target, entry }: ActivityWorkerApproval): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ActivityInboxRow
        avatar={<ShieldCheck className="size-4" />}
        title={entry.worker.label}
        line={entry.approval.summary.title}
        timestamp={Date.parse(entry.askedAt ?? entry.at)}
        contextIcon={null}
        context={t('bots.accessRequest.review', 'Review')}
        selected={open}
        popupExpanded={open}
        dialogTrigger
        onOpen={() => setOpen(true)}
      />
      {open ? (
        <DialogContent surface="security" scrollable>
          <DialogTitle>{t('bots.needs.permission', 'Permission needed')}</DialogTitle>
          <DialogDescription>{entry.worker.label}</DialogDescription>
          <NativeChatWorkerApprovalStack target={target} approvals={[entry]} />
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
