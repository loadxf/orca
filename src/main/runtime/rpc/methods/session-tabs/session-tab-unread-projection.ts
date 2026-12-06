import type {
  AgentListPublication,
  AgentListVerdict
} from '../../../../../shared/agent-status/presentation/agent-list-status'
import type { RuntimeMobileSessionTabsResult } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { sessionTabPaneKey } from '../../../../../shared/remote-runtime/session-graph/session-tab-pane-key'

type Verdicts = Readonly<Record<string, AgentListVerdict>> | undefined

type ListedVerdict = Extract<AgentListVerdict, { listed: true }>

function listedVerdict(
  verdicts: Verdicts,
  tab: RuntimeMobileSessionTabsResult['tabs'][number]
): ListedVerdict | null {
  const paneKey = verdicts && sessionTabPaneKey(tab)
  const verdict = paneKey ? verdicts[paneKey] : undefined
  return verdict?.listed === true ? verdict : null
}

// The list's working counts the agent's workers anywhere, which the tab's own status cannot see.
const listedWorking = (verdict: ListedVerdict): boolean =>
  verdict.status === 'working' || verdict.status === 'monitoring'

const marked = (verdict: ListedVerdict | null): verdict is ListedVerdict =>
  verdict !== null && (verdict.unread || listedWorking(verdict) || verdict.childNeedsYou === true)

function projectSessionTabUnread(
  snapshot: RuntimeMobileSessionTabsResult,
  verdicts: Verdicts
): RuntimeMobileSessionTabsResult {
  if (!verdicts || !snapshot.tabs.some((tab) => marked(listedVerdict(verdicts, tab)))) {
    return snapshot
  }
  return {
    ...snapshot,
    tabs: snapshot.tabs.map((tab) => {
      const verdict = listedVerdict(verdicts, tab)
      if (!marked(verdict)) {
        return tab
      }
      return {
        ...tab,
        ...(verdict.unread
          ? { unread: true as const, ...(verdict.sortAt > 0 ? { unreadAt: verdict.sortAt } : {}) }
          : {}),
        ...(listedWorking(verdict) ? { listedWorking: true as const } : {}),
        ...(verdict.childNeedsYou ? { childNeedsYou: true as const } : {})
      }
    })
  }
}

/** Phones mark each tab whose agent the desktop Agents list holds unread or working; with no
 *  window's verdicts, none. */
export function projectSessionTabUnreadForClient(
  runtime: { readAgentListPublication?: () => AgentListPublication | null },
  snapshot: RuntimeMobileSessionTabsResult,
  clientKind: 'mobile' | 'runtime' | undefined
): RuntimeMobileSessionTabsResult {
  return clientKind === 'mobile'
    ? projectSessionTabUnread(snapshot, runtime.readAgentListPublication?.()?.verdicts)
    : snapshot
}

/** The tabs a phone's frame marks unread or working, read straight from the verdicts so an unchanged set costs no projection. */
export function sessionTabUnreadMarks(
  runtime: { readAgentListPublication?: () => AgentListPublication | null },
  snapshot: RuntimeMobileSessionTabsResult,
  clientKind: 'mobile' | 'runtime' | undefined
): string {
  const verdicts =
    clientKind === 'mobile' ? runtime.readAgentListPublication?.()?.verdicts : undefined
  if (!verdicts) {
    return ''
  }
  const marks: string[] = []
  for (const tab of snapshot.tabs) {
    const verdict = listedVerdict(verdicts, tab)
    if (marked(verdict)) {
      marks.push(
        `${tab.id}:${verdict.unread ? verdict.sortAt : ''}:${listedWorking(verdict) ? 'w' : ''}:${verdict.childNeedsYou ? 'n' : ''}`
      )
    }
  }
  return marks.join('\n')
}

const paneKeysBySnapshot = new WeakMap<RuntimeMobileSessionTabsResult, ReadonlySet<string>>()

/** Whether a frame shows any of these panes; verdict changes elsewhere cannot move its marks. */
export function sessionTabsShowAnyPane(
  snapshot: RuntimeMobileSessionTabsResult,
  paneKeys: ReadonlySet<string>
): boolean {
  let shown = paneKeysBySnapshot.get(snapshot)
  if (!shown) {
    shown = new Set(snapshot.tabs.flatMap((tab) => sessionTabPaneKey(tab) ?? []))
    paneKeysBySnapshot.set(snapshot, shown)
  }
  for (const paneKey of paneKeys) {
    if (shown.has(paneKey)) {
      return true
    }
  }
  return false
}
