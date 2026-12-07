import { agentNoUpdateLabel } from '../../../../../src/shared/agent-status/presentation/agent-row-decay-state'
import { MobileForkMarkedName } from '../../../session/fork/MobileForkMarkedName'
import { mobileForkAccessibleName } from '../../../session/fork/mobile-fork-marked-name'
import { memo, type ReactNode } from 'react'
import { isWorkerAgent, listedAgentVerdict } from '../../../agents/agent-list-rows'
import { mobileSessionChatPanelTarget } from '../../../session/mobile-session-item-target'
import { useMobileTranslation } from '../../../i18n/use-mobile-translation'
import { Pressable, Text, View } from 'react-native'
import type { RuntimeWorktreeAgentRow } from '../../../../../src/shared/worktree/catalog/runtime-worktree-contracts'
import { withoutNativeChatVisualDirectiveLines } from '../../../../../src/shared/native-chat/visuals/native-chat-visual-directive'
import { spacing, pressedStyle, type } from '../../../theme/mobile-theme'
import { denseRow } from '../../../theme/mobile-density-scale'
import { themedStyleSheet, useThemedStyles } from '../../../theme/themed-styles'
import {
  agentDisplayForkedLead,
  agentDisplayLabel,
  agentDotState,
  agentRowTimeAt,
  formatTimeAgo
} from '../agent-row-display'
import { ThreadLeadingMark } from '../../../agents/presentation/ThreadLeadingMark'
import { MobileAgentIcon } from '../../../components/icons/MobileAgentIcon'
import type { AgentChildRowModel } from '../../../../../src/shared/agent-status/presentation/agent-child-row-model'
import { mobileAgentChildRowText } from '../mobile-agent-child-row-text'
import {
  chatPaneKey,
  chatPaneKeySessionId
} from '../../../../../src/shared/agent-session/view/chat-pane-address'
import {
  chatConditionWithChildWork,
  classifyAgentDotCondition,
  type ChatChildWork
} from '../../../../../src/shared/fork-bots/chat-condition-status'
import {
  agentListStatusShown,
  listedChildWork,
  mergeChatChildWork
} from '../../../../../src/shared/fork-bots/chat-child-work'
import { MobileChatConditionBadge } from '../../../fork-bots/MobileChatConditionBadge'
import { asChatOptionsTarget, useChatOptionsSheet } from '../../../fork-bots/use-chat-options-sheet'
import type { RpcClient } from '../../../transport/rpc/rpc-client-contract'

export const AGENT_ROW_INDENT_PER_DEPTH = 14

type Props = {
  agent: RuntimeWorktreeAgentRow
  depth: number
  now: number
  // Use workspace’s unvisited signal for agent bold/foreground too, matching desktop.
  unvisited: boolean
  childRow?: AgentChildRowModel
  isReadOnly?: boolean
  /** `botItem` is a one-shot ask for the opened chat (its Get status or Chat options). */
  onPress?: (paneKey: string, botItem?: string) => void
  /** Gets the pressed chat's pane; a subagent's row has none of its own. */
  onLongPress?: (paneKey: string | null) => void
  trailing?: ReactNode
  /** The computer's client, for Finalize Chat on a done chat's long-press when the list has no menu. */
  client?: RpcClient | null
  /** What its nested workers and subagents ask of it. */
  childWork?: ChatChildWork
}

