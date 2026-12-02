// Plan 5.6 (A32): one list of what the assistant did without being asked in that moment: what it
// asked and what the owner answered, what it changed under "always allow", what it wrote from an
// outside chat, its routines. Each line says why; a file it changed can be put back.
import { randomUUID } from 'node:crypto'
import { unlink, writeFile } from 'node:fs/promises'
import type { AssistantActivity } from '../../shared/fork-assistant/assistant-asks'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { notifyForkBotsChanged } from '../fork-bots/fork-bots-changed'

const ACTIVITY = 'assistant.activity'
/** The list keeps this many lines; older ones are dropped. */
export const ACTIVITY_KEPT = 200

function activeStore(): ForkStore | null {
  try {
    return getActiveForkStore()
  } catch {
    return null
  }
}

function isActivity(value: unknown): value is AssistantActivity {
  return typeof value === 'object' && value !== null && 'line' in value && 'at' in value
}

export function readActivity(store: ForkStore | null = activeStore()): AssistantActivity[] {
  return (store?.list(ACTIVITY) ?? [])
    .map((record) => record.value)
    .filter(isActivity)
    .sort((a, b) => b.at - a.at)
}

export function recordActivity(
  entry: Omit<AssistantActivity, 'id' | 'at'>,
  store: ForkStore | null = activeStore(),
  now = Date.now()
): void {
  if (!store) {
    return
  }
  const id = `act-${randomUUID().slice(0, 8)}`
  // Strictly after the last line, so two in one millisecond keep their order.
  const at = Math.max(now, (readActivity(store)[0]?.at ?? 0) + 1)
  store.write(ACTIVITY, id, { ...entry, id, at })
  for (const old of readActivity(store).slice(ACTIVITY_KEPT)) {
    store.delete(ACTIVITY, old.id)
  }
  notifyForkBotsChanged()
}

/** Puts a changed file back as it was; the line is kept, marked undone. */
export async function undoActivity(
  id: string,
  store: ForkStore | null = activeStore()
): Promise<{ ok: true } | { ok: false; message: string }> {
  const entry = store?.read(ACTIVITY, id)
  if (!store || !isActivity(entry) || !entry.undo || entry.undone) {
    return { ok: false, message: 'There is nothing to undo for that line.' }
  }
  const { path, previous } = entry.undo
  await (previous === null
    ? unlink(path).catch(() => undefined)
    : writeFile(path, previous, 'utf8'))
  store.write(ACTIVITY, id, { ...entry, undone: true })
  notifyForkBotsChanged()
  return { ok: true }
}
