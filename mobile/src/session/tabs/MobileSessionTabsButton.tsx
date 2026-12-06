import { createContext, useContext } from 'react'
import { Text, View } from 'react-native'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { MobileSessionTabSummary } from './mobile-session-tab-rows'
import { sessionTabCount, sessionTabCountLabel } from '../session-tab-count'

/** The count TabCountGlyph draws. */
export const TabCountContext = createContext(0)

// NavBarButton draws an icon; this one is the tab count in a box, in the colour the button gives it.
export function TabCountGlyph({ color }: { color?: string }) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const count = useContext(TabCountContext)
  const resolvedColor = color ?? colors.textPrimary
  return (
    <View style={[styles.box, { borderColor: resolvedColor }]}>
      <Text style={[styles.count, { color: resolvedColor }]}>{count > 99 ? '99+' : count}</Text>
    </View>
  )
}

/** The boxed tab count that opens the sidebar, with how many other tabs need you on its corner. */
export function MobileSessionTabsButton({
  tabs,
  activeTabId,
  alsoNeedYou,
  active,
  onPress
}: {
  tabs: readonly MobileSessionTabSummary[]
  activeTabId: string | null
  /** Others in the sidebar that need you, e.g. a bot's items. */
  alsoNeedYou: number
  /** The docked sidebar is showing. */
  active: boolean
  onPress: () => void
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  const { count, needYou } = sessionTabCount(tabs, activeTabId, alsoNeedYou)
  return (
    <TabCountContext.Provider value={count}>
      <NavBarButton
        icon={TabCountGlyph}
        active={active}
        accessibilityLabel={sessionTabCountLabel(t, count, needYou)}
        badge={{ count: needYou, color: colors.agentQuestion }}
        onPress={onPress}
      />
    </TabCountContext.Provider>
  )
}

// The strip's count cell, kept: a 19 pt box with a 1.8 pt line.
const stylesSheet = themedStyleSheet(() => ({
  box: {
    minWidth: 19,
    height: 19,
    paddingHorizontal: 3,
    borderRadius: 6,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center'
  },
  count: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }
}))
