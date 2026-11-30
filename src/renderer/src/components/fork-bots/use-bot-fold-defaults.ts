import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store'

// Bots this window has already folded once, so a bot the owner unfolds stays unfolded.
const SEEN_KEY = 'orca-fork:bots-folded-once'

function readSeen(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]')
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [])
  } catch {
    // Unreadable or blocked storage: every bot counts as unseen and folds once this session.
    return new Set()
  }
}

function markSeen(entryKey: string): void {
  const seen = readSeen()
  seen.add(entryKey)
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]))
  } catch {
    // slop-ok: blocked storage only means the bot folds once more next launch.
  }
}

/**
 * Bots list folded: each bot is added once to the sidebar's one fold set (existing bots on first
 * sight, new ones when they appear), and the bot you open unfolds.
 */
export function useBotFoldDefaults(entryKey: string, groupKey: string, isActive: boolean): void {
  useEffect(() => {
    if (readSeen().has(entryKey)) {
      return
    }
    markSeen(entryKey)
    const state = useAppStore.getState()
    if (!isActive && !state.collapsedGroups.has(groupKey)) {
      state.toggleCollapsedGroup(groupKey)
    }
    // The seen mark makes this run once per bot, whatever changes later.
  }, [entryKey, groupKey, isActive])
  const wasActive = useRef(isActive)
  useEffect(() => {
    const opened = isActive && !wasActive.current
    wasActive.current = isActive
    const state = useAppStore.getState()
    if (opened && state.collapsedGroups.has(groupKey)) {
      state.toggleCollapsedGroup(groupKey)
    }
  }, [isActive, groupKey])
}
