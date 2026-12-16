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
import {
  ForkReadChatEarlierParams,
  ForkRewindChatParams
} from '../../../../shared/fork-bots/fork-chat-earlier-params'
import type {
  ForkChatEarlier,
  ForkRewindChatResult
} from '../../../../shared/fork-bots/fork-chat-earlier'
import {
  ForkStatusSweepPreviewParams,
  ForkStatusSweepRunParams,
  ForkStatusSweepStatusParams,
  type ForkStatusSweepPreviewResult,
  type ForkStatusSweepRunResult,
  type ForkStatusSweepRunState
} from '../../../../shared/fork-bots/fork-status-sweep'
import { readChatEarlier } from '../../../fork-bots/fork-chat-earlier'
import { rewindChatInNewRecord } from '../../../fork-bots/fork-rewind-chat'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  continueChatWithModel,
  readChatSwitchLimit
} from '../../../fork-bots/fork-continue-with-model'
import { switchChatModel } from '../../../fork-bots/fork-switch-model'
import { handoffChatToBot } from '../../../fork-bots/fork-handoff-chat'
import { finishChat } from '../../../fork-bots/fork-finish-chat'
import { unarchiveChatSession } from '../../../fork-bots/fork-chat-archive'
import { previewStatusSweep } from '../../../fork-bots/fork-status-sweep'
import {
  getStatusSweepRun,
  runTrackedStatusSweep,
  startStatusSweepRun
} from '../../../fork-bots/fork-status-sweep-runs'
import { defineMethod } from '../core'
import { forkSettingsOf } from './fork-bots-settings-methods'
import { assertForkReadsChat } from './fork-bots-read-access'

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
      // The host builds the chat so far from every record; an older client's prompt is not used.
      continueChatWithModel(
        { runtime: context.runtime, catalog: forkSettingsOf(context.runtime).catalog },
        forkCallerOf(context),
        {
          sessionId: params.sessionId,
          agent: params.agent,
          ...(params.launch ? { launch: params.launch } : {})
        }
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
    // The records a continued chat went on from, shown above its own rows.
    name: 'bots.fork.readChatEarlier',
    permission: 'workspace',
    params: ForkReadChatEarlierParams,
    handler: async (params, context): Promise<ForkChatEarlier> => {
      // A bot or worker reads another bot's chat only as that bot's sharing allows.
      await assertForkReadsChat(context, params.sessionId)
      return readChatEarlier(context.runtime, params.sessionId)
    }
  }),
  defineMethod({
    // Edit and Retry for an agent that cannot go back in place.
    name: 'bots.fork.rewindChat',
    permission: 'workspace',
    params: ForkRewindChatParams,
    handler: (params, context): Promise<ForkRewindChatResult> =>
      rewindChatInNewRecord(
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
  }),
  defineMethod({
    name: 'bots.fork.previewStatusSweep',
    permission: 'workspace',
    params: ForkStatusSweepPreviewParams,
    handler: (params, context): Promise<ForkStatusSweepPreviewResult> =>
      previewStatusSweep(context.runtime, forkCallerOf(context), params)
  }),
  defineMethod({
    name: 'bots.fork.runStatusSweep',
    permission: 'workspace',
    params: ForkStatusSweepRunParams,
    handler: (params, context): Promise<ForkStatusSweepRunResult> =>
      runTrackedStatusSweep(context.runtime, forkCallerOf(context), params)
  }),
  defineMethod({
    name: 'bots.fork.startStatusSweep',
    permission: 'workspace',
    params: ForkStatusSweepRunParams,
    handler: (params, context): ForkStatusSweepRunState =>
      startStatusSweepRun(context.runtime, forkCallerOf(context), params)
  }),
  defineMethod({
    name: 'bots.fork.statusSweepStatus',
    permission: 'workspace',
    params: ForkStatusSweepStatusParams,
    handler: (params, context): Promise<ForkStatusSweepRunState> =>
      getStatusSweepRun(context.runtime, forkCallerOf(context), params, undefined, context.signal)
  })
]
