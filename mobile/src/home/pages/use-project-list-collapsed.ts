import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AgentListView } from '../../agents/agent-list-model'
import {
  loadProjectListCollapsed,
  projectListGroupKey,
  saveProjectListCollapsed
} from '../../agents/agent-list-preferences'

const NONE: readonly string[] = []

/** The Projects page's folded groups, kept on this phone across visits; a search shows every group. */
export function useProjectListCollapsed(groupBy: AgentListView['groupBy'], searching: boolean) {
  // Null until the stored folds are read: a toggle before then would write over them.
  const [stored, setStored] = useState<readonly string[] | null>(null)
  const writes = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    let live = true
    void loadProjectListCollapsed().then((keys) => {
      if (live) {
        setStored(keys)
      }
    })
    return () => {
      live = false
    }
  }, [])
  const folded = useMemo(() => new Set(stored ?? NONE), [stored])
  const isCollapsed = useCallback(
    (sectionKey: string) => !searching && folded.has(projectListGroupKey(groupBy, sectionKey)),
    [folded, groupBy, searching]
  )
  const toggle = useCallback(
    (sectionKey: string) => {
      if (stored === null) {
        return
      }
      const key = projectListGroupKey(groupBy, sectionKey)
      const next = folded.has(key) ? stored.filter((entry) => entry !== key) : [...stored, key]
      setStored(next)
      // In order, so the last toggle is what stays stored.
      writes.current = writes.current.then(() => saveProjectListCollapsed(next)).catch(() => {})
    },
    [folded, groupBy, stored]
  )
  return { isCollapsed, toggle }
}
