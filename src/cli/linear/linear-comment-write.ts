import type {
  LinearCommentAddRequest,
  LinearCommentDeleteRequest,
  LinearCommentDeleteResult,
  LinearCommentEditRequest,
  LinearCommentEditResult
} from '../../shared/linear/agent-access'
import type { LinearCommentAddResult } from '../../shared/linear/agent-result-types'
import type { CommandHandler } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { callerChat } from '../automations/automation-caller-chat'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  formatLinearCommentAdd,
  formatLinearCommentDelete,
  formatLinearCommentEdit
} from './linear-format'
import {
  buildWriteTargetRequest,
  getOptionalWriteId,
  readLinearBody,
  rejectAllWorkspaceForWrite
} from './linear-request-builders'

const LINEAR_WRITE_TIMEOUT_MS = 75_000

export const LINEAR_COMMENT_WRITE_HANDLERS: Record<string, CommandHandler> = {
  'linear comment add': async ({ flags, client, cwd, json }) => {
    const body = await readLinearBody(flags, cwd, { required: true })
    if (flags.has('for-revision')) {
      const revision = Number(getRequiredStringFlag(flags, 'for-revision'))
      if (
        client.isRemote ||
        !Number.isSafeInteger(revision) ||
        revision < 1 ||
        flags.has('current') ||
        flags.has('reply-to') ||
        flags.has('write-id')
      ) {
        throw new RuntimeClientError(
          'invalid_argument',
          'Use one local issue UUID, workspace and positive credential revision for a new comment.'
        )
      }
      const response = await client.call<{ ok: true; id: string } | { ok: false; error: string }>(
        'linear.addIssueComment',
        {
          issueId: getRequiredStringFlag(flags, 'id'),
          workspaceId: getRequiredStringFlag(flags, 'workspace'),
          expectedCredentialRevision: revision,
          body
        },
        { timeoutMs: LINEAR_WRITE_TIMEOUT_MS }
      )
      if (!response.result.ok) {
        throw new RuntimeClientError('linear_write_failed', response.result.error)
      }
      printResult(response, json, () => 'Added the comment.')
      return
    }
    const request: LinearCommentAddRequest = {
      ...buildWriteTargetRequest(flags, cwd, client.isRemote),
      body,
      replyTo: getOptionalStringFlag(flags, 'reply-to'),
      writeId: getOptionalWriteId(flags),
      ...(client.isRemote ? {} : callerChat())
    }
    const response = await client.call<LinearCommentAddResult>('linear.issueAddComment', request, {
      timeoutMs: LINEAR_WRITE_TIMEOUT_MS
    })
    printResult(response, json, formatLinearCommentAdd)
  },
  'linear comment edit': async ({ flags, client, cwd, json }) => {
    rejectAllWorkspaceForWrite(flags)
    const request: LinearCommentEditRequest = {
      commentId: getRequiredStringFlag(flags, 'id'),
      body: await readLinearBody(flags, cwd, { required: true }),
      workspaceId: getOptionalStringFlag(flags, 'workspace')
    }
    const response = await client.call<LinearCommentEditResult>('linear.commentEdit', request, {
      timeoutMs: LINEAR_WRITE_TIMEOUT_MS
    })
    printResult(response, json, formatLinearCommentEdit)
  },
  'linear comment delete': async ({ flags, client, json }) => {
    rejectAllWorkspaceForWrite(flags)
    const request: LinearCommentDeleteRequest = {
      commentId: getRequiredStringFlag(flags, 'id'),
      workspaceId: getOptionalStringFlag(flags, 'workspace')
    }
    const response = await client.call<LinearCommentDeleteResult>('linear.commentDelete', request, {
      timeoutMs: LINEAR_WRITE_TIMEOUT_MS
    })
    printResult(response, json, formatLinearCommentDelete)
  }
}
