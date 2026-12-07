import type { Ref } from 'react'
import { Pressable, type HostInstance } from 'react-native'
import { Plus, type LucideIcon } from 'lucide-react-native'
import { pressedStyle, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

// A real 44 pt box, pulled back so the header line keeps its height.
const ADD_TARGET = 44
const ADD_OVERHANG = -(ADD_TARGET - type.sectionHeader.lineHeight) / 2

/** A section header's icon action: "+" by default (Bots' New bot, Projects' New workspace), or ⋯. */
export function SectionIconButton(props: {
  accessibilityLabel: string
  onPress: () => void
  icon?: LucideIcon
  ref?: Ref<HostInstance>
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const Icon = props.icon ?? Plus
  return (
    <Pressable
      ref={props.ref}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      style={({ pressed }) => [styles.add, pressed && pressedStyle]}
    >
      <Icon size={16} color={colors.textSecondary} />
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  add: {
    width: ADD_TARGET,
    height: ADD_TARGET,
    marginVertical: ADD_OVERHANG,
    marginHorizontal: -spacing.sm,
    alignItems: 'center',
    justifyContent: 'center'
  }
}))
