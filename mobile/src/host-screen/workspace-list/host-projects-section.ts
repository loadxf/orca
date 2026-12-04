import { PROJECTS_SECTION_GROUP_KEY } from '../../../../src/shared/sidebar-list/sections/group-keys'
import type { Section } from '../../worktree/workspace-list/workspace-list-types'

const PROJECTS_HEADER: Section = {
  key: PROJECTS_SECTION_GROUP_KEY,
  title: '',
  projectsHeader: true,
  data: []
}

/** As the desktop: under Bots, Projects is one section with its own header that folds every project
 *  at once; a search always shows them. */
export function withProjectsSection(
  projectSections: readonly Section[],
  collapsedGroups: ReadonlySet<string>,
  search: string
): Section[] {
  if (projectSections.length === 0) {
    return []
  }
  const folded = collapsedGroups.has(PROJECTS_SECTION_GROUP_KEY) && !search.trim()
  return [PROJECTS_HEADER, ...(folded ? [] : projectSections)]
}
