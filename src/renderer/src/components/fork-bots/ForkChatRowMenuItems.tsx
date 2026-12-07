// A chat row's own actions in its right-click or ⋯ menu, as the chat's model menu and the phone's
// long-press offer them: Get status, Chat options, Switch provider, Handoff. Get status and Chat
// options open the chat and run there; Switch and Handoff open their dialogs over the list.
import React from 'react'
import { Activity, ArrowLeftRight, Forward, SlidersHorizontal } from 'lucide-react'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { ForkChatActionDialogKind } from './ChatSessionActionsMenu'
import { askForkChatOnOpen, type ForkChatOpenAsk } from './fork-chat-open-ask'

// Loaded on pick, so the row menus (a lazy chunk themselves) stay small.
const ForkHandoffBotDialog = lazyWithRetry(
  () =>
    import('./ForkHandoffBotDialog').then((module) => ({ default: module.ForkHandoffBotDialog })),
  { reloadKey: 'fork-handoff-bot-dialog' }
)
const ForkSwitchModelDialog = lazyWithRetry(
  () =>
    import('./ForkSwitchModelDialog').then((module) => ({ default: module.ForkSwitchModelDialog })),
  { reloadKey: 'fork-switch-model-dialog' }
)

export type ForkChatRowDialog = Exclude<ForkChatActionDialogKind, null>

export function ForkChatRowMenuItems({
  kind,
  sessionId,
  worker,
  open,
  onDialog
}: {
  kind: 'dropdown' | 'context'
  sessionId: string
  /** A worker's chat has no composer, so no Get status or options menu to open there. */
  worker: boolean
  /** Opens the chat as a click on the row does. */
  open: () => void
  onDialog: (dialog: ForkChatRowDialog) => void
}): React.JSX.Element {
  const t = useTranslate()
  const Item = kind === 'context' ? ContextMenuItem : DropdownMenuItem
  const inChat = (ask: ForkChatOpenAsk) => () => {
    askForkChatOnOpen(sessionId, ask)
    open()
  }
  return (
    <>
      {worker ? null : (
        <>
          <Item onSelect={inChat('status')}>
            <Activity className="size-3.5" />
            {t('fork.getStatus.menuItem', 'Get status')}
          </Item>
          <Item onSelect={inChat('options')}>
            <SlidersHorizontal className="size-3.5" />
            {t('fork.chatOptions.menuItem', 'Chat options')}
          </Item>
        </>
      )}
      <Item onSelect={() => onDialog('switch')}>
        <ArrowLeftRight className="size-3.5" />
        {t('fork.switchModel.menuItem', 'Switch provider…')}
      </Item>
      <Item onSelect={() => onDialog('handoff')}>
        <Forward className="size-3.5" />
        {t('fork.handoffBot.menuItem', 'Handoff to bot…')}
      </Item>
    </>
  )
}

/** The Switch provider or Handoff dialog a row's menu opened, kept open after the menu closes. */
export function ForkChatRowDialogHost({
  dialog,
  sessionId,
  target,
  agent,
  worktreeId,
  onClose
}: {
  dialog: ForkChatActionDialogKind
  sessionId: string
  target: RuntimeClientTarget
  /** The agent the Switch dialog opens on. */
  agent: string
  /** Where the picker lists models for agents that read them from a workspace. */
  worktreeId?: string
  onClose: () => void
}): React.JSX.Element | null {
  if (!dialog) {
    return null
  }
  const onOpenChange = (open: boolean): void => {
    if (!open) {
      onClose()
    }
  }
  return (
    // React bubbles portal events to the row, whose click and Enter open the chat.
    <span
      className="contents"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onFocus={(event) => event.stopPropagation()}
      onBlur={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <React.Suspense fallback={null}>
        {dialog === 'switch' ? (
          <ForkSwitchModelDialog
            sessionId={sessionId}
            target={target}
            currentAgent={agent}
            worktreeId={worktreeId}
            onOpenChange={onOpenChange}
          />
        ) : (
          <ForkHandoffBotDialog sessionId={sessionId} target={target} onOpenChange={onOpenChange} />
        )}
      </React.Suspense>
    </span>
  )
}
