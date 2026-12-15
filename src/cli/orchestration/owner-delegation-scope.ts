import { WillyDelegationScope } from '../../shared/fork-assistant/willy-delegation-scope'
import { readTextOrFileFlag } from '../arguments/command-body-input'
import { RuntimeClientError } from '../runtime/connection/types'
import type { RuntimeRequestSelection } from '../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { ORCHESTRATION_OWNER_DELEGATION_RUNTIME_CAPABILITY } from '../../shared/orchestration/orchestration-runtime-capabilities'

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

export function ownerDelegationRecipientCheck(params: unknown): RuntimeRequestSelection {
  return {
    paramsForStatus(status) {
      if (
        typeof status === 'object' &&
        status !== null &&
        'capabilities' in status &&
        Array.isArray(status.capabilities) &&
        status.capabilities.includes(ORCHESTRATION_OWNER_DELEGATION_RUNTIME_CAPABILITY)
      ) {
        return params
      }
      throw new RuntimeClientError(
        'incompatible_runtime',
        'The connected Orca does not accept task grants. The request was not sent.',
        { requestSent: false, effectsApplied: false }
      )
    }
  }
}
