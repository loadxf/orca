import { Pressable, Text, View } from 'react-native'
import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react-native'
import type { ChatConditionStatus } from '../../../src/shared/fork-bots/chat-condition-status'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'

export function MobileChatConditionBadge({
  condition,
  size = 'xs',
  onPress
}: {
  condition: ChatConditionStatus | null | undefined
  size?: 'xs' | 'sm'
  /** Makes the badge a button, e.g. Resolve asking the chat to fix itself. */
  onPress?: () => void
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  if (!condition) {
    return null
  }
  const iconSize = size === 'sm' ? 13 : 11
  const color =
    condition === 'done'
      ? colors.chatConditionDone
      : condition === 'resolve'
        ? colors.chatConditionResolve
        : condition === 'working'
          ? colors.chatConditionWorking
          : colors.chatConditionNeedsYou

  const label =
    condition === 'done'
      ? t('fork.chatCondition.done', 'Done')
      : condition === 'resolve'
        ? t('fork.chatCondition.resolve', 'Resolve')
        : condition === 'working'
          ? t('fork.chatCondition.working', 'Working')
          : t('fork.chatCondition.needsYou', 'Needs You')

  const icon =
    condition === 'done' ? (
      <CircleCheck size={iconSize} color={color} />
    ) : condition === 'resolve' ? (
      <CircleAlert size={iconSize} color={color} />
    ) : condition === 'working' ? (
      <CircleDashed size={iconSize} color={color} />
    ) : (
      <TriangleAlert size={iconSize} color={color} />
    )

  const content = (
    <>
      {icon}
      <Text style={[styles.label, size === 'sm' && styles.labelSm, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </>
  )
  if (onPress) {
    return (
      <Pressable
        style={({ pressed }) => [styles.root, pressed && styles.pressed]}
        onPress={onPress}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t(
          'fork.chatCondition.resolveAction',
          'Resolve: ask the chat to fix it'
        )}
        testID={`chat-condition-${condition}`}
      >
        {content}
      </Pressable>
    )
  }
  return (
    <View style={styles.root} testID={`chat-condition-${condition}`}>
      {content}
    </View>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14
  },
  labelSm: {
    fontSize: 12,
    lineHeight: 16
  },
  pressed: {
    opacity: 0.6
  }
}))
