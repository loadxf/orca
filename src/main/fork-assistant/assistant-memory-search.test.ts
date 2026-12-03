// Plan 9.3 (A52): memory search finds lines in MEMORY.md and memory/*.md of the bots it is given.
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { localBotHomeFilesystem } from '../bots/bot-home'
import { searchBotMemory } from './assistant-memory-search'

describe('search across bots’ memory', () => {
  it('matches lines in each bot’s memory files, case-insensitively', async () => {
    const root = await mkdtemp(join(tmpdir(), 'memory-'))
    await mkdir(join(root, 'builder', 'memory'), { recursive: true })
    await writeFile(join(root, 'builder', 'MEMORY.md'), '- Deploys on Fridays\n- Uses pnpm\n')
    await writeFile(join(root, 'builder', 'memory', 'ci.md'), '- CI deploys from main\n')
    const hits = await searchBotMemory(
      [{ name: 'Builder', folder: 'builder', whole: true }],
      (bot) => join(root, bot.folder),
      'deploys',
      localBotHomeFilesystem
    )
    expect(hits).toEqual([
      { bot: 'Builder', file: 'MEMORY.md', line: '- Deploys on Fridays' },
      { bot: 'Builder', file: 'memory/ci.md', line: '- CI deploys from main' }
    ])
    await writeFile(
      join(root, 'builder', 'MEMORY.md'),
      '- Deploys on Fridays\n- Deploys for Dana · from: slack:dana\n'
    )
    const shared = await searchBotMemory(
      [{ name: 'Builder', folder: 'builder' }],
      (bot) => join(root, bot.folder),
      'deploys',
      localBotHomeFilesystem
    )
    expect(shared).toEqual([{ bot: 'Builder', file: 'MEMORY.md', line: '- Deploys on Fridays' }])
  })
})
