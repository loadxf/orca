import { ForkContinueWithModel } from '../../../../shared/fork-bots/fork-continue-with-model'
import type { ForkContinueWithModelResult } from '../../../../shared/fork-bots/fork-continue-with-model'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import { continueChatWithModel } from '../../../fork-bots/fork-continue-with-model'
import { defineMethod } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'

/** "Continue with another model" at a usage limit (plan 5.7): the owner's only. */
export const FORK_BOTS_CONTINUE_METHODS = [
  defineMethod({
    name: 'bots.fork.continueWithModel',
    permission: 'workspace',
    params: ForkContinueWithModel,
    handler: (params, context): Promise<ForkContinueWithModelResult> =>
      continueChatWithModel(
        { runtime: context.runtime, catalog: forkSettingsOf(context.runtime).catalog },
        forkCallerOf(context),
        params
      )
  })
]
