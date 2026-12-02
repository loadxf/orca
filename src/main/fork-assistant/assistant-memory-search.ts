// Plan 9.3 (A52): search across every bot's memory the caller may read: MEMORY.md and memory/*.md of
// each, a plain text match per line. The assistant reads every bot (A36); others as their sharing says.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Bot } from '../../shared/bot-types'
import type { BotHomeFilesystem } from '../bots/bot-home'

export type MemoryHit = { bot: string; file: string; line: string }
export const MEMORY_SEARCH_LIMIT = 100

export async function searchBotMemory(
  bots: readonly Pick<Bot, 'name' | 'folder'>[],
  homeOf: (bot: Pick<Bot, 'folder'>) => string,
  query: string,
  fs: Pick<BotHomeFilesystem, 'readText'>
): Promise<MemoryHit[]> {
  const needle = query.trim().toLowerCase()
  const hits: MemoryHit[] = []
  for (const bot of bots) {
    const home = homeOf(bot)
    const topics = (await readdir(join(home, 'memory')).catch(() => []))
      .filter((name) => name.endsWith('.md'))
      .map((name) => `memory/${name}`)
    for (const file of ['MEMORY.md', ...topics]) {
      const text = (await fs.readText(join(home, file))) ?? ''
      for (const line of text.split('\n')) {
        if (needle && line.toLowerCase().includes(needle)) {
          hits.push({ bot: bot.name, file, line: line.trim().slice(0, 300) })
          if (hits.length >= MEMORY_SEARCH_LIMIT) {
            return hits
          }
        }
      }
    }
  }
  return hits
}
