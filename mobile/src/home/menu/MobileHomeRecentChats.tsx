import { Pressable, Text, View } from 'react-native'
import type { AgentListRow } from '../../agents/agent-list-rows'
import { MobileAgentListRows, type AgentListRowHandlers } from '../../agents/MobileAgentListRows'
import type { HostProfile } from '../../host-catalog/host-profile'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { homeListStylesSheet } from '../home-list-styles'
import { MobileHomeSectionHeading } from '../MobileHomeSectionHeading'

export const RECENT_CHATS_SHOWN = 10

/** The menu's Recents: the latest chats on every computer, and View all under them. */
export function MobileHomeRecentChats(props: {
  rows: readonly AgentListRow[]
  hosts: readonly HostProfile[]
  now: number
  handlers: AgentListRowHandlers
  onViewAll: () => void
}) {
  const t = useMobileTranslation()
  const list = useThemedStyles(homeListStylesSheet)
  const styles = useThemedStyles(stylesSheet)
  const shown = props.rows.slice(0, RECENT_CHATS_SHOWN)
  return (
    <>
      <MobileHomeSectionHeading title={t('home.menu.recent', 'Recent')} first={false} />
      {shown.length === 0 ? (
        <Text style={styles.empty}>{t('home.menu.noChats', 'No open chats yet.')}</Text>
      ) : (
        <>
          <View style={list.group}>
            <MobileAgentListRows
              rows={shown}
              footer="workspace"
              nameDesktop={props.hosts.length > 1}
              hosts={props.hosts}
              now={props.now}
              handlers={props.handlers}
            />
          </View>
          <Pressable
            accessibilityRole="link"
            onPress={props.onViewAll}
            hitSlop={{ top: 12, bottom: 12 }}
            style={({ pressed }) => [styles.viewAll, pressed && pressedStyle]}
          >
            <Text style={styles.viewAllText}>{t('home.menu.viewAll', 'View all')}</Text>
          </Pressable>
        </>
      )}
    </>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  empty: { ...type.footnote, color: colors.textMuted, paddingHorizontal: spacing.lg },
  viewAll: { alignSelf: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  viewAllText: { ...type.button, color: colors.accentBlue }
}))
