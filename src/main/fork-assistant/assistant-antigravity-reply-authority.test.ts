import { expect, it } from 'vitest'
import {
  DESKTOP_RPC_CALLER,
  LOCAL_CLI_RPC_CALLER
} from '../runtime/rpc/callers/rpc-caller-identity'
import { assistantChatTainted } from './assistant-always-allow'
import {
  deliverOutsideQuestion,
  freshAcpContext,
  openAntigravityHome,
  outsideTurnSettled
} from './assistant-antigravity-owner-chat.test-fixture'
import { call, db, FOREMAN, OUTSIDE, store } from './assistant-owner-chat-rpc.test-fixture'
import { willyDelegation } from './willy-delegation'
import { readWillyAudit } from './willy-owner-authority'

it('restores ordinary tools and the original reply after untainted bot mail without Willy authority', async () => {
  const chat = await openAntigravityHome(OUTSIDE, true)
  const request = 'When will the fixture arrive?'
  try {
    const question = await deliverOutsideQuestion(chat, 'Fixture pickup', request)
    const outside = await chat.opened(0, question.operation)
    expect(outside.child.launch.cwd).toContain('acp-tool-free')
    outside.finish()
    await outsideTurnSettled(chat)
    expect(assistantChatTainted(OUTSIDE, store)).toBe(false)

    const turn = await chat.opened(
      1,
      await chat.send(DESKTOP_RPC_CALLER, false, false, 'Reply that the fixture arrives at noon.')
    )
    expect(turn.child.launch.cwd).not.toContain('acp-tool-free')
    const context = freshAcpContext(turn.child)
    expect(context).toContain(request)
    expect(context).toContain(`orchestration reply --id ${question.message.id} without --from`)
    expect(assistantChatTainted(OUTSIDE, store)).toBe(false)
    const tool = (method: string, params: unknown) =>
      call(method, params, OUTSIDE, LOCAL_CLI_RPC_CALLER, OUTSIDE, turn.token, 'socket')

    await expect(
      tool('bots.fork.proposeDelegationControl', { action: 'setEnabled', enabled: false })
    ).resolves.toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('Only Willy’s verified local owner request') }
    })
    await expect(
      tool('orchestration.send', {
        to: 'bot:Foreman',
        chat: 'new',
        type: 'handoff',
        subject: 'Close the fixture chat',
        delegation: [{ action: 'chat.finish', sessionId: FOREMAN }]
      })
    ).resolves.toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('start from Willy’s verified local owner request') }
    })
    expect(willyDelegation()?.list()).toEqual([])

    const body = 'The fixture arrives at noon.'
    await expect(
      tool('orchestration.reply', { id: question.message.id, body })
    ).resolves.toMatchObject({
      ok: true,
      result: {
        message: {
          body,
          from_handle: question.message.to_handle,
          to_handle: question.message.from_handle
        }
      }
    })
    expect(
      db.db.prepare('SELECT body FROM messages WHERE reply_to = ?').all(question.message.id)
    ).toEqual([{ body }])
    expect(readWillyAudit()).toEqual([])
    turn.finish()
    await outsideTurnSettled(chat)
  } finally {
    await chat.close()
  }
})
