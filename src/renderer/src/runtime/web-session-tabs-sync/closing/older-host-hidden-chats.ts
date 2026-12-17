// A paired host too old to keep a closed chat running would stop its agent on a tab close, so this
// window hides the chat itself and the host still lists it; reopening it from history shows it again.

import type { WebSessionIntentOwner } from '../identity/web-session-intent-owner'
import {
  clearWebSessionCloseIntent,
  makeWebSessionCloseIntentDurable
} from './web-session-close-intent'

const hiddenChats = new Map<string, { owner: WebSessionIntentOwner; hostTabId: string }>()

function hiddenChatKey(environmentId: string, worktreeId: string, sessionId: string): string {
  return JSON.stringify([environmentId, worktreeId, sessionId])
}

/** The close already recorded its intent; a durable one keeps the host's listed tab out of this window. */
export function hideChatOnOlderHost(
  owner: WebSessionIntentOwner,
  worktreeId: string,
  sessionId: string,
  hostTabId: string
): void {
  makeWebSessionCloseIntentDurable(owner, worktreeId, hostTabId)
  hiddenChats.set(hiddenChatKey(owner.environmentId, worktreeId, sessionId), { owner, hostTabId })
}

/** Lets the host's tab show here again; false when this window hid nothing for the chat. */
export function releaseChatHiddenOnOlderHost(
  environmentId: string,
  worktreeId: string,
  sessionId: string
): boolean {
  const key = hiddenChatKey(environmentId, worktreeId, sessionId)
  const hidden = hiddenChats.get(key)
  if (!hidden) {
    return false
  }
  hiddenChats.delete(key)
  clearWebSessionCloseIntent(hidden.owner, worktreeId, hidden.hostTabId)
  return true
}
