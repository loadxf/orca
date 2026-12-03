// Plan 9.3 (A51): which of its own skills the assistant uses, and a curator for the rest. A use is a
// tool call that names the skill: Claude's Skill tool, or a read of its SKILL.md on other providers.
// A skill unused for 60 days is moved to skills/.archive, never deleted.
import { mkdir, readdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { getActiveForkStore, type ForkStore } from '../fork-store/fork-store'
import { recordActivity } from './assistant-activity'

const USE = 'assistant.skillUse'
export const UNUSED_DAYS = 60
const DAY = 24 * 60 * 60 * 1000

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined
}

/** The skills a turn's tool calls used, by name. */
export function skillsUsed(items: readonly AgentJournalRenderItem[]): string[] {
  const used = new Set<string>()
  for (const item of items) {
    const body = item.body
    if (body.kind !== 'tool-call') {
      continue
    }
    const input = field(body, 'input')
    const named = field(input, 'skill') ?? field(input, 'name')
    if (body.name === 'Skill' && typeof named === 'string') {
      used.add(named.split(':').pop() ?? named)
      continue
    }
    // Any folder name, as written: `Morning_Brief` is a skill too.
    for (const match of JSON.stringify(input ?? '').matchAll(
      /skills[\\/]+([^\\/"]+)[\\/]+SKILL\.md/gi
    )) {
      used.add(match[1]!)
    }
  }
  return [...used]
}

export function countSkillUse(
  names: readonly string[],
  store: ForkStore = getActiveForkStore(),
  now = Date.now()
): void {
  // Kept by lowercased name: the Skill tool and a path may spell one skill differently.
  for (const name of names.map((entry) => entry.toLowerCase())) {
    const value: unknown = store.read(USE, name)
    const count = typeof field(value, 'count') === 'number' ? Number(field(value, 'count')) : 0
    store.write(USE, name, { count: count + 1, lastUsed: now })
  }
}

export function lastUsed(name: string, store: ForkStore = getActiveForkStore()): number | null {
  const at = [name.toLowerCase(), name]
    .map((key) => field(store.read(USE, key), 'lastUsed'))
    .find((value) => typeof value === 'number')
  return typeof at === 'number' ? at : null
}

/** Where an archived skill goes: its name, or beside an older archive of the same name. */
async function archivePath(archive: string, name: string, now: number): Promise<string> {
  const taken = await stat(join(archive, name)).then(
    () => true,
    () => false
  )
  return join(archive, taken ? `${name}.${now}` : name)
}

/** Moves skills unused for 60 days (by last use, else by when the file last changed) to the archive. */
export async function curateSkills(
  home: string,
  store: ForkStore = getActiveForkStore(),
  now = Date.now()
): Promise<string[]> {
  const skills = join(home, 'skills')
  const names = await readdir(skills).catch(() => [])
  const archived: string[] = []
  for (const name of names.filter((entry) => !entry.startsWith('.'))) {
    const changed = await stat(join(skills, name, 'SKILL.md')).then(
      (info) => info.mtimeMs,
      () => null
    )
    if (changed === null) {
      continue
    }
    const seen = Math.max(lastUsed(name, store) ?? 0, changed)
    if (now - seen < UNUSED_DAYS * DAY) {
      continue
    }
    // One skill that can't move doesn't stop the others.
    try {
      const archive = join(skills, '.archive')
      await mkdir(archive, { recursive: true })
      await rename(join(skills, name), await archivePath(archive, name, now))
    } catch (error) {
      console.warn('[assistant] could not archive an unused skill', name, error)
      continue
    }
    recordActivity({
      line: `The skill ${name} went unused for ${UNUSED_DAYS} days; it was moved to skills/.archive`
    })
    archived.push(name)
  }
  return archived
}
