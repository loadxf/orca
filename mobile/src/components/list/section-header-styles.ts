import { spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

// Only ListGroup imports this, so it rides in ListGroup's page chunk.
export const sectionHeaderStylesSheet = themedStyleSheet((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xsm,
    // LIST_ROW_PADDING: headers line up with the row text.
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xsm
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
  // The label's spacer takes the free width, so centring only moves the chevron and action, vertically.
  toggleBand: {
    minHeight: 44,
    justifyContent: 'center',
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs
  },
  label: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.xsm },
  first: { paddingTop: spacing.xs },
  pressed: { opacity: 0.6 },
  title: { ...type.sectionHeader, color: colors.textSecondary, flexShrink: 1 },
  count: { ...type.footnote, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  spacer: { flex: 1 }
}))
