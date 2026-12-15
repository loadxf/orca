import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import {
  ORCHESTRATION_CONTRACT_RUNTIME_CAPABILITY,
  ORCHESTRATION_OWNER_DELEGATION_RUNTIME_CAPABILITY
} from '../../shared/orchestration/orchestration-runtime-capabilities'
import { getRuntimeMetadataPath } from '../../shared/remote-runtime/bootstrap/runtime-bootstrap'
import { FORK_CALLER_TOKEN_ENV } from '../../shared/fork-bots/fork-caller-token-env'
import { ORCA_AGENT_SESSION_ID_ENV } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import { COMMAND_SPECS } from '../specs'
import { parseArgs, validateCommandAndFlags } from '../arguments/args'
import { RuntimeClient } from '../runtime/client'
import { FORK_BOT_PROPOSE_HANDLERS } from '../fork-bots/bot-propose'
import { ORCHESTRATION_SEND_HANDLER } from './messages/message-send-handler'
import { ORCHESTRATION_WORKER_LAUNCH_HANDLER } from './workers/worker-launch-handler'

it('sends parsed task scope and model parameters over the local transport and refuses an older runtime before dispatch', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orca-delegation-cli-'))
  const windows = process.platform === 'win32'
  const endpoint = windows
    ? `\\\\.\\pipe\\orca-delegation-${randomUUID()}`
    : join(profile, 'runtime.sock')
  const runtimeId = 'delegation-test-runtime'
  const socketToken = randomUUID()
  const callerToken = randomUUID()
  const bot = { name: 'Foreman', id: 'c6dd104d-0453-41b5-bca3-6b187e401e68' }
  const delegation = [{ action: 'bot.soul', botId: bot.id }]
  const sessionId = 'fixture-willy-session'
  const calls: { id: string; method: string; params?: unknown; forkCallerToken?: string }[] = []
  let current = true
  const server = createServer((socket) => {
    let pending = ''
    socket.setEncoding('utf8')
    socket.on('data', (data: string) => {
      const lines = (pending + data).split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) {
        const request: (typeof calls)[number] = JSON.parse(line)
        calls.push(request)
        const result =
          request.method === 'status.get'
            ? {
                capabilities: [
                  ORCHESTRATION_CONTRACT_RUNTIME_CAPABILITY,
                  ...(current ? [ORCHESTRATION_OWNER_DELEGATION_RUNTIME_CAPABILITY] : [])
                ]
              }
            : request.method === 'orchestration.send'
              ? { message: { id: 'message-1' } }
              : request.method === 'orchestration.workerStart'
                ? {
                    dispatchId: 'dispatch-1',
                    taskId: 'task-1',
                    state: 'ready',
                    keepOpenByDefault: false
                  }
                : request.method === 'bots.list'
                  ? { bots: [bot] }
                  : request.method === 'bots.update'
                    ? { bot: { ...bot, launch: { model: 'fixture', options: { effort: 'high' } } } }
                    : { place: null }
        socket.write(
          `${JSON.stringify({ id: request.id, ok: true, result, _meta: { runtimeId } })}\n`
        )
      }
    })
  })
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubEnv(ORCA_AGENT_SESSION_ID_ENV, sessionId)
  vi.stubEnv(FORK_CALLER_TOKEN_ENV, callerToken)
  try {
    server.listen(endpoint)
    await once(server, 'listening')
    await writeFile(
      getRuntimeMetadataPath(profile),
      JSON.stringify({
        runtimeId,
        pid: process.pid,
        authToken: socketToken,
        startedAt: Date.now(),
        transports: [{ kind: windows ? 'named-pipe' : 'unix', endpoint }]
      }),
      { mode: 0o600 }
    )
    await writeFile(join(profile, 'scope.json'), JSON.stringify(delegation))
    const handlers = {
      ...ORCHESTRATION_SEND_HANDLER,
      ...ORCHESTRATION_WORKER_LAUNCH_HANDLER,
      ...FORK_BOT_PROPOSE_HANDLERS
    }
    const client = new RuntimeClient(profile, 5_000, null, null)
    const run = async (argv: string[]) => {
      const parsed = parseArgs(
        argv,
        COMMAND_SPECS.map(({ path }) => path),
        COMMAND_SPECS
      )
      validateCommandAndFlags(COMMAND_SPECS, parsed)
      const handler = handlers[parsed.commandPath.join(' ')]
      if (!handler) {
        throw new Error('The CLI did not resolve the command.')
      }
      await handler({ flags: parsed.flags, client, cwd: profile, json: true })
    }
    const handoff = [
      'orchestration',
      'send',
      '--type',
      'handoff',
      '--to',
      'bot:Foreman',
      '--chat',
      'existing-chat',
      '--subject',
      'Task',
      '--owner-scope-file',
      'scope.json'
    ]
    await run(handoff)
    await run([
      'orchestration',
      'worker-start',
      '--agent',
      'codex',
      '--spec',
      'Task',
      '--worktree',
      'new-child',
      '--owner-scope-file',
      'scope.json'
    ])
    await run(['bot', 'model', 'set', '--bot', 'Foreman', '--model', 'fixture', '--effort', 'high'])
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'orchestration.send',
          params: expect.objectContaining({ chat: 'existing-chat', delegation }),
          forkCallerToken: callerToken
        }),
        expect.objectContaining({
          method: 'orchestration.workerStart',
          params: expect.objectContaining({ delegation, agent: 'codex', worktree: 'new-child' }),
          forkCallerToken: callerToken
        }),
        expect.objectContaining({
          method: 'bots.update',
          params: {
            botId: bot.id,
            updates: {},
            launchSelection: { model: 'fixture', effort: 'high' }
          },
          forkCallerToken: callerToken
        })
      ])
    )
    current = false
    await expect(run(handoff)).rejects.toMatchObject({ code: 'incompatible_runtime' })
    expect(calls.filter(({ method }) => method === 'orchestration.send')).toHaveLength(1)
  } finally {
    vi.unstubAllEnvs()
    log.mockRestore()
    server.close()
    await rm(profile, { recursive: true, force: true })
  }
})
