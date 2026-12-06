import type { ReservedRect } from '../../modules/orca-reserved-regions/src'
import { spacing } from '../theme/mobile-theme'

const STRIP_CORNER_CLEARANCE = 20
// A bar sharing the strip sits this far below the screen's top edge, clear of its curve, where a thumb reaches it.
const STRIP_TOP_CLEARANCE = spacing.lg

/** Where a header sharing the top strip keeps clear of: its sides, and the screen's top edge. */
export type TopChromeSpace = { left: number; right: number; top: number; minHeight: number }

/** A header can share a top strip only when the system reports its full edge obstruction. */
export function topChromeSpace(
  frame: ReservedRect | null,
  topInset: number,
  occlusions: readonly ReservedRect[]
): TopChromeSpace | null {
  if (!frame || topInset <= 0 || frame.width <= 0) {
    return null
  }
  const end = frame.x + frame.width
  const obstacles = occlusions.filter(
    (rect) =>
      rect.width > 0 &&
      rect.height > 0 &&
      rect.x < end &&
      rect.x + rect.width > frame.x &&
      rect.y < frame.y + topInset &&
      rect.y + rect.height > frame.y
  )
  if (
    !obstacles.some(
      (rect) =>
        rect.y <= frame.y + 1 &&
        rect.y + rect.height >= frame.y + topInset - 1 &&
        (rect.x <= frame.x + 1 || rect.x + rect.width >= end - 1)
    )
  ) {
    return null
  }
  const spans = obstacles
    .map((rect) => ({
      start: Math.max(frame.x, rect.x),
      end: Math.min(end, rect.x + rect.width)
    }))
    .sort((a, b) => a.start - b.start)
  let cursor = frame.x
  let best = { start: frame.x, end: frame.x }
  for (const span of [...spans, { start: end, end }]) {
    if (span.start - cursor > best.end - best.start) {
      best = { start: cursor, end: span.start }
    }
    cursor = Math.max(cursor, span.end)
  }
  // Keep a usable tab strip; a camera island or full-width status bar cannot donate a header row.
  if (best.end - best.start < 240) {
    return null
  }
  // In the status-bar strip the display's rounded corner cuts deepest, so a side the gap reaches keeps
  // the clearance the system's own status items keep there.
  const left = best.start - frame.x
  const right = end - best.end
  return {
    left: left === 0 ? STRIP_CORNER_CLEARANCE : left,
    right: right === 0 ? STRIP_CORNER_CLEARANCE : right,
    top: STRIP_TOP_CLEARANCE,
    // The clearance is the bar's top padding, which a minimum height includes.
    minHeight: topInset + STRIP_TOP_CLEARANCE
  }
}

/**
 * The same for a header spanning only part of `area`, as a sidebar's or a drawer's does: it shares
 * the strip when the area's whole top strip can be shared, clear of what obstructs its own span.
 * The area is the one screens lay out in, so a side status column beside it never counts.
 */
export function topChromeSpaceAcross(
  frame: ReservedRect | null,
  area: { x: number; width: number },
  topInset: number,
  occlusions: readonly ReservedRect[]
): TopChromeSpace | null {
  if (!frame) {
    return null
  }
  // A column beside the area can measure a fraction of a point into it; only a real overlap counts.
  const inArea = occlusions.filter(
    (rect) => Math.min(rect.x + rect.width, area.x + area.width) - Math.max(rect.x, area.x) > 1
  )
  const whole = topChromeSpace({ ...frame, x: area.x, width: area.width }, topInset, inArea)
  if (!whole) {
    return null
  }
  return {
    left: Math.max(0, area.x + whole.left - frame.x),
    right: Math.max(0, frame.x + frame.width - (area.x + area.width - whole.right)),
    top: whole.top,
    minHeight: whole.minHeight
  }
}
