import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native'
import { ChevronLeft } from 'lucide-react-native'
import { NavBar, NavBarTitleButton } from '../../components/nav-bar/NavBar'
import { NavBarButton } from '../../components/nav-bar/NavBarButton'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { PageTitle, useCollapsingTitle } from '../../components/nav-bar/PageTitle'
import { MobileHomePageComputerLine, type HomePageComputer } from './MobileHomePageComputer'
import { usePublishedHomePageRail } from '../menu/home-page-rail'

export type MobileHomePageTitleState = ReturnType<typeof useMobileHomePageTitle>

// Whether the page title has slid under the bar; only the bar reads it, so a fold never redraws the list.
function createFoldStore() {
  let folded = false
  const listeners = new Set<() => void>()
  return {
    get: () => folded,
    set(next: boolean) {
      if (next !== folded) {
        folded = next
        for (const listener of listeners) {
          listener()
        }
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    }
  }
}

/** A Home page's fold, as a computer's page: its list's title slides under the bar and the bar's title fades in. */
export function useMobileHomePageTitle(options: { refreshable?: boolean } = {}) {
  const scrollRef = useRef<ScrollViewInstance | null>(null)
  const titleHeight = useRef(0)
  const [fold] = useState(createFoldStore)
  const scrollTo = useCallback(
    (offset: number) => scrollRef.current?.scrollTo({ y: offset, animated: true }),
    []
  )
  const onOffset = useCallback(
    (offset: number) => fold.set(titleHeight.current > 0 && offset > titleHeight.current / 2),
    [fold]
  )
  const collapsing = useCollapsingTitle(scrollTo, { onOffset, refreshable: options.refreshable })
  const { reset, onTitleLayout: measureTitle } = collapsing
  const ref = useCallback(
    (node: ScrollViewInstance | null) => {
      scrollRef.current = node
      // An empty state replaced the list, so nothing sits under the bar any more.
      if (!node) {
        reset()
        fold.set(false)
      }
    },
    [fold, reset]
  )
  const onTitleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      measureTitle(event)
      titleHeight.current = event.nativeEvent.layout.height
    },
    [measureTitle]
  )
  return {
    collapsing,
    fold,
    onTitleLayout,
    scrollProps: {
      ref,
      onScroll: collapsing.onScroll,
      scrollEventThrottle: 16,
      ...collapsing.touchHandlers
    }
  }
}

/** A Home page's bar: back when it has one, its buttons trailing, and its title once the page title has scrolled under. */
export function MobileHomePageHeader(props: {
  title: string
  tabTitle: MobileHomePageTitleState
  /** At most two NavBarButtons. */
  trailing?: ReactNode
  computer?: HomePageComputer | null
  onBack?: () => void
  /** A leading button of the page's own, in place of back. */
  leading?: ReactNode
}) {
  const t = useMobileTranslation()
  const { tabTitle, computer } = props
  // Only a folded bar takes touches on its title: unfolded, the page title's own line is the picker.
  const folded = useSyncExternalStore(tabTitle.fold.subscribe, tabTitle.fold.get)
  const leading =
    props.leading ??
    (props.onBack ? (
      <NavBarButton
        icon={ChevronLeft}
        accessibilityLabel={t('common.back', 'Back')}
        onPress={props.onBack}
      />
    ) : undefined)
  // On a closed iPhone Duo they go down the side status column, and the bar keeps the title.
  const inRail = usePublishedHomePageRail(leading, props.trailing)
  return (
    <NavBar
      // Home's pages are grey under white groups, so the bar takes their grey.
      grouped
      leading={inRail ? undefined : leading}
      title={props.title}
      subtitle={computer ? computer.label : undefined}
      center={
        computer?.choose ? (
          <View
            style={styles.centerButton}
            pointerEvents={folded ? 'auto' : 'none'}
            accessibilityElementsHidden={!folded}
            importantForAccessibility={folded ? 'auto' : 'no-hide-descendants'}
          >
            <NavBarTitleButton
              title={props.title}
              subtitle={computer.label}
              onPress={computer.choose}
              accessibilityLabel={computer.accessibilityLabel}
            />
          </View>
        ) : undefined
      }
      trailing={inRail ? undefined : props.trailing}
      titleOpacity={tabTitle.collapsing.barTitleOpacity}
      dividerOpacity={tabTitle.collapsing.barDividerOpacity}
    />
  )
}

/** The page's 24 pt title at the top of its list, or above an empty state; the computer it shows under it. */
export function MobileHomePageTitle(props: {
  title: string
  tabTitle: MobileHomePageTitleState
  computer?: HomePageComputer | null
}) {
  return (
    <PageTitle
      title={props.title}
      subtitle={
        props.computer ? <MobileHomePageComputerLine computer={props.computer} /> : undefined
      }
      onLayout={props.tabTitle.onTitleLayout}
    />
  )
}

const styles = StyleSheet.create({ centerButton: { maxWidth: '100%' } })
