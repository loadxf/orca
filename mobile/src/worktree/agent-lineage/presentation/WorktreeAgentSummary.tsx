import { ChevronDown, ChevronRight } from 'lucide-react-native'
import { Pressable, Text, View } from 'react-native'
import type { RuntimeWorktreeAgentRow } from '../../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { radii, spacing } from '../../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../../theme/themed-styles'
import { useMobileColors } from '../../../theme/use-mobile-color-scheme'
import { agentDotState } from '../agent-row-display'
import { AgentStateDot } from '../../../agents/presentation/AgentStateDot'
import { MobileAgentIcon } from '../../../components/icons/MobileAgentIcon'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { MobileUnreadCountBubble } from '../../../fork-bots/MobileUnreadCountBubble'
import { ThreadUnreadDot } from '../../../agents/presentation/ThreadLeadingMark'

const MAX_VISIBLE_AGENTS = 3

type Props = {
  agents: RuntimeWorktreeAgentRow[]
  expanded: boolean
  unread: boolean
  /** How many of its threads the desktop holds unread, for the blue count. */
  unreadCount: number
  now: number
  onToggle: () => void
}

// Grows the 32 pt pill to a 44 pt target without pushing the rows apart.
const SUMMARY_HIT_SLOP = { top: 6, bottom: 6 } as const

export function WorktreeAgentSummary({
  agents,
  expanded,
  unread,
  unreadCount,
  now,
  onToggle
}: Props) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const visibleAgents = agents.slice(0, MAX_VISIBLE_AGENTS)
  const hiddenCount = agents.length - visibleAgents.length
  const subject =
    agents.length === 1
      ? t('components.worktreeAgentSummary.agents_one', '{{count}} agent', { count: agents.length })
      : t('components.worktreeAgentSummary.agents_other', '{{count}} agents', {
          count: agents.length
        })

  return (
    <Pressable
      style={({ pressed }) => [
        styles.summary,
        !expanded && styles.summaryCollapsed,
        pressed && styles.summaryPressed
      ]}
      hitSlop={SUMMARY_HIT_SLOP}
      accessibilityRole="button"
      accessibilityLabel={[
        expanded
          ? t('components.worktreeAgentSummary.collapse', 'Collapse {{subject}}', { subject })
          : t('components.worktreeAgentSummary.expand', 'Expand {{subject}}', { subject }),
        unread ? t('agents.list.unread', 'Unread') : null
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ expanded }}
      onPress={(event) => {
        event.stopPropagation()
        onToggle()
      }}
    >
      {expanded ? (
        <Text style={styles.expandedLabel}>{subject}</Text>
      ) : (
        <View style={styles.agentIcons}>
          {visibleAgents.map((agent) => (
            <View key={agent.paneKey} style={styles.agentStatus}>
              <AgentStateDot state={agentDotState(agent, now)} />
              {agent.agentType ? <MobileAgentIcon agentId={agent.agentType} size={13} /> : null}
            </View>
          ))}
          {hiddenCount > 0 ? <Text style={styles.hiddenCount}>+{hiddenCount}</Text> : null}
        </View>
      )}
      {unreadCount > 0 ? (
        <MobileUnreadCountBubble count={unreadCount} />
      ) : unread ? (
        <ThreadUnreadDot />
      ) : null}
      {expanded ? (
        <ChevronDown size={12} color={colors.textMuted} />
      ) : (
        <ChevronRight size={12} color={colors.textMuted} />
      )}
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  summary: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.control
  },
  summaryCollapsed: {
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgRaised
  },
  summaryPressed: {
    opacity: 0.72
  },
  expandedLabel: {
    flex: 1,
    paddingLeft: spacing.xs,
    fontSize: 12,
    fontWeight: '500',
    color: colors.textMuted
  },
  agentIcons: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs
  },
  agentStatus: {
    height: 19,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.bgPanel
  },
  hiddenCount: {
    fontSize: 10,
    color: colors.textMuted
  }
}))
