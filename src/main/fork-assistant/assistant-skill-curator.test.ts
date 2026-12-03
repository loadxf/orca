// Plan 9.3: a skill's use is counted from the tool call that names it; one unused for 60 days goes to
// the archive, never deleted, and one used recently stays.
import { mkdir, mkdtemp, readdir, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../shared/agent-session/journal/agent-session-journal-types'
import { ForkStore } from '../fork-store/fork-store'
import { countSkillUse, curateSkills, skillsUsed } from './assistant-skill-curator'

const call = (name: string, input: unknown) =>
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the count reads body only.
  ({
    body: { kind: 'tool-call', name, state: 'completed', input }
  }) as unknown as AgentJournalRenderItem

const NOW = Date.UTC(2026, 11, 2)
const DAY = 24 * 60 * 60 * 1000

describe('the assistant’s skills', () => {
  it('count a use from the Skill tool or a read of SKILL.md', () => {
    expect(
      skillsUsed([
        call('Skill', { skill: 'weekly-brief' }),
        call('Read', { file_path: String.raw`C:\bots\a\skills\triage\SKILL.md` })
      ]).sort()
    ).toEqual(['triage', 'weekly-brief'])
    expect(
      skillsUsed([call('Read', { file_path: String.raw`C:\bots\a\skills\Morning_Brief\SKILL.md` })])
    ).toEqual(['Morning_Brief'])
  })

  it('keep a skill used under another spelling, and archive beside an older archive', async () => {
    const home = await mkdtemp(join(tmpdir(), 'skills-'))
    const long = new Date(NOW - 90 * DAY)
    for (const name of ['Morning_Brief', 'old', '.archive/old']) {
      await mkdir(join(home, 'skills', name), { recursive: true })
      await writeFile(join(home, 'skills', name, 'SKILL.md'), '# x\n')
      await utimes(join(home, 'skills', name, 'SKILL.md'), long, long)
    }
    const store = ForkStore.inMemory()
    countSkillUse(['Morning_Brief'], store, NOW - 5 * DAY)
    expect(await curateSkills(home, store, NOW)).toEqual(['old'])
    expect((await readdir(join(home, 'skills', '.archive'))).sort()).toEqual(['old', `old.${NOW}`])
  })

  it('archive one unused for 60 days and keep one used lately', async () => {
    const home = await mkdtemp(join(tmpdir(), 'skills-'))
    for (const name of ['old', 'used']) {
      await mkdir(join(home, 'skills', name), { recursive: true })
      await writeFile(join(home, 'skills', name, 'SKILL.md'), '# x\n')
      const long = new Date(NOW - 90 * DAY)
      await utimes(join(home, 'skills', name, 'SKILL.md'), long, long)
    }
    const store = ForkStore.inMemory()
    countSkillUse(['used'], store, NOW - 5 * DAY)
    expect(await curateSkills(home, store, NOW)).toEqual(['old'])
    expect(await readdir(join(home, 'skills', '.archive'))).toEqual(['old'])
    expect((await readdir(join(home, 'skills'))).sort()).toEqual(['.archive', 'used'])
  })
})
