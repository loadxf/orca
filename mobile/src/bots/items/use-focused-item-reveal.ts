import { useCallback, useEffect, useRef } from 'react'
import type { HostInstance, ScrollViewInstance } from 'react-native'
import { spacing } from '../../theme/mobile-theme'
import type { BotPanelOpen } from '../MobileBotPanel'

/** The open being followed, its card once drawn, and whether the owner has taken over the list. */
type Follow = { open: BotPanelOpen; card: HostInstance | null; stopped: boolean }

/**
 * Brings a Needs me item's card into view in the Items list and keeps it there while the cards and
 * asks above it load and grow, since a first scroll lands short while they are still blank. It stops
 * once the owner touches or drags the list, and a later open follows its own card or none.
 */
export function useFocusedItemReveal(open: BotPanelOpen | null) {
  const scrollRef = useRef<ScrollViewInstance>(null)
  const contentRef = useRef<HostInstance>(null)
  const follow = useRef<Follow | null>(null)
  const frame = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (frame.current !== null) {
        cancelAnimationFrame(frame.current)
      }
    },
    []
  )
  const align = useCallback(() => {
    if (frame.current !== null) {
      return
    }
    // A frame later, so the rows above it have their heights.
    frame.current = requestAnimationFrame(() => {
      frame.current = null
      const current = follow.current
      const content = contentRef.current
      if (current?.card && !current.stopped && content) {
        current.card.measureLayout(content, (_x, y) =>
          scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.lg), animated: false })
        )
      }
    })
  }, [])
  /** The focused card's ref: null once it is gone, so nothing aligns to a card no longer drawn. */
  const reveal = useCallback(
    (card: HostInstance | null) => {
      if (!open) {
        return
      }
      if (follow.current?.open !== open) {
        follow.current = { open, card: null, stopped: false }
      }
      follow.current.card = card
      if (card && !follow.current.stopped) {
        align()
      }
    },
    [open, align]
  )
  const following = (): boolean =>
    follow.current?.open === open && follow.current.card !== null && !follow.current.stopped
  // Taking over before the card draws counts too: it then stays where the owner put the list.
  const stop = (): void => {
    if (!open) {
      return
    }
    if (follow.current?.open === open) {
      follow.current.stopped = true
    } else {
      follow.current = { open, card: null, stopped: true }
    }
  }
  return {
    scrollRef,
    contentRef,
    reveal,
    scrollProps: {
      onContentSizeChange: () => {
        if (following()) {
          align()
        }
      },
      onScrollBeginDrag: stop,
      onTouchStart: stop,
      onPointerDown: stop
    }
  }
}
