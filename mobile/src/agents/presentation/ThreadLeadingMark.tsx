import { View } from 'react-native'
import type { AgentWorkingMode } from '../../../../src/shared/agent-status/contracts/agent-status-types'
import type { WorktreeStatus } from '../../../../src/shared/worktree/row-display/worktree-status-rollup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { radii } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import type { AgentDotState } from '../../worktree/agent-lineage/agent-row-display'
import { AGENT_STATE_DOT_SIZE, AgentStateDot } from './AgentStateDot'

type LiveThreadState = 'working' | 'monitoring' | 'blocked' | 'waiting' | 'permission'

/** Moving or asking: the only states a thread's leading slot still draws; the rest read on the right. */
export function isLiveThreadState(
  state: AgentDotState | WorktreeStatus | null | undefined
): state is LiveThreadState {
  return (
    state === 'working' ||
    state === 'monitoring' ||
    state === 'blocked' ||
    state === 'waiting' ||
    state === 'permission'
  )
}

/** A thread's leading slot: its live state while it works or asks, else a green dot while unread,
 *  else empty, so every row's text starts at the same edge. */
export function ThreadLeadingMark({
  state,
  unread,
  workingMode
}: {
  state: AgentDotState | WorktreeStatus | null | undefined
  unread: boolean
  workingMode?: AgentWorkingMode
}) {
  const styles = useThemedStyles(stylesSheet)
  if (isLiveThreadState(state)) {
    return (
      <AgentStateDot
        state={state === 'working' && workingMode === 'monitoring' ? 'monitoring' : state}
      />
    )
  }
  return unread ? <ThreadUnreadDot /> : <View style={styles.slot} />
}

/** The green dot an unread thread leads with; it goes once the thread is read. */
export function ThreadUnreadDot() {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  return (
    <View style={styles.slot} accessible accessibilityLabel={t('agents.list.unread', 'Unread')}>
      <View style={styles.dot} />
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  slot: {
    width: AGENT_STATE_DOT_SIZE,
    height: AGENT_STATE_DOT_SIZE,
    alignItems: 'center',
    justifyContent: 'center'
  },
  dot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.agentDone }
}))
