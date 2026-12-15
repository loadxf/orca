import type { RefObject } from 'react'
import { WorkerChatNote } from '../../../fork-bots/WorkerChatNote'
import { NativeChatAssistantAsks } from '../../../fork-assistant/AssistantAsksSection'
import { BotServerOutageCard } from '@/components/bots/BotServerOutageCard'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { NativeChatComposer } from '../../composer/NativeChatComposer'
import type { NativeChatComposerHandle } from '../../composer/native-chat-composer-types'
import { NativeChatInstallSlot } from '../../host-access/NativeChatInstallSlot'
import type { NativeChatStructuredViewProps } from '../../native-chat-view-types'
import { NativeChatDockStandaloneJoinedCardSlot } from './native-chat-dock-joined-card'

type ComposerProps = Parameters<typeof NativeChatComposer>[0]

/** Bottom of a structured chat's dock: standalone joined card (when no joinable surface is shown),
 *  bot server outage recovery, agent install slot, and the chat composer. */
export function NativeChatStructuredDockFooter({
  pane,
  paneKey,
  composerRef,
  composerShown,
  workerChat,
  botServerDown,
  hostOutage,
  install,
  agentLabel,
  setupFailedInCard,
  composerStopControls,
  steerHead,
  transport,
  notices,
  messages
}: {
  pane: Omit<NativeChatStructuredViewProps, 'mode'>
  paneKey: string
  composerRef: RefObject<NativeChatComposerHandle | null>
  composerShown: boolean
  workerChat: boolean
  botServerDown: boolean
  hostOutage: Parameters<typeof BotServerOutageCard>[0]['outage'] | null
  install: Parameters<typeof NativeChatInstallSlot>[0]['install'] & {
    unavailableHint?: string
  }
  agentLabel: string
  setupFailedInCard: boolean
  composerStopControls: Partial<ComposerProps>
  steerHead: ComposerProps['steerHead']
  transport: ComposerProps['structuredTransport']
  notices: ComposerProps['notices']
  messages: NonNullable<ComposerProps['recallSource']>['messages']
}): React.JSX.Element {
  return (
    <>
      {pane.isVisible && pane.target.kind === 'local' ? (
        <NativeChatAssistantAsks
          sessionId={pane.sessionId}
          focusAfterAnswer={() => composerRef.current?.focus()}
        />
      ) : null}
      <NativeChatDockStandaloneJoinedCardSlot />
      {workerChat ? (
        <WorkerChatNote
          tabId={pane.tabId}
          target={pane.target}
          sessionId={pane.sessionId}
          paneKey={paneKey}
        />
      ) : null}
      {botServerDown && hostOutage ? (
        <BotServerOutageCard key={hostOutage.environmentId} outage={hostOutage} />
      ) : null}
      {composerShown && (
        <NativeChatInstallSlot
          install={install}
          agentLabel={agentLabel}
          inCard={setupFailedInCard}
        />
      )}
      {composerShown ? (
        <NativeChatComposer
          ref={composerRef}
          terminalTabId={pane.tabId}
          paneKey={paneKey}
          draftScopeKey={structuredAgentSessionDraftScopeKey(pane.sessionId)}
          targetPtyId={null}
          agent={pane.agent}
          {...composerStopControls}
          unavailableHint={install.unavailableHint}
          steerHead={steerHead}
          structuredTransport={transport}
          notices={notices}
          recallSource={{ messages, withoutImageMarkers: true }}
        />
      ) : null}
    </>
  )
}
