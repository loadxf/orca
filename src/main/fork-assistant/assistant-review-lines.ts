// The review's lines added to the assistant's memory files, each only once.
import { appendFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { readFileBefore, recordActivity } from './assistant-activity'

/** A line as compared for repeats: without its bullet or the day a note was written. */
const undated = (line: string) =>
  line
    .replace(/^- /, '')
    .replace(/^\d{4}-\d{2}-\d{2} /, '')
    .trim()

/** Appends the lines not already in the file (a chat reviewed again after a partial failure gives
 *  the same ones); how many it added. */
export async function appendLines(
  path: string,
  lines: readonly string[],
  why: (added: number) => string
): Promise<number> {
  if (lines.length === 0) {
    return 0
  }
  const previous = await readFileBefore(path)
  const present = new Set((previous ?? '').split('\n').map(undated))
  const fresh = lines.filter((line) => {
    const seen = present.has(undated(line))
    present.add(undated(line))
    return !seen
  })
  if (fresh.length === 0) {
    return 0
  }
  const added = fresh.map((line) => `- ${line}\n`).join('')
  await mkdir(dirname(path), { recursive: true })
  await appendFile(path, added, 'utf8')
  recordActivity({ line: why(fresh.length), undo: { path, previous, added } })
  return fresh.length
}
