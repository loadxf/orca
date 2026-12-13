import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { storageGetResult } from '../../../shared/plugins/workers/plugin-host-api-storage-schemas'
import { PluginKvStore } from './plugin-storage-store'

const roots: string[] = []

async function tempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'orca-plugin-kv-'))
  roots.push(root)
  return root
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

describe('PluginKvStore', () => {
  it.each([
    'toString',
    'valueOf',
    'hasOwnProperty',
    'toLocaleString',
    'isPrototypeOf',
    'propertyIsEnumerable'
  ])(
    'returns undefined for unset Object.prototype key %s and satisfies storageGetResult',
    async (key) => {
      const root = await tempRoot()
      const store = new PluginKvStore(root, 'acme.demo', 'storage.json')

      expect(store.get(key)).toBeUndefined()
      expect(storageGetResult.safeParse({ value: store.get(key) ?? null }).success).toBe(true)
    }
  )

  it('preserves own values including Object.prototype key names and falsy JSON values', async () => {
    const root = await tempRoot()
    const store = new PluginKvStore(root, 'acme.demo', 'storage.json')

    expect(store.set('toString', 'custom-value')).toEqual({ ok: true })
    expect(store.set('nullVal', null)).toEqual({ ok: true })
    expect(store.set('falseVal', false)).toEqual({ ok: true })
    expect(store.set('zeroVal', 0)).toEqual({ ok: true })
    expect(store.set('emptyStr', '')).toEqual({ ok: true })

    expect(store.get('toString')).toBe('custom-value')
    expect(store.get('nullVal')).toBeNull()
    expect(store.get('falseVal')).toBe(false)
    expect(store.get('zeroVal')).toBe(0)
    expect(store.get('emptyStr')).toBe('')
    expect(store.keys().sort()).toEqual(['emptyStr', 'falseVal', 'nullVal', 'toString', 'zeroVal'])

    store.delete('toString')
    expect(store.get('toString')).toBeUndefined()
    expect(store.get('valueOf')).toBeUndefined()
    expect(store.getAll()).toEqual({
      nullVal: null,
      falseVal: false,
      zeroVal: 0,
      emptyStr: ''
    })
  })
})
