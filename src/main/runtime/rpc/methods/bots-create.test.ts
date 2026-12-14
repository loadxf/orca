import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import type { BotCreateParams } from '../../../../shared/rpc-contract/bots-params'
import { assertForkBotChatLaunchFenceable } from '../../../fork-bots/fork-fenceable-agents'
import { readBotMemorySharing, setBotMemorySharing } from '../../../fork-bots/fork-memory-sharing'
import {
  flushActiveForkStore,
  getActiveForkStore,
  loadActiveForkStore
} from '../../../fork-store/fork-store'
import { getOrcaProfileDirectory } from '../../../orca-profiles/profile-storage-paths'
import {
  closeTestStores,
  createStore,
  testState
} from '../../../persistence/persistence-test-harness'
import { OrcaRuntimeService } from '../../orca-runtime'
import { RpcDispatcher } from '../dispatcher'
import { BOT_CREATE_METHOD } from './bots-create'

it('rejects an unfenceable offer before accepting it, while direct creation respects the selected agent', async () => {
  testState.dir = await mkdtemp(join(tmpdir(), 'orca-bot-offer-'))
  try {
    const store = createStore()
    await mkdir(getOrcaProfileDirectory('test'), { recursive: true })
    await loadActiveForkStore('test')
    const fork = getActiveForkStore()
    const runtime = new OrcaRuntimeService(store)
    const dispatcher = new RpcDispatcher({ runtime, methods: [BOT_CREATE_METHOD] })
    // The takeover path uses the same creation logic and starts its first turn only after handover.
    const create = (params: BotCreateParams) =>
      dispatcher.dispatch(
        {
          id: 'create',
          authToken: 'local',
          method: 'bots.create',
          params: { ...params, takingOver: true }
        },
        { caller: { kind: 'desktop' } }
      )

    for (const agent of ['codex', 'antigravity'] as const) {
      expect(await create({ name: agent, agent })).toMatchObject({
        ok: true,
        result: { bot: { agent } }
      })
    }
    const [proposer] = store.getBots()
    expect(proposer.agent).toBe('codex')
    const owner = { botId: proposer.id, agent: false }
    expect(() => assertForkBotChatLaunchFenceable(owner, 'codex', false)).not.toThrow()
    setBotMemorySharing(
      fork,
      store,
      { kind: 'owner' },
      { botId: proposer.id, mode: 'none', bots: [], projects: [] }
    )
    expect(() => assertForkBotChatLaunchFenceable(owner, 'codex', false)).toThrow(
      'fork_agent_not_fenceable'
    )

    const fromOffer = { botId: proposer.id, offerId: 'offer' }
    for (const agent of ['codex', 'antigravity'] as const) {
      expect(await create({ name: 'Offered', fromOffer, agent })).toMatchObject({
        ok: false,
        error: { code: 'invalid_argument' }
      })
    }
    expect(store.getBots().map(({ name }) => name)).toEqual(['codex', 'antigravity'])
    expect(store.getFolderWorkspaces()).toHaveLength(2)

    expect(await create({ name: 'Offered', fromOffer, agent: 'claude' })).toMatchObject({
      ok: true,
      result: { bot: { agent: 'claude' } }
    })
    const offered = store.getBots().find(({ name }) => name === 'Offered')!
    expect(readBotMemorySharing(fork, offered.id).mode).toBe('none')
    expect(() =>
      assertForkBotChatLaunchFenceable({ botId: offered.id, agent: false }, 'claude', false)
    ).not.toThrow()
    expect(await create({ name: 'Offered', fromOffer, agent: 'codex' })).toMatchObject({
      ok: true,
      result: { bot: { id: offered.id, agent: 'claude' } }
    })
    expect(
      await create({ name: 'Defaulted', fromOffer: { ...fromOffer, offerId: 'default' } })
    ).toMatchObject({
      ok: true,
      result: { bot: { agent: 'claude' } }
    })
  } finally {
    await flushActiveForkStore()
    await closeTestStores()
    await rm(testState.dir, { recursive: true, force: true })
  }
})
