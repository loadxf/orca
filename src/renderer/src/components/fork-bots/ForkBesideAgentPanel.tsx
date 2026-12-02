// An agent's own chat, live, in a panel beside its bot's chat (plan 11, decision 2): the same chat view
// its workspace tab shows, so the owner reads it and types to it without leaving the bot's chat.
import { ArrowUpRight, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import NativeChatView from '@/components/native-chat/NativeChatView'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import { NativeChatPaneLifetime } from '@/components/native-chat/pane/ownership/native-chat-pane-lifetime'
import { NativeChatHostOutageOwner } from '@/components/native-chat/host-access/native-chat-host-outage-owner'
import { NativeChatComposerEditorOwner } from '@/components/native-chat/composer/editor/native-chat-composer-editor-owner'
import { closeBesideChat, type BesideAgentChat } from './fork-beside-chat-store'

function HeaderButton({
  label,
  onClick,
  children
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-xs" aria-label={label} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function ForkBesideAgentPanel({
  entry,
  isVisible
}: {
  entry: BesideAgentChat
  isVisible: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const { openInWorkspace } = entry
  return (
    <aside
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col border-l border-border bg-background"
      aria-label={t('fork.bots.beside.panelLabel', '{{name}}, beside this chat', {
        name: entry.title
      })}
      data-fork-beside-agent={entry.sessionId}
    >
      <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border pr-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">
          {entry.title}
        </span>
        {openInWorkspace ? (
          <HeaderButton
            label={t('fork.bots.beside.openInWorkspace', 'Open in its workspace')}
            onClick={openInWorkspace}
          >
            <ArrowUpRight />
          </HeaderButton>
        ) : null}
        <HeaderButton
          label={t('fork.bots.beside.close', 'Close')}
          onClick={() => closeBesideChat(entry)}
        >
          <X />
        </HeaderButton>
      </div>
      <div className="relative flex min-h-0 flex-1">
        {/* Not the bot chat's tab: this view keeps no per-tab memory of its own. */}
        <NativeChatViewTabContext value={null}>
          <NativeChatPaneLifetime isVisible={isVisible}>
            <NativeChatHostOutageOwner target={entry.target}>
              <NativeChatComposerEditorOwner>
                <NativeChatView
                  mode="structured"
                  tabId={entry.tabId ?? `fork-beside:${entry.sessionId}`}
                  sessionId={entry.sessionId}
                  agent={entry.agent}
                  target={entry.target}
                  isVisible={isVisible}
                  isFocusedGroup={false}
                />
              </NativeChatComposerEditorOwner>
            </NativeChatHostOutageOwner>
          </NativeChatPaneLifetime>
        </NativeChatViewTabContext>
      </div>
    </aside>
  )
}
