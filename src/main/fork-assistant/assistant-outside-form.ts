// Plan 6.3 and 17 (A31): an outside chat has no tools, so it acts only through its reply, in a fixed
// form Orca reads when its turn ends (as Tidy-up's draft is read). What isn't in a block is its
// summary for the owner.

export type OutsideForm = {
  summary: string
  /** A draft answer to whoever wrote; sent only when the owner approves. */
  reply?: string
  /** Lines for its notes (memory/notes/), kept apart from the memory it loads. */
  notes: string[]
  /** Tasks for the owner. */
  tasks: string[]
  /** Work to hand to another bot, by its name; sent only when the owner approves. */
  handoff?: { bot: string; text: string }
  /** Its one request for more of the owner's own data. */
  need?: string
}

export const OUTSIDE_FORM_RULES = [
  'End your reply with any of these blocks that apply, each starting and ending on its own line:',
  'BEGIN REPLY / END REPLY: a draft answer to whoever wrote. Your owner approves it before it is sent.',
  'BEGIN NOTE / END NOTE: one fact worth keeping, for your notes.',
  'BEGIN TASK / END TASK: something your owner should do, in one line.',
  'BEGIN HANDOFF <bot name> / END HANDOFF: work for another bot. Your owner approves it first.',
  'BEGIN NEED / END NEED: once, if a good draft needs more of your owner’s own data: "calendar", "tasks", or "messages with <email address>". Orca answers in this chat.'
].join('\n')

const BLOCK = /^BEGIN (REPLY|NOTE|TASK|HANDOFF|NEED)[ \t]*([^\n]*)\n([\s\S]*?)\n?END \1[ \t]*$/gm
const REPLY_MARKER = /^(?:BEGIN|END) REPLY\b/gm
const MAX_REPLY_LENGTH = 12_000

function withoutCodeFences(text: string): string {
  let fence: string | undefined
  return text
    .split(/\r?\n/)
    .map((line) => {
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
      if (fence) {
        if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) {
          fence = undefined
        }
        return ''
      }
      if (marker?.[1]) {
        fence = marker[1]
        return ''
      }
      return line
    })
    .join('\n')
}

export function readOutsideForm(text: string): OutsideForm {
  const prose = withoutCodeFences(text)
  const replyMarkers = [...prose.matchAll(REPLY_MARKER)].length
  const form: OutsideForm = { summary: '', notes: [], tasks: [] }
  for (const match of prose.matchAll(BLOCK)) {
    const [, kind, label = '', body = ''] = match
    const value = body.trim()
    if (!value && kind !== 'NEED') {
      continue
    }
    if (kind === 'REPLY') {
      if (replyMarkers === 2 && !label.trim() && value.length <= MAX_REPLY_LENGTH) {
        form.reply = value
      }
    } else if (kind === 'NOTE') {
      form.notes.push(value.replace(/\s+/g, ' '))
    } else if (kind === 'TASK') {
      form.tasks.push(value.replace(/\s+/g, ' '))
    } else if (kind === 'HANDOFF' && label.trim()) {
      form.handoff = { bot: label.trim(), text: value }
    } else if (kind === 'NEED') {
      form.need = (value || label).trim()
    }
  }
  form.summary = prose.replace(BLOCK, '').trim()
  return form
}
