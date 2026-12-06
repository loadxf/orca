import { useCallback, useContext, useSyncExternalStore } from 'react'
// The context itself, not useNavigation: a component outside a screen has none and must not throw.
import { NavigationContext } from 'expo-router/build/react-navigation/core/NavigationContext'

/**
 * Whether the screen around the caller is the one on top, read from its navigation as useFocusEffect
 * reads it. Not IsFocusedContext: the page's own stack (a custom Navigator) never provides the
 * focused-route key that context is computed from, so it reads false on every page screen.
 */
export function useScreenFocused(): boolean {
  const navigation = useContext(NavigationContext)
  const subscribe = useCallback(
    (listener: () => void) => {
      if (!navigation) {
        return () => undefined
      }
      const offFocus = navigation.addListener('focus', listener)
      const offBlur = navigation.addListener('blur', listener)
      return () => {
        offFocus()
        offBlur()
      }
    },
    [navigation]
  )
  return useSyncExternalStore(subscribe, () => navigation?.isFocused() ?? false)
}
