import { spacing, type } from '../../theme/mobile-theme'
import { dense } from '../../theme/mobile-density-scale'
import { themedStyleSheet } from '../../theme/themed-styles'

// Only ListGroup imports this, so it rides in ListGroup's page chunk.
export const sectionHeaderStylesSheet = themedStyleSheet((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xsm,
    // LIST_ROW_PADDING: headers line up with the row text.
    paddingHorizontal: spacing.lg,
    paddingTop: dense(spacing.lg),
    paddingBottom: dense(spacing.xsm)
  },
  // A folding header's buttons carry the side padding themselves, so their targets reach both edges.
  toggleRow: {
    alignItems: 'stretch',
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 0,
    gap: 0
  },
  toggleWhole: { paddingHorizontal: spacing.lg },
  toggleStart: { paddingLeft: spacing.lg, paddingRight: spacing.xsm },
  toggleEnd: { paddingLeft: spacing.xsm, paddingRight: spacing.lg },
  actionBand: { zIndex: 1 },
  // With a control after the title, the title keeps its own width and the end action takes the rest.
  // -1, not 0: on web `flex: 0` is a 0% basis, which squeezed the title to nothing.
  hug: { flex: -1 },
  actionFill: { flex: 1, alignItems: 'flex-end' },
  // The label's spacer takes the free width, so centring only moves the chevron and action, vertically.
  toggleBand: {
    minHeight: 44,
    justifyContent: 'center',
    paddingTop: dense(spacing.lg),
    paddingBottom: dense(spacing.xs)
  },
  label: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.xsm },
  first: { paddingTop: spacing.xs },
  pressed: { opacity: 0.6 },
  title: { ...type.sectionHeader, color: colors.textSecondary, flexShrink: 1 },
  count: { ...type.footnote, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  spacer: { flex: 1 }
}))
