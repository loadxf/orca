import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  AGENT_LIST_GROUP_BY_CHOICES,
  DEFAULT_AGENT_LIST_VIEW,
  type AgentListView
} from './agent-list-model'

/** Home's Projects page: every chat under the project it runs in, until the owner groups it another way. */
export const DEFAULT_PROJECT_LIST_VIEW: AgentListView = {
  ...DEFAULT_AGENT_LIST_VIEW,
  groupBy: 'project'
}

// Its own key: the Agents tab's saved grouping was a status list, not this page's.
const PROJECT_LIST_VIEW_KEY = 'orca:projectListView'

export async function loadProjectListView(): Promise<AgentListView> {
  try {
    const raw = await AsyncStorage.getItem(PROJECT_LIST_VIEW_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_PROJECT_LIST_VIEW
    }
    const groupBy = 'groupBy' in parsed ? parsed.groupBy : undefined
    const showWorkers = 'showWorkers' in parsed ? parsed.showWorkers : undefined
    const unreadOnly = 'unreadOnly' in parsed ? parsed.unreadOnly : undefined
    return {
      groupBy:
        AGENT_LIST_GROUP_BY_CHOICES.find((choice) => choice === groupBy) ??
        DEFAULT_PROJECT_LIST_VIEW.groupBy,
      showWorkers:
        typeof showWorkers === 'boolean' ? showWorkers : DEFAULT_PROJECT_LIST_VIEW.showWorkers,
      unreadOnly:
        typeof unreadOnly === 'boolean' ? unreadOnly : DEFAULT_PROJECT_LIST_VIEW.unreadOnly
    }
  } catch {
    return DEFAULT_PROJECT_LIST_VIEW
  }
}

export async function saveProjectListView(view: AgentListView): Promise<void> {
  await AsyncStorage.setItem(PROJECT_LIST_VIEW_KEY, JSON.stringify(view))
}

// The Projects page's folded groups, by `projectListGroupKey`; this phone's own, like its grouping.
const PROJECT_LIST_COLLAPSED_KEY = 'orca:projectListCollapsed'
// Groups that went away leave their keys; the newest folds are the ones worth keeping.
const MAX_COLLAPSED_GROUPS = 200

/** A group's fold key: the grouping it was folded under, so a project and a status can't share one. */
export function projectListGroupKey(groupBy: AgentListView['groupBy'], sectionKey: string): string {
  return `${groupBy}:${sectionKey}`
}

export async function loadProjectListCollapsed(): Promise<readonly string[]> {
  try {
    const raw = await AsyncStorage.getItem(PROJECT_LIST_COLLAPSED_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    return Array.isArray(parsed)
      ? parsed.filter((key): key is string => typeof key === 'string')
      : []
  } catch {
    return []
  }
}

export async function saveProjectListCollapsed(keys: readonly string[]): Promise<void> {
  await AsyncStorage.setItem(
    PROJECT_LIST_COLLAPSED_KEY,
    JSON.stringify(keys.slice(-MAX_COLLAPSED_GROUPS))
  )
}
