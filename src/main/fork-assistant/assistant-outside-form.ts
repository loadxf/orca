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

const MARKER = /^(BEGIN|END) (REPLY|NOTE|TASK|HANDOFF|NEED)\b(.*)$/
const MAX_BLOCK_LENGTH = 12_000

type Marker = {
  opening: boolean
  kind: string
  label: string
  start: number
  end: number
}

function* outsideFormMarkers(text: string, privacyHold = false): Iterable<Marker> {
  let fence: string | undefined
  let openFenceForm: Marker | undefined
  for (const line of text.matchAll(/([^\r\n]*)(\r\n|\n|$)/g)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line[1])
    if (fence) {
      if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) {
        fence = undefined
        openFenceForm = undefined
        continue
      }
      if (!privacyHold) {
        continue
      }
    }
    if (marker && !fence) {
      fence = marker[1]
      continue
    }
    const form = MARKER.exec(privacyHold ? line[1].trimStart() : line[1])
    if (form) {
      const found = {
        opening: form[1] === 'BEGIN',
        kind: form[2],
        label: form[3].trim(),
        start: line.index,
        end: line.index + line[0].length
      }
      if (fence) {
        openFenceForm = found
      } else {
        yield found
      }
    }
  }
  if (openFenceForm) {
    yield openFenceForm
  }
}

/** A form marker is enough to keep outside connector text local, even when it cannot be approved. */
export function hasOutsideFormIntent(text: string): boolean {
  for (const _marker of outsideFormMarkers(text, true)) {
    return true
  }
  return false
}

export function readOutsideForm(text: string): OutsideForm {
  const markers = [...outsideFormMarkers(text)]
  const markerCounts = new Map<string, number>()
  for (const { kind } of markers) {
    markerCounts.set(kind, (markerCounts.get(kind) ?? 0) + 1)
  }
  const form: OutsideForm = { summary: '', notes: [], tasks: [] }
  const summary: string[] = []
  let keptFrom = 0
  let open: Marker | undefined
  let depth = 0
  let nested = false
  for (const marker of markers) {
    if (marker.opening) {
      if (open) {
        nested = true
      } else {
        open = marker
        nested = false
      }
      depth += 1
      continue
    }
    if (!open || --depth > 0) {
      continue
    }
    const start = open
    open = undefined
    if (nested || start.kind !== marker.kind || marker.label) {
      continue
    }
    const value = text.slice(start.end, marker.start).replace(/\r?\n$/, '')
    summary.push(text.slice(keptFrom, start.start))
    keptFrom = marker.end
    if (value.length > MAX_BLOCK_LENGTH || (!value.trim() && start.kind !== 'NEED')) {
      continue
    }
    const unambiguous = markerCounts.get(start.kind) === 2
    switch (start.kind) {
      case 'REPLY':
        if (unambiguous && !start.label) {
          form.reply = value
        }
        break
      case 'HANDOFF':
        if (unambiguous && start.label) {
          form.handoff = { bot: start.label, text: value }
        }
        break
      case 'NOTE':
        if (!start.label) {
          form.notes.push(value.trim().replace(/\s+/g, ' '))
        }
        break
      case 'TASK':
        if (!start.label) {
          form.tasks.push(value.trim().replace(/\s+/g, ' '))
        }
        break
      case 'NEED':
        if (unambiguous && (value.trim() || start.label)) {
          form.need = value.trim() || start.label
        }
        break
    }
  }
  summary.push(text.slice(keptFrom))
  form.summary = summary.join('').trim()
  return form
}
