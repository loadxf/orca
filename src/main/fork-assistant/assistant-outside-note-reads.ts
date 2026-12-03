// Plan 5.3: what outside chats wrote is kept in the assistant's memory/notes/outside.md. A read of it,
// however the path is spelled, or a content search over a folder that holds it, is reading their words.
import { botHomeFolder } from '../bots/bot-home'
import type { Bot } from '../../shared/bot-types'
import { selectorValue } from './assistant-read-guard'

const OUTSIDE_NOTES = /(^|\/)notes\/outside(\.md)?(\/|$)/

/** Lowercased, forward slashes, `.` dropped and `..` applied: case-insensitive disks name it many ways. */
function plainPath(path: string): string {
  const parts: string[] = []
  for (const part of path.replace(/\\/g, '/').toLowerCase().split('/')) {
    if (part === '..') {
      parts.pop()
    } else if (part !== '.' && part !== '') {
      parts.push(part)
    }
  }
  return parts.join('/')
}

function named(params: unknown, key: string): string | undefined {
  const value =
    typeof params === 'object' && params !== null
      ? Object.getOwnPropertyDescriptor(params, key)?.value
      : undefined
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/** Where the call's workspace is: the assistant's home when it names it by id, or the path it names. */
function rootOf(params: unknown, assistant: Pick<Bot, 'folder' | 'folderWorkspaceId'> | null) {
  const selector = named(params, 'worktree')
  if (!selector) {
    return ''
  }
  const value = selectorValue(selector)
  if (assistant && value.includes(assistant.folderWorkspaceId)) {
    return botHomeFolder(assistant)
  }
  return /[\\/]/.test(value) ? value : ''
}

export function readsOutsideNotes(
  method: string,
  params: unknown,
  assistant: Pick<Bot, 'folder' | 'folderWorkspaceId'> | null
): boolean {
  const root = rootOf(params, assistant)
  if (method === 'files.search') {
    if (!assistant || !root) {
      return false
    }
    const notes = plainPath(`${botHomeFolder(assistant)}/memory/notes/outside.md`)
    const searched = plainPath(root)
    return notes === searched || notes.startsWith(`${searched}/`)
  }
  if (!method.startsWith('files.read')) {
    return false
  }
  const path =
    named(params, 'absolutePath') ?? named(params, 'relativePath') ?? named(params, 'path')
  if (!path) {
    return false
  }
  const absolute = named(params, 'absolutePath') !== undefined || /^([a-z]:)?[\\/]/i.test(path)
  return OUTSIDE_NOTES.test(plainPath(absolute ? path : `${root}/${path}`))
}
