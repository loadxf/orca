import { Repeat } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { launchModelLabel } from '@/components/agent/agent-launch-model-label'
import { botAgentLabel } from '@/components/bots/bot-presentation'
import { NativeChatDividerRow } from '@/components/native-chat/NativeChatDividerRow'
import { NativeChatMessageTimestamp } from '@/components/native-chat/messages/rows/NativeChatMessageTimestamp'
import { isBotAgent } from '../../../../shared/bot-types'
import type { ForkModelSwitch } from '../../../../shared/fork-bots/fork-model-switch'

function agentName(agent: string): string {
  return isBotAgent(agent) ? botAgentLabel(agent) : agent
}

/** Where a chat continued on another agent or model (plan 5.7): what follows runs there. */
export function ForkModelSwitchDivider({
  continued,
  timestamp
}: {
  continued: ForkModelSwitch
  timestamp: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const model = launchModelLabel(continued.agent, continued.model)
  const label = t('fork.continueWithModel.divider', 'Continued on {{agent}}, from {{fromAgent}}', {
    agent: [agentName(continued.agent), model].filter(Boolean).join(' · '),
    fromAgent: agentName(continued.fromAgent)
  })
  return (
    <NativeChatDividerRow label={label}>
      <Repeat className="size-3" aria-hidden />
      {label}
      {timestamp !== null ? <span aria-hidden>·</span> : null}
      <NativeChatMessageTimestamp timestamp={timestamp} />
    </NativeChatDividerRow>
  )
}
