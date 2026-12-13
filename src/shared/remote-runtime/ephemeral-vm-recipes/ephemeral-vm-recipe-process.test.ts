import type { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough, Writable } from 'node:stream'
import { describe, expect, it } from 'vitest'
import { runRecipeCommand } from './ephemeral-vm-recipe-process'

type PipeErrorCode = 'EPIPE' | 'ECONNRESET' | 'EOF'

function createPipeError(code: PipeErrorCode): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException = new Error(`write ${code}`)
  error.code = code
  return error
}

function createFakeSpawn(options: {
  stdinError?: PipeErrorCode
  stdoutError?: PipeErrorCode
  stderrError?: PipeErrorCode
  stdoutText?: string
  exitCode?: number
}): typeof spawn {
  const spawnFake = (): ReturnType<typeof spawn> => {
    const child = new EventEmitter()
    const stdout = new PassThrough()
    const stderr = new PassThrough()
    let finished = false
    const finishChild = (): void => {
      if (finished) {
        return
      }
      finished = true
      queueMicrotask(() => {
        if (options.stdoutText) {
          stdout.write(options.stdoutText)
        }
        if (options.stdoutError) {
          stdout.emit('error', createPipeError(options.stdoutError))
        }
        if (options.stderrError) {
          stderr.emit('error', createPipeError(options.stderrError))
        }
        stdout.end()
        stderr.end()
        child.emit('close', options.exitCode ?? 0, null)
      })
    }
    const stdin = new Writable({
      write(_chunk, _encoding, callback) {
        if (options.stdinError) {
          stdin.emit('error', createPipeError(options.stdinError))
        }
        callback()
        finishChild()
      },
      final(callback) {
        if (options.stdinError && !finished) {
          stdin.emit('error', createPipeError(options.stdinError))
        }
        callback()
        finishChild()
      }
    })
    Object.assign(child, {
      pid: 4242,
      stdin,
      stdout,
      stderr,
      kill: () => true,
      unref: () => undefined
    })
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test double supplies the ChildProcess streams and events used by runRecipeCommand.
    return child as unknown as ReturnType<typeof spawn>
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: spawnCommand accepts overloaded child_process.spawn; test double ignores options.
  return spawnFake as unknown as typeof spawn
}

describe('runRecipeCommand stdio error handling', () => {
  it.each<PipeErrorCode>(['EPIPE', 'ECONNRESET', 'EOF'])(
    'absorbs %s on child.stdin when a fast-exiting recipe ignores stdin and exits 0',
    async (code) => {
      const result = await runRecipeCommand({
        command: 'echo ok',
        repoPath: process.cwd(),
        context: { recipeId: 'test-recipe', repoPath: process.cwd() },
        mode: 'create',
        resultSchemaVersion: 2,
        stdin: '{"payload":true}\n',
        spawnCommand: createFakeSpawn({ stdinError: code, stdoutText: '{"ok":true}', exitCode: 0 })
      })

      expect(result).toEqual({
        stdout: '{"ok":true}',
        stderr: '',
        exitCode: 0,
        signal: null
      })
    }
  )

  it('absorbs stdin EOF without payload and stdout/stderr pipe errors without crashing', async () => {
    const result = await runRecipeCommand({
      command: 'echo ok',
      repoPath: process.cwd(),
      context: { recipeId: 'test-recipe', repoPath: process.cwd() },
      mode: 'destroy',
      resultSchemaVersion: 2,
      spawnCommand: createFakeSpawn({
        stdinError: 'EOF',
        stdoutError: 'ECONNRESET',
        stderrError: 'EPIPE',
        stdoutText: 'done',
        exitCode: 0
      })
    })

    expect(result).toEqual({
      stdout: 'done',
      stderr: '',
      exitCode: 0,
      signal: null
    })
  })
})
