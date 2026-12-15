// Plan 5.6 (A32): one list of what the assistant did without being asked in that moment: what it
// asked and what the owner answered, what it changed under "always allow", what it wrote from an
// outside chat, its routines. Each line says why; a file it changed can be put back.
import { createHash, randomUUID } from 'node:crypto'
import { readFile, unlink, writeFile } from 'node:fs/promises'
import type { AssistantActivity } from '../../shared/fork-assistant/assistant-asks'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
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

/** A file's text, or null only when it does not exist; any other failure is thrown, never read as
 *  "absent", so undo can't delete a file it could not read. */
export async function readFileBefore(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return null
    }
    throw error
  }
}

export const textHash = (text: string): string => createHash('sha256').update(text).digest('hex')

type Undo = NonNullable<AssistantActivity['undo']>

/** What undo writes back, or why it can't: only what the line added comes out, and a file changed
 *  since a whole-file change is left alone. */
export function undoneText(
  undo: Undo,
  current: string | null
): { text: string | null } | { refused: string } {
  if (undo.added !== undefined) {
    const at = current?.lastIndexOf(undo.added) ?? -1
    if (current === null || at === -1) {
      return { refused: 'Those lines are no longer in the file.' }
    }
    const rest = current.slice(0, at) + current.slice(at + undo.added.length)
    return { text: rest === '' && undo.previous === null ? null : rest }
  }
  if (undo.afterHash === undefined || current === null || textHash(current) !== undo.afterHash) {
    return { refused: 'The file changed since; put it back by hand.' }
  }
  return { text: undo.previous }
}

/** Puts back what a line changed; the line is kept, marked undone. */
export async function undoActivity(
  id: string,
  store: ForkStore | null = activeStore()
): Promise<{ ok: true } | { ok: false; message: string }> {
  const entry = store?.read(ACTIVITY, id)
  if (!store || !isActivity(entry) || !entry.undo || entry.undone) {
    return { ok: false, message: 'There is nothing to undo for that line.' }
  }
  const { path } = entry.undo
  if (/(?:^|[\\/])soul\.md$/i.test(path)) {
    return { ok: false, message: 'Review a new SOUL.md proposal to restore an earlier version.' }
  }
  try {
    const result = undoneText(entry.undo, await readFileBefore(path))
    if ('refused' in result) {
      return { ok: false, message: result.refused }
    }
    await (result.text === null ? unlink(path) : writeFile(path, result.text, 'utf8'))
  } catch (error) {
    return { ok: false, message: `Couldn't undo it: ${String(error)}` }
  }
  store.write(ACTIVITY, id, { ...entry, undone: true })
  notifyForkBotsChanged()
  return { ok: true }
}
