import type { ChatChildWork } from '../../../../../shared/fork-bots/chat-condition-status'
import { isRunningActivityState } from '../events/activity-event-state'
import { panesWithRunningChildAgents } from '../threads/activity-thread-child-agent'
import type { AgentPaneThread } from '../threads/activity-thread-types'

// A child agent waiting on the user; its parent says so beside its own status, never in place of it.
const isAskingActivityState = (state: AgentPaneThread['currentAgentState']): boolean =>
  state === 'waiting' || state === 'blocked'

function toggle(set: Set<string>, paneKey: string, on: boolean): boolean {
  if (on === set.has(paneKey)) {
    return false
  }
  if (on) {
    set.add(paneKey)
  } else {
    set.delete(paneKey)
  }
  return true
}

/** Adds to `moved` every pane in exactly one of the two sets. */
function markMoved(previous: ReadonlySet<string>, next: ReadonlySet<string>, moved: Set<string>) {
  for (const paneKey of next) {
    if (!previous.has(paneKey)) {
      moved.add(paneKey)
    }
  }
  for (const paneKey of previous) {
    if (!next.has(paneKey)) {
      moved.add(paneKey)
    }
  }
}

/** Panes with a child agent still running (busy) or waiting on the user (asking), kept current
 *  from the panes a collect marks: only a running change or a lineage move re-derives them. */
export function createAgentListBusyParents() {
  const runningPanes = new Set<string>()
  const askingPanes = new Set<string>()
  let busy = new Set<string>()
  let asking = new Set<string>()
  return {
    /** Re-derives the parents; returns, and marks in `dirty`, every pane whose child work moved,
     *  which its own verdict may not show (a failed parent stays failed when its worker ends). */
    refresh(
      thread: (paneKey: string) => AgentPaneThread | undefined,
      parentByChild: ReadonlyMap<string, string>,
      dirty: Set<string>,
      lineageChanged: boolean
    ): ReadonlySet<string> {
      let changed = false
      for (const paneKey of dirty) {
        const state = thread(paneKey)?.currentAgentState ?? null
        changed = toggle(askingPanes, paneKey, isAskingActivityState(state)) || changed
        changed = toggle(runningPanes, paneKey, isRunningActivityState(state)) || changed
      }
      const moved = new Set<string>()
      if (!changed && !lineageChanged) {
        return moved
      }
      const nextAsking = panesWithRunningChildAgents(askingPanes, parentByChild)
      markMoved(asking, nextAsking, moved)
      asking = nextAsking
      const nextBusy = panesWithRunningChildAgents(runningPanes, parentByChild)
      markMoved(busy, nextBusy, moved)
      busy = nextBusy
      for (const paneKey of moved) {
        dirty.add(paneKey)
      }
      return moved
    },
    isBusy: (paneKey: string): boolean => busy.has(paneKey),
    isAsking: (paneKey: string): boolean => asking.has(paneKey),
    /** What the pane's child agents ask of it, as of the last refresh. */
    childWork: (paneKey: string): ChatChildWork =>
      asking.has(paneKey) ? 'needs-you' : busy.has(paneKey) ? 'working' : null
  }
}
