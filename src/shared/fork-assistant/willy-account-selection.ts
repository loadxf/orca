import { z } from 'zod'

const id = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .refine((value) => value !== 'all')
const workspace = z.strictObject({ workspaceId: id })
const site = z.strictObject({ siteId: id })

export function isWillyAccountSelection(method: string): boolean {
  return method === 'linear.selectWorkspace' || method === 'jira.selectSite'
}

export function willyAccountSelection(method: string, params: unknown) {
  if (method === 'linear.selectWorkspace') {
    return workspace.safeParse(params).data
  }
  if (method === 'jira.selectSite') {
    return site.safeParse(params).data
  }
  return undefined
}

export const WillyAccountSelectionScopes = [
  z.strictObject({ action: z.literal('linear.selectWorkspace'), args: workspace }),
  z.strictObject({ action: z.literal('jira.selectSite'), args: site })
] as const