// Match compact desktop DashboardAgentRow: state→identity→message/prompt→age.
function WorktreeAgentRowComponent({
  agent,
  depth,
  now,
  unvisited,
  childRow,
  isReadOnly,
  onPress,
  onLongPress,
  trailing,
  client = null,
  childWork: nestedChildWork = null
}: Props) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  // The desktop's verdict wins, as the Agents list reads it: it counts the chat's workers anywhere.
  const verdict = childRow ? undefined : listedAgentVerdict(agent)
  const childWork = mergeChatChildWork(nestedChildWork, listedChildWork(verdict))
  const dotState = agentListStatusShown(
    childRow?.displayState ?? verdict?.status ?? agentDotState(agent, now),
    childWork
  )
  // Visuals render only in transcript; row keeps surrounding prose and treats visual-only reply as empty.
  const reply = agent.lastAssistantMessage
  const label = agentDisplayLabel(
    reply
      ? { ...agent, lastAssistantMessage: withoutNativeChatVisualDirectiveLines(reply) }
      : agent,
    now,
    t
  )
  const forkedLead = agentDisplayForkedLead(agent, label)
  const childText = childRow ? mobileAgentChildRowText(childRow, now, t) : null
  const timeAt = childRow ? childRow.firstObservedAt : agentRowTimeAt(agent)
  // Like desktop, a silent row reports how long since its last update, not when its turn began.
  const ts =
    childRow && timeAt <= 0
      ? ''
      : !childRow && dotState === 'unverifiable'
        ? agentNoUpdateLabel(agent, now)
        : formatTimeAgo(timeAt, now, t)
  // Its own read state, as the desktop's Agents list holds it; a subagent has none of its own.
  const unread = !childRow && listedAgentVerdict(agent)?.unread === true
  const condition = chatConditionWithChildWork(classifyAgentDotCondition(dotState), childWork)
  // As the desktop's compact row: Finish only for a chat's own pane, once its turn is over.
  const sessionId = childRow ? null : chatPaneKeySessionId(agent.paneKey)
  const canFinish = sessionId !== null && (condition === 'done' || condition === 'resolve')
  // The chat's options are on the long-press only: the list's own row menu offers them, or this sheet does.
  const options = useChatOptionsSheet(asChatOptionsTarget)
  const offerFinalize =
    !onLongPress && sessionId && client && !isReadOnly
      ? () =>
          options.offer({
            title: label,
            chat: {
              client,
              sessionId,
              agent: agent.agentType ?? null,
              working: !canFinish,
              worker: isWorkerAgent(agent),
              ...(onPress
                ? {
                    open: (ask) => onPress(agent.paneKey, mobileSessionChatPanelTarget(ask)),
                    // A switch continues in this workspace; a handoff's toast says where it went.
                    openChat: (next) => {
                      if (next.kind === 'chat') {
                        onPress(chatPaneKey(next.sessionId))
                      }
                    }
                  }
                : {})
            }
          })
      : undefined
  const longPress = onLongPress ? () => onLongPress(childRow ? null : agent.paneKey) : offerFinalize

  const content = (
    <View style={[styles.row, { paddingLeft: depth * AGENT_ROW_INDENT_PER_DEPTH }]}>
      <ThreadLeadingMark state={dotState} unread={unread} />
      {/* Use desktop-style agent identity logo instead of two-letter code. */}
      {!childRow && agent.agentType ? (
        <MobileAgentIcon agentId={agent.agentType} size={13} />
      ) : null}
      <Text
        style={[
          styles.label,
          (unvisited || unread) && styles.labelUnvisited,
          unread && styles.labelUnread
        ]}
        numberOfLines={1}
        accessibilityLabel={
          !childText && forkedLead
            ? `${mobileForkAccessibleName(forkedLead.name, t)}${forkedLead.rest}`
            : undefined
        }
      >
        {childText ? (
          <>
            {childText.lead}
            {childText.trail ? ` · ${childText.trail}` : ''}
          </>
        ) : forkedLead ? (
          <>
            <MobileForkMarkedName name={forkedLead.name} />
            {forkedLead.rest}
          </>
        ) : (
          label
        )}
      </Text>
      {trailing}
      <MobileChatConditionBadge condition={condition} />
      {ts ? <Text style={styles.time}>{ts}</Text> : null}
    </View>
  )
  const row = onPress ? (
    <Pressable
      style={({ pressed }) => pressed && pressedStyle}
      disabled={isReadOnly}
      accessibilityRole="button"
      onPress={(event) => {
        event.stopPropagation()
        onPress(agent.paneKey)
      }}
      onLongPress={longPress}
      // Its own sheet's Finalize Chat, reachable without a long-press.
      accessibilityActions={
        offerFinalize
          ? [{ name: 'longpress', label: t('bots.options.show', 'Options') }]
          : undefined
      }
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'longpress') {
          offerFinalize?.()
        }
      }}
      delayLongPress={400}
    >
      {content}
    </Pressable>
  ) : (
    content
  )
  return (
    <>
      {row}
      {options.sheet}
    </>
  )
}

export const WorktreeAgentRow = memo(WorktreeAgentRowComponent)

const stylesSheet = themedStyleSheet((colors) => ({
  // A thread row as tall as any other list row, so it is as easy to hit.
  row: {
    minHeight: denseRow(44),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm
  },
  label: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary
  },
  labelUnvisited: {
    color: colors.textPrimary
  },
  labelUnread: {
    fontWeight: '600'
  },
  time: {
    ...type.meta,
    color: colors.textMuted
  }
}))
