import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { observeElementOffset, observeElementRect, type Range } from '@tanstack/react-virtual'
import { useSidebarRowsVirtualizer } from '@/components/sidebar/worktree-list/viewport/use-virtualizer'
import { extractPinnedVirtualRange } from '@/lib/list-interaction/pinned-virtual-range'
import {
  hasLayoutBox,
  measureVirtualRowRetainingHiddenSize
} from '@/lib/list-interaction/virtualized-hidden-row-measurement'
import { botSidebarVirtualScrollers, frozenFirstHeight } from './bot-sidebar-virtual-scroll'

const ESTIMATED_ENTRY_HEIGHT = 48

// Search hides the same list. Keep its last viewport and scroll offset while results are showing.
const observeListRect: typeof observeElementRect = (instance, report) =>
  observeElementRect(instance, (rect) => {
    if (rect.height > 0) {
      report(rect)
    }
  })

const observeListOffset: typeof observeElementOffset = (instance, report) =>
  observeElementOffset(instance, (offset, scrolling) => {
    if (instance.scrollElement && hasLayoutBox(instance.scrollElement)) {
      report(offset, scrolling)
    }
  })

export function BotSidebarVirtualRows<Entry extends { id: string }>({
  entries,
  draggingId,
  revealId,
  stickyFirst = false,
  renderEntry
}: {
  entries: readonly Entry[]
  draggingId: string | null
  revealId: string | undefined
  /** The first entry (the assistant) stays at the top of the list while the rest scroll under it. */
  stickyFirst?: boolean
  renderEntry: (entry: Entry, index: number) => ReactNode
}): React.JSX.Element {
  const [focusedId, setFocusedId] = useState<string | null>(null)
  // Not the list's ref: when the list and rows mount together (sidebar reopen, or the first lazy
  // mount with bots already loaded), it attaches after these layout effects, so nothing is measured.
  const rowsRef = useRef<HTMLDivElement>(null)
  const getList = useCallback(
    () => rowsRef.current?.closest<HTMLDivElement>('[data-bot-sidebar-list]') ?? null,
    []
  )
  const indexById = useMemo(() => new Map(entries.map(({ id }, index) => [id, index])), [entries])
  const rangeExtractor = useCallback(
    (range: Range) =>
      extractPinnedVirtualRange(range, [
        // A frozen first entry stays rendered however far down the list is scrolled.
        stickyFirst ? 0 : undefined,
        ...[draggingId, revealId, focusedId].map((id) => (id ? indexById.get(id) : undefined))
      ]),
    [draggingId, revealId, focusedId, indexById, stickyFirst]
  )
  const getItemKey = useCallback((index: number) => entries[index]!.id, [entries])
  const { virtualizer, totalSize, virtualRows } = useSidebarRowsVirtualizer<Element>({
    count: entries.length,
    getScrollElement: getList,
    getItemKey,
    estimateSize: () => ESTIMATED_ENTRY_HEIGHT,
    initialRect: { width: 0, height: ESTIMATED_ENTRY_HEIGHT },
    overscan: 6,
    rangeExtractor,
    observeElementRect: observeListRect,
    observeElementOffset: observeListOffset,
    measureElement: measureVirtualRowRetainingHiddenSize
  })
  useLayoutEffect(() => {
    const list = getList()
    if (!list) {
      return
    }
    botSidebarVirtualScrollers.set(list, (id) => {
      const index = indexById.get(id)
      if (index === undefined || !hasLayoutBox(list) || list.clientHeight === 0) {
        return false
      }
      // A rendered row that changed while search hid the list keeps its old size until
      // ResizeObserver reports it, but in flow its real height already sets how far the list
      // scrolls: a jump worked out from the old size stops short of the target. Read them first.
      for (const row of virtualizer.elementsCache.values()) {
        if (row.isConnected) {
          virtualizer.resizeItem(
            virtualizer.indexFromElement(row),
            Math.round(row.getBoundingClientRect().height)
          )
        }
      }
      // resizeItem invalidates offsets, but getOffsetForIndex reads the cached values.
      virtualizer.getTotalSize()
      const offset = virtualizer.getOffsetForIndex(index, 'start')?.[0]
      if (offset === undefined) {
        return false
      }
      // The caller reveals the measured row or a nested child after this coarse jump, which stops
      // short of a frozen first entry (the list's scroll padding) so the row isn't under it.
      list.scrollTop = index > 0 ? offset - frozenFirstHeight(list) : offset
      return true
    })
    return () => {
      botSidebarVirtualScrollers.delete(list)
    }
  }, [getList, indexById, virtualizer])

  // Rendered entries sit in normal flow, with spacers standing in for the rows not rendered. A
  // bot's entry grows after its first measure (its chats load, it unfolds); placed at a measured
  // offset, a stale measure drew the next entry over those lines. In flow, the next entry always
  // starts below it, and a stale measure can only misjudge the spacers.
  const { gaps, tail } = flowSpacers(virtualRows, totalSize)
  const frozenFirst = useFrozenFirst()
  const { measureElement } = virtualizer
  const frozenRef = frozenFirst.ref
  const measureFrozen = useCallback(
    (node: HTMLDivElement | null) => {
      measureElement(node)
      frozenRef(node)
    },
    [measureElement, frozenRef]
  )
  // Not while a bot is dragged: its drop slots are measured from the rows' real places.
  const frozen = stickyFirst && frozenFirst.fits && draggingId === null
  return (
    <div ref={rowsRef} className="shrink-0">
      {/* flatMap, not map: nested arrays would key rows by window position and remount them on scroll. */}
      {virtualRows.flatMap(({ key, index }, position) => {
        const entry = entries[index]!
        const gap = gaps[position]!
        return [
          gap > 0 ? <div key={`gap:${key}`} aria-hidden style={{ height: gap }} /> : null,
          <div
            key={key}
            ref={stickyFirst && index === 0 ? measureFrozen : virtualizer.measureElement}
            data-index={index}
            data-bot-sidebar-frozen={frozen && index === 0 ? '' : undefined}
            // In flow with the rows, so it sticks for the whole list; opaque, so rows pass under it.
            className={
              frozen && index === 0 ? 'sticky top-0 z-10 -mx-1 bg-worktree-sidebar px-1' : undefined
            }
            onFocus={(event) => {
              if (event.currentTarget.contains(event.target)) {
                setFocusedId(entry.id)
              }
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                setFocusedId((current) => (current === entry.id ? null : current))
              }
            }}
          >
            {renderEntry(entry, index)}
          </div>
        ]
      })}
      {tail > 0 ? <div aria-hidden style={{ height: tail }} /> : null}
    </div>
  )
}

