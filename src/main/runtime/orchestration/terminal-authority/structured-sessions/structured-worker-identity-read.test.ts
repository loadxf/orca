import { expect, it } from 'vitest'
import { readStructuredWorkerIdentityForSession } from './structured-worker-identity-read'
import { structuredWorkerProcessIncarnation } from './structured-worker-incarnation'
import {
  mintStructuredWorkerPaneKey,
  structuredWorkerIdentities
} from './structured-worker-identity'

const SESSION = '9412200c-0000-4000-8000-0000000000aa'

it('reads a released worker from its durable row without registering it again', () => {
  const row = {
    terminal_handle: 'structworker_released',
    pane_key: mintStructuredWorkerPaneKey(SESSION),
    process_incarnation: structuredWorkerProcessIncarnation(SESSION),
    worktree_id: 'wt',
    host_scope: JSON.stringify({ kind: 'local', hostId: 'local' })
  }
  const db = {
    getWorkerTerminalResourceByProcessIncarnation: (process: string) =>
      process === row.process_incarnation ? row : undefined
  }

  expect(readStructuredWorkerIdentityForSession(SESSION, db)?.handle).toBe('structworker_released')
  expect(structuredWorkerIdentities.getBySessionId(SESSION)).toBeNull()
  expect(structuredWorkerIdentities.get('structworker_released')).toBeNull()
})
