import { WillyDelegationScope } from '../../shared/fork-assistant/willy-delegation-scope'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import { RuntimeClientError } from '../runtime/connection/types'

export async function readOwnerDelegationScope(flags: Map<string, string | boolean>, cwd: string) {
  const text = await readTextOrFileFlag(flags, cwd, 'owner-scope', false)
  if (text === undefined) {
    return undefined
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new RuntimeClientError('invalid_argument', 'The owner scope file must contain JSON.')
  }
  const scope = WillyDelegationScope.safeParse(raw)
  if (!scope.success) {
    throw new RuntimeClientError(
      'invalid_argument',
      'List one to eight bot.launch or bot.soul actions with exact bot IDs.'
    )
  }
  return scope.data
}
