import { z } from 'zod'
import { CalendarCreateParams, CalendarDeleteParams } from '../rpc-contract/google-write-params'
import { DocsCommentParams, DriveShareParams } from '../rpc-contract/google-files-params'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

const account = lazyZodSchema(() => z.email().max(320))
const calendar = lazyZodSchema(() => z.email().max(512))
const ref = lazyZodSchema(() => z.string().regex(/^[a-zA-Z0-9_-]{1,256}$/))
const file = lazyZodSchema(() => ref.min(19))
const caller = { botToken: true, callerSessionId: true } as const

const create = () =>
  CalendarCreateParams.omit(caller)
    .extend({
      account,
      calendar,
      with: z.array(z.email().max(320)).max(100).default([])
    })
    .strict()
const remove = () =>
  CalendarDeleteParams.omit(caller)
    .extend({
      account,
      calendar,
      ref,
      series: z.literal(false).optional(),
      notify: z.literal(false)
    })
    .strict()
const share = () =>
  DriveShareParams.omit(caller)
    .extend({ account, ref: file, with: z.tuple([z.email().max(320)]) })
    .strict()
const comment = () =>
  DocsCommentParams.omit({ ...caller, on: true })
    .extend({ account, ref: file })
    .strict()

export const willyGoogleActions = {
  'google.calendar.create': create,
  'google.calendar.delete': remove,
  'google.drive.share': share,
  'google.docs.comment': comment
} as const

export function isWillyGoogleAction(method: string): method is keyof typeof willyGoogleActions {
  return Object.hasOwn(willyGoogleActions, method)
}

export function willyGoogleActionArgs(method: string, params: unknown) {
  if (
    !isWillyGoogleAction(method) ||
    !params ||
    typeof params !== 'object' ||
    Array.isArray(params)
  ) {
    return undefined
  }
  const args = Object.fromEntries(
    Object.entries(params).filter(([key]) => key !== 'botToken' && key !== 'callerSessionId')
  )
  return willyGoogleActions[method]().safeParse(args).data
}

export function willyGoogleActionSchemas() {
  return [
    z.strictObject({ action: z.literal('google.calendar.create'), args: create() }),
    z.strictObject({ action: z.literal('google.calendar.delete'), args: remove() }),
    z.strictObject({ action: z.literal('google.drive.share'), args: share() }),
    z.strictObject({ action: z.literal('google.docs.comment'), args: comment() })
  ] as const
}
