import { memo, type ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { Pin } from 'lucide-react-native'
import { SectionHeader } from '../../components/list/ListGroup'
import { SectionIconButton } from '../../components/list/SectionIconButton'
import { MobileRepoIcon } from '../../components/icons/MobileRepoIcon'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import type { Section } from '../../worktree/workspace-list/workspace-list-types'
import type { RepoLook } from '../catalog/host-repo-looks'
import { HostPendingCreationRow } from './host-pending-creation-row'
import { projectGroupHeaderIndent } from '../../worktree/project-sections/project-group-indent'

// Takes the header's own fields, not the section, so a poll that rebuilds sections skips unchanged headers.
export const HostSectionHeader = memo(function HostSectionHeader(props: {
  title: string
  icon: Section['icon']
  isProjectGroup: boolean | undefined
  projectGroupDepth: number | undefined
  pendingCreations: Section['pendingCreations']
  collapseKey: string
  collapsed: boolean
  count: number
  pending: boolean
  groupByRepo: boolean
  repoLook: RepoLook | null | undefined
  onToggle: (collapseKey: string) => void
}) {
  const colors = useMobileColors()
  const pendingCreations = props.pendingCreations?.map((creation) => (
    <HostPendingCreationRow key={creation.key} creation={creation} />
  ))
  if (!props.title) {
    return pendingCreations ? <>{pendingCreations}</> : null
  }
  // A repo's own icon is the section's only repo colour once its rows hide the repo; a project
  // group (a folder of repos) has none.
  const icon =
    props.icon === 'pin' ? (
      <Pin size={12} color={colors.textMuted} />
    ) : props.groupByRepo && !props.isProjectGroup ? (
      <MobileRepoIcon
        repoIcon={props.repoLook?.icon ?? null}
        size={14}
        color={props.repoLook?.color ?? colors.textSecondary}
      />
    ) : undefined
  const indent = projectGroupHeaderIndent(props.projectGroupDepth)
  return (
    <>
      <SectionHeader
        title={props.title}
        count={props.count}
        accessibilityLabel={`${props.title}, ${props.count}`}
        icon={icon}
        trailing={
          props.pending ? <ActivityIndicator size="small" color={colors.textMuted} /> : undefined
        }
        inset={indent}
        expanded={!props.collapsed}
        onToggle={() => props.onToggle(props.collapseKey)}
      />
      {pendingCreations}
    </>
  )
})

/** Projects under the Bots list: a line across the list sets the two apart, and the header folds
 *  every project at once, as the desktop's does: Collapse all beside its title, "+" at its end. */
export const HostProjectsSectionHeader = memo(function HostProjectsSectionHeader(props: {
  groupByRepo: boolean
  collapsed: boolean
  pending: boolean
  onToggle: () => void
  /** Collapse all / Expand all over its projects, right after the title. */
  foldAll?: ReactNode
  /** New workspace (where a new project is added too); absent while it can't start one. */
  onNew?: () => void
}) {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const title = props.groupByRepo
    ? t('hostScreen.projectsSection.projects', 'Projects')
    : t('hostScreen.projectsSection.workspaces', 'Workspaces')
  return (
    <View style={styles.block}>
      <View style={styles.divider} />
      <SectionHeader
        title={title}
        accessibilityLabel={
          props.collapsed
            ? t('hostScreen.projectsSection.expand', 'Expand {{title}}', { title })
            : t('hostScreen.projectsSection.collapse', 'Collapse {{title}}', { title })
        }
        trailing={
          props.pending ? <ActivityIndicator size="small" color={colors.textMuted} /> : undefined
        }
        titleAccessory={props.foldAll ?? undefined}
        action={
          props.onNew ? (
            <SectionIconButton
              accessibilityLabel={t('hostScreen.hostBottomBar.newWorkspace', 'New workspace')}
              onPress={props.onNew}
            />
          ) : undefined
        }
        expanded={!props.collapsed}
        onToggle={props.onToggle}
      />
    </View>
  )
})

const stylesSheet = themedStyleSheet((colors) => ({
  block: { marginTop: spacing.lg },
  divider: { height: 1, marginHorizontal: spacing.lg, backgroundColor: colors.separator }
}))
