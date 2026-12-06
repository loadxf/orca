import { useCallback, useMemo } from 'react'
import {
  isProjectSectionGroupKey,
  PROJECTS_SECTION_GROUP_KEY
} from '../../../../src/shared/sidebar-list/sections/group-keys'
import type { HostScreenController } from '../use-host-screen-controller'
import { sectionFoldKey } from './host-list-fold'

/** The computer page's Collapse all / Expand all over its project groups (not Bots, nor the Projects
 *  header itself); null while searching, while Projects is folded, or with no group to fold. */
export function useHostFoldAll(
  controller: Pick<
    HostScreenController,
    'sectionsResult' | 'collapsedGroups' | 'state' | 'settings'
  >,
  searching: boolean
): { allCollapsed: boolean; onPress: () => void } | null {
  const { collapsedGroups } = controller
  const { rawSections } = controller.sectionsResult
  const { setCollapsedGroups } = controller.settings
  // Grouped by project, a folded parent hides the groups nested in it.
  const projectGrouping = controller.state.view.groupBy === 'repo'
  const keys = useMemo(
    () => [
      ...new Set(
        rawSections
          .filter((section) => section.title && !section.projectsHeader && !section.botPreview)
          .map(sectionFoldKey)
      )
    ],
    [rawSections]
  )
  // A folded project group hides the groups nested in it, so only the listed ones decide the state.
  const allCollapsed = keys.length > 0 && keys.every((key) => collapsedGroups.has(key))
  const onPress = useCallback(() => {
    const listed = new Set(keys)
    setCollapsedGroups((current) =>
      allCollapsed
        ? // Expand all opens the nested groups a folded parent hid as well.
          // Another grouping's Expand all keeps the project folds saved for when it groups by project.
          current.filter(
            (key) => !listed.has(key) && !(projectGrouping && isProjectSectionGroupKey(key))
          )
        : [...current.filter((key) => !listed.has(key)), ...listed]
    )
  }, [keys, allCollapsed, projectGrouping, setCollapsedGroups])
  if (searching || keys.length === 0 || collapsedGroups.has(PROJECTS_SECTION_GROUP_KEY)) {
    return null
  }
  return { allCollapsed, onPress }
}
