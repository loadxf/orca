import type { AccessibilityActionEvent } from 'react-native'

/** A row's long press as a named screen-reader action, so its options are reachable without the gesture. */
export function longPressAccessibility(onLongPress: (() => void) | undefined, label: string) {
  return onLongPress
    ? {
        accessibilityActions: [{ name: 'longpress', label }],
        onAccessibilityAction: (event: AccessibilityActionEvent) => {
          if (event.nativeEvent.actionName === 'longpress') {
            onLongPress()
          }
        }
      }
    : {}
}
