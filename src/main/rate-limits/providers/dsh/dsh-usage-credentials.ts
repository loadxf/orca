import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import * as z from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import { getDshHome } from '../../../dsh/hook-settings'

const DSH_PLATFORM_ORIGIN = 'https://platform.deepseek.com'
const DSH_ACCOUNT_RECORD = 'deepseek-account-platform/default'
const API_KEY_REF = 'DEEPSEEK_API_KEY'

// DSH's local credential store; only the two entries usage needs are read.
const CredentialFile = lazyZodSchema(() =>
  z.object({
    // An emptied section reads back as null.
    refs: z.record(z.string(), z.unknown()).nullish(),
    records: z.record(z.string(), z.unknown()).nullish()
  })
)
const AccountGrant = lazyZodSchema(() =>
  z.object({
    kind: z.literal('grant'),
    payload: z.object({ token: z.string().min(1), issuer: z.string() })
  })
)

/** A DeepSeek login usage may read with. */
export type DshUsageCredential =
  | { kind: 'account'; token: string; origin: string }
  | { kind: 'api-key'; apiKey: string }

export type DshUsageCredentialRead =
  /** In the order to try: DSH's account sign-in first, then API keys (environment before file). */
  | { kind: 'found'; credentials: readonly [DshUsageCredential, ...DshUsageCredential[]] }
  | { kind: 'missing' }
  /** The credential file exists but could not be read, and no environment key stands in. */
  | { kind: 'unreadable' }

function nonEmpty(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

// Windows environment names are case-insensitive, but a copied env object is not.
function envValue(env: NodeJS.ProcessEnv, name: string): string | null {
  const exact = nonEmpty(env[name])
  if (exact || process.platform !== 'win32') {
    return exact
  }
  const key = Object.keys(env).find((candidate) => candidate.toUpperCase() === name)
  return key ? nonEmpty(env[key]) : null
}

function expandHome(path: string): string {
  return path === '~' || path.startsWith('~/') || path.startsWith('~\\')
    ? join(homedir(), path.slice(1))
    : path
}

type CredentialFileRead =
  | { kind: 'read'; file: z.infer<typeof CredentialFile> }
  | { kind: 'unreadable' }

async function readCredentialFile(dshHome: string): Promise<CredentialFileRead> {
  let text: string
  try {
    text = await readFile(join(dshHome, '.credentials.yaml'), 'utf8')
  } catch (error) {
    return isDefinitiveAbsence(error) ? { kind: 'read', file: {} } : { kind: 'unreadable' }
  }
  try {
    // An empty or comment-only file parses to null: no credentials, not a broken file.
    const parsed = CredentialFile.safeParse(parse(text) ?? {})
    return parsed.success ? { kind: 'read', file: parsed.data } : { kind: 'unreadable' }
  } catch {
    return { kind: 'unreadable' }
  }
}

/** Reads DSH's credential file and the environment; secrets stay in main and are never logged. */
export async function readDshUsageCredentials(
  env: NodeJS.ProcessEnv,
  // A GUI-launched app may lack the login shell's DSH_HOME.
  dshHome: string = envValue(env, 'DSH_HOME') ?? getDshHome()
): Promise<DshUsageCredentialRead> {
  const read = await readCredentialFile(expandHome(dshHome))
  const file = read.kind === 'read' ? read.file : {}
  const credentials: DshUsageCredential[] = []
  const grant = AccountGrant.safeParse(file.records?.[DSH_ACCOUNT_RECORD])
  // DSH drops a grant whose issuer is not its Platform origin, so usage does too.
  if (grant.success && grant.data.payload.issuer.replace(/\/$/, '') === DSH_PLATFORM_ORIGIN) {
    credentials.push({
      kind: 'account',
      token: grant.data.payload.token,
      origin: DSH_PLATFORM_ORIGIN
    })
  }
  // Both keys are tried, so a stale key in either place cannot hide a valid one.
  const envKey = envValue(env, API_KEY_REF)
  const fileKey = nonEmpty(file.refs?.[API_KEY_REF])
  for (const apiKey of new Set([envKey, fileKey])) {
    if (apiKey) {
      credentials.push({ kind: 'api-key', apiKey })
    }
  }
  const [first, ...rest] = credentials
  return first
    ? { kind: 'found', credentials: [first, ...rest] }
    : { kind: read.kind === 'unreadable' ? 'unreadable' : 'missing' }
}
