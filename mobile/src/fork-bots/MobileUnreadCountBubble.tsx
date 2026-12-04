import { Text, View } from 'react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { radii } from '../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'

/** The desktop's blue count of unread chats on a bot or workspace row; nothing at zero. */
export function MobileUnreadCountBubble({ count }: { count: number }): React.JSX.Element | null {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  if (count <= 0) {
    return null
  }
  return (
    <View
      style={styles.bubble}
      accessible
      accessibilityLabel={
        count === 1
          ? t('fork.bots.unreadChats_one', '{{count}} unread chat', { count })
          : t('fork.bots.unreadChats_other', '{{count}} unread chats', { count })
      }
    >
      <Text style={styles.text}>{count > 99 ? '99+' : count}</Text>
    </View>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  bubble: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.accentBlue,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  text: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '600',
    color: colors.onAccent,
    fontVariant: ['tabular-nums']
  }
}))
