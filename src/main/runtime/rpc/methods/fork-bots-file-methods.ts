import { ForkFileChat } from '../../../../shared/fork-bots/fork-file-chat-types'
import { ForkApproveProjectJoin } from '../../../../shared/fork-bots/fork-project-join-card'
import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  assertWillyAuthorityCurrent,
  willyAuthority
} from '../../../fork-assistant/willy-owner-authority'
import { fileCallerChat, fileChatOnto } from '../../../fork-bots/fork-file-chat'
import {
  approveProjectJoin,
  finishProjectJoin,
  recordProjectJoinFiled
} from '../../../fork-bots/fork-project-join'
import { defineMethod, InvalidArgumentError } from '../core'
import { tellBotCardAnswer } from './bots-offer-answer'
import { forkSettingsOf } from './fork-bots-settings-methods'

/** Join approvals in flight, so a second Approve while one runs files nothing twice. */
const approvingJoins = new Set<string>()

/** A bot's chat filing itself under a project (plan 6.3), and the owner's Approve on a Join card
 *  (plan 5.2). Both gated, so only a proven chat files and only the owner approves. */
export const FORK_BOTS_FILE_METHODS = [
  defineMethod({
    name: 'bots.fork.fileChat',
    permission: 'workspace',
    params: ForkFileChat,
    handler: async (params, context) => {
      context.runtime.bots.assertEnabled()
      const { store, catalog } = forkSettingsOf(context.runtime)
      return fileCallerChat(
        { runtime: context.runtime, store, catalog },
        forkCallerOf(context),
        params.project
      )
    }
  }),
  defineMethod({
    name: 'bots.fork.approveProjectJoin',
    permission: 'settings-write',
    params: ForkApproveProjectJoin,
    handler: async (params, context) => {
      const { runtime } = context
      runtime.bots.assertEnabled()
      const { store, catalog } = forkSettingsOf(runtime)
      if (approvingJoins.has(params.offerId)) {
        throw new InvalidArgumentError('This request is already being approved.')
      }
      approvingJoins.add(params.offerId)
      try {
        const caller = forkCallerOf(context)
        const request = approveProjectJoin(store, catalog, caller, params.offerId)
        const bot = runtime.bots.list().find((entry) => entry.id === request.botId)
        const project = catalog.getProjects().find((entry) => entry.id === request.projectId)
        if (!bot || !project) {
          throw new InvalidArgumentError('That bot or project is gone.')
        }
        const filed =
          request.filed ?? (await fileChatOnto({ runtime, store, catalog }, bot, project, request))
        recordProjectJoinFiled(store, params.offerId, filed)
        assertWillyAuthorityCurrent(caller)
        const approvedBy =
          caller.kind === 'bot' && willyAuthority(caller, 'bots.fork.approveProjectJoin')
            ? (runtime.bots.list().find((entry) => entry.id === caller.botId)?.name ??
              'An authorized Orca bot')
            : 'Your owner'
        const { sent } = await tellBotCardAnswer(
          runtime,
          bot.id,
          request.sessionId,
          `${approvedBy} approved the Join card: you are now on ${project.displayName}. ${filed.message}`
        )
        finishProjectJoin(store, params.offerId)
        return { ...filed, sent }
      } finally {
        approvingJoins.delete(params.offerId)
      }
    }
  })
]
