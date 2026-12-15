import { defineMethod, InvalidArgumentError } from '../../../core'
import { forkCallerOf } from '../../../../../fork-bots/fork-caller'
import { willyEffectGuard } from '../../../../../fork-assistant/willy-owner-authority'
import { WillyJiraComment } from '../../../../../../shared/fork-assistant/willy-jira-comment'
import { IssueComment } from '../../../../../../shared/rpc-contract/jira/jira-params'

export const JIRA_ADD_COMMENT_METHOD = defineMethod({
  name: 'jira.addIssueComment',
  permission: 'workspace',
  params: IssueComment,
  handler: async (params, context) => {
    const { runtime } = context
    if (params.expectedAccountId === undefined) {
      return runtime.jiraAddIssueComment(params.key.trim(), params.body.trim(), params.siteId)
    }
    const args = WillyJiraComment.safeParse(params).data
    if (!args) {
      throw new InvalidArgumentError('Name one existing Jira site, account and numeric issue ID.')
    }
    return runtime.jiraAddIssueComment(args.key, args.body, args.siteId, {
      accountId: args.expectedAccountId,
      authorize: willyEffectGuard(forkCallerOf(context), 'jira.addIssueComment', args)
    })
  }
})
