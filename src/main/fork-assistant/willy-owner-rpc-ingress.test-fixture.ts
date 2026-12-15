import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { IpcMainInvokeEvent } from 'electron'
import type * as Electron from 'electron'
import { beforeEach, vi } from 'vitest'
import { ORCHESTRATION_CONTRACT_VERSION } from '../../shared/orchestration/orchestration-runtime-capabilities'
import { registerRuntimeHandlers } from '../ipc/runtime'
import { setTrustedUIRendererWebContentsId } from '../ipc/ui'
import { testState } from '../persistence/persistence-test-harness'
import { RuntimeRpcRequestAdmission } from '../runtime/rpc/server/runtime-rpc-request-admission'
import { runtime, tokens, WILLY } from './assistant-owner-chat-rpc.test-fixture'

const { handlers } = vi.hoisted(() => ({
  handlers: new Map<string, (event: IpcMainInvokeEvent, args: unknown) => Promise<unknown>>()
}))

vi.mock('electron', async (original) => ({
  ...(await original<typeof Electron>()),
  ipcMain: {
    handle: (name: string, fn: (event: IpcMainInvokeEvent, args: unknown) => Promise<unknown>) =>
      handlers.set(name, fn),
    removeHandler: (name: string) => handlers.delete(name),
    removeAllListeners: () => {},
    on: () => {}
  }
}))

class LocalTestSocket extends RuntimeRpcRequestAdmission {
  call(method: string, params: unknown, sessionId: string, id: string, token: string | undefined) {
    return this.handleMessage(
      JSON.stringify({
        id,
        method,
        params,
        authToken: this.authToken,
        orchestrationContractVersion: ORCHESTRATION_CONTRACT_VERSION,
        orchestrationRequestId: id,
        orchestrationCompatibilityEvidence: { agentSessionId: sessionId },
        forkCallerToken: token
      })
    )
  }
}

let socket: LocalTestSocket

beforeEach(() => {
  socket = new LocalTestSocket({ runtime, userDataPath: testState.dir })
  registerRuntimeHandlers(runtime)
})

export function localCall(
  method: string,
  params: unknown,
  sessionId: string = WILLY,
  id = randomUUID(),
  token = tokens.get(sessionId)
) {
  return socket.call(method, params, sessionId, id, token)
}

export function rendererCall(method: string, params: unknown, trusted: boolean, composer = false) {
  const currentWindow = 42
  setTrustedUIRendererWebContentsId(currentWindow)
  const mainFrame = {}
  const sender = Object.assign(new EventEmitter(), {
    id: trusted ? currentWindow : currentWindow + 1,
    mainFrame,
    getType: () => 'window',
    isDestroyed: () => false
  })
  const handle = handlers.get('runtime:call')
  if (!handle) {
    throw new Error('Runtime IPC did not register its call handler.')
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only sender/frame identity and listeners are used by this IPC request.
  return handle({ sender, senderFrame: mainFrame } as unknown as IpcMainInvokeEvent, {
    method,
    params,
    ...(composer ? { localOwnerComposer: true } : {})
  })
}
