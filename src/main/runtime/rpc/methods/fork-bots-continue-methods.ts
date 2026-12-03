import {
  ForkContinueWithModel,
  ForkContinueWithModelLimitParams
} from '../../../../shared/fork-bots/fork-continue-with-model'
import type {
  ForkContinueWithModelLimit,
  ForkContinueWithModelResult
} from '../../../../shared/fork-bots/fork-continue-with-model'
import {
  ForkFinishChatParams,
  ForkHandoffChatParams,
  ForkSwitchChatModelParams,
  ForkUnarchiveChatParams,
  type ForkFinishChatResult,
  type ForkHandoffChatResult,
  type ForkSwitchChatModelResult,
  type ForkUnarchiveChatResult
} from '../../../../shared/fork-bots/fork-chat-actions'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  continueChatWithModel,
  readChatSwitchLimit
} from '../../../fork-bots/fork-continue-with-model'
import { switchChatModel } from '../../../fork-bots/fork-switch-model'
import { handoffChatToBot } from '../../../fork-bots/fork-handoff-chat'
import { finishChat } from '../../../fork-bots/fork-finish-chat'
import { unarchiveChatSession } from '../../../fork-bots/fork-chat-archive'
import { defineMethod } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'

/** "Continue with another model" at a usage limit (plan 5.7): the owner's only. */
export const FORK_BOTS_CONTINUE_METHODS = [
  defineMethod({
    name: 'bots.fork.continueWithModelLimit',
    permission: 'workspace',
    params: ForkContinueWithModelLimitParams,
    handler: (params, context): Promise<ForkContinueWithModelLimit> =>
      readChatSwitchLimit(context.runtime, params.sessionId)
  }),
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
  }),
  defineMethod({
    name: 'bots.fork.switchChatModel',
    permission: 'workspace',
    params: ForkSwitchChatModelParams,
    handler: (params, context): Promise<ForkSwitchChatModelResult> =>
      switchChatModel(
        { runtime: context.runtime, catalog: forkSettingsOf(context.runtime).catalog },
        forkCallerOf(context),
        params
      )
  }),
  defineMethod({
    name: 'bots.fork.handoffChat',
    permission: 'workspace',
    params: ForkHandoffChatParams,
    handler: (params, context): Promise<ForkHandoffChatResult> =>
      handoffChatToBot(
        { runtime: context.runtime, catalog: forkSettingsOf(context.runtime).catalog },
        forkCallerOf(context),
        params
      )
  }),
  defineMethod({
    name: 'bots.fork.finishChat',
    permission: 'workspace',
    params: ForkFinishChatParams,
    handler: (params, context): Promise<ForkFinishChatResult> =>
      finishChat(context.runtime, forkCallerOf(context), params.sessionId)
  }),
  defineMethod({
    name: 'bots.fork.unarchiveChat',
    permission: 'workspace',
    params: ForkUnarchiveChatParams,
    handler: (params, context): ForkUnarchiveChatResult =>
      unarchiveChatSession(forkCallerOf(context), params.sessionId)
  })
]
