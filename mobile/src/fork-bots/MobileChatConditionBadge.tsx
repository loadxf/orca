import { Pressable, Text, View } from 'react-native'
import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react-native'
import type { ChatConditionStatus } from '../../../src/shared/fork-bots/chat-condition-status'
import type { Translate } from '../i18n/mobile-i18n'
import { SpinnerFrame } from '../components/feedback/LoadingSpinner'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'

/** The status's word, which a row's spoken label carries in place of the badge's icon. */
export function mobileChatConditionLabel(t: Translate, condition: ChatConditionStatus): string {
  return condition === 'done'
    ? t('fork.chatCondition.done', 'Done')
    : condition === 'resolve'
      ? t('fork.chatCondition.resolve', 'Resolve')
      : condition === 'working'
        ? t('fork.chatCondition.working', 'Working')
        : t('fork.chatCondition.needsYou', 'Needs You')
}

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
  // The icon alone stands for the status; its word is what a screen reader says.
  const iconSize = size === 'sm' ? 16 : 14
  const color =
    condition === 'done'
      ? colors.chatConditionDone
      : condition === 'resolve'
        ? colors.chatConditionResolve
        : condition === 'working'
          ? colors.chatConditionWorking
          : colors.chatConditionNeedsYou

  const label = mobileChatConditionLabel(t, condition)

  const icon =
    condition === 'done' ? (
      <CircleCheck size={iconSize} color={color} />
    ) : condition === 'resolve' ? (
      <CircleAlert size={iconSize} color={color} />
    ) : condition === 'working' ? (
      <SpinnerFrame>
        <CircleDashed size={iconSize} color={color} />
      </SpinnerFrame>
    ) : (
      <TriangleAlert size={iconSize} color={color} />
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
        {icon}
        {/* A button, not a status: its word says what a tap does (sends the chat a fix request). */}
        <Text style={[styles.label, { color }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    )
  }
  return (
    // Not an element of its own (an extra stop in every row): its word joins the row's spoken label.
    <View style={styles.root} testID={`chat-condition-${condition}`} accessibilityLabel={label}>
      {icon}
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
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16
  },
  pressed: {
    opacity: 0.6
  }
}))
