import { radii, spacing, type } from '../../theme/mobile-theme'
import { themedStyleSheet } from '../../theme/themed-styles'

/** The menu's plain lists, as the Claude app draws them: no cards, one text size, marks in one column. */
export const menuListStylesSheet = themedStyleSheet((colors) => ({
  heading: {
    ...type.body,
    color: colors.textMuted,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.xs
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control
  },
  rowPressed: { backgroundColor: colors.translucentFill },
  // The column every row's icon, face or agent mark sits in.
  mark: { width: 22, alignItems: 'center' },
  title: { ...type.field, flex: 1, color: colors.textPrimary },
  aside: { ...type.footnote, color: colors.textMuted, flexShrink: 1, maxWidth: '45%' },
  dot: { width: 8, height: 8, borderRadius: radii.pill }
}))