// The frozen first entry keeps to this share of the list, so the bots under it stay reachable.
const FROZEN_MAX_SHARE = 0.5

/**
 * Whether the first entry fits to stay frozen, and keeps the list's scroll padding as tall as it,
 * so a row focused or revealed lands below it, not under it. A taller entry (an unfolded bot with
 * many chats) scrolls with the rest.
 */
function useFrozenFirst(): { ref: (node: HTMLDivElement | null) => void; fits: boolean } {
  const [fits, setFits] = useState(true)
  const release = useRef<(() => void) | null>(null)
  const ref = useCallback((node: HTMLDivElement | null) => {
    release.current?.()
    release.current = null
    const list = node?.closest<HTMLElement>('[data-bot-sidebar-list]')
    if (!node || !list) {
      return
    }
    const update = (): void => {
      const fit = list.clientHeight > 0 && node.offsetHeight <= list.clientHeight * FROZEN_MAX_SHARE
      setFits(fit)
      list.style.scrollPaddingTop = fit ? `${node.offsetHeight}px` : ''
    }
    const observer = new ResizeObserver(update)
    observer.observe(node)
    observer.observe(list)
    update()
    release.current = () => {
      observer.disconnect()
      list.style.scrollPaddingTop = ''
    }
  }, [])
  useEffect(() => () => release.current?.(), [])
  return { ref, fits }
}

/** Before each rendered row, the height of the rows skipped since the previous one; then the rest. */
export function flowSpacers(
  rows: readonly { start: number; end: number }[],
  totalSize: number
): { gaps: number[]; tail: number } {
  const gaps: number[] = []
  let end = 0
  for (const row of rows) {
    gaps.push(Math.max(0, row.start - end))
    end = row.end
  }
  return { gaps, tail: Math.max(0, totalSize - end) }
}
