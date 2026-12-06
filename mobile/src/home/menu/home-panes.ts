import { useResponsiveLayout } from '../../layout/responsive-layout'
import { useFoldSplit } from '../../layout/use-fold-split'

/** Home as two panes, the menu then the open page: its menu's width, and the gap a fold leaves. */
export type HomePanes = Readonly<{ menuWidth: number; gap: number }>

// The narrowest each pane stays usable at; a fold leaving less on a side lays Home out as one pane.
export const MENU_PANE_MIN_WIDTH = 300
export const PAGE_PANE_MIN_WIDTH = 320
// On a wide screen with no fold (iPad, an open Android foldable), the menu's column as a sidebar.
const MENU_PANE_WIDTH = 360

/**
 * Two panes on an open book-posture foldable (the iPhone Duo open): the menu in the half before the
 * fold, the page in the half after, so nothing runs across the crease; and on any other wide screen.
 * Null on a phone-width screen, where pages slide over the menu.
 */
export function useHomePanes(): HomePanes | null {
  const { isWideLayout } = useResponsiveLayout()
  const fold = useFoldSplit()
  if (
    fold?.axis === 'vertical' &&
    fold.start >= MENU_PANE_MIN_WIDTH &&
    fold.size - fold.end >= PAGE_PANE_MIN_WIDTH
  ) {
    return { menuWidth: fold.start, gap: fold.end - fold.start }
  }
  return isWideLayout ? { menuWidth: MENU_PANE_WIDTH, gap: 0 } : null
}
