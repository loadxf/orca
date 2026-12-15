import { forkCallerOf } from '../../../fork-bots/fork-caller'
import {
  willyAuthority,
  willyDeferredBusinessCompletion
} from '../../../fork-assistant/willy-owner-authority'
import {
  assertWillyBusinessEffectCurrent,
  currentWillyBusinessEffect,
  runWithWillyBusinessEffect
} from '../../../fork-assistant/willy-effect-context'
import { isLocalOwnerWindow } from '../../../fork-assistant/willy-owner-identity'
import type { ComposioBots } from '../../../composio/composio-bots'
import { defineMethod, type RpcContext } from '../core'
import {
  ComposioBot,
  ComposioKeyDeclined
} from '../../../../shared/rpc-contract/bots-composio-params'
import type { ComposioSetup } from '../../../composio/composio-setup'
import { ownerBusinessOnly } from './bots-caller-gates'

type Pending = {
  promptId: string
  check: () => void
  save: (status: 'succeeded' | 'failed' | 'declined') => Promise<void>
  cancel: () => void
}
const pending = new WeakMap<RpcContext['runtime'], Map<string, Pending>>()
const method = 'bots.composio.add'
const CREDENTIAL_WAIT_MS = 30 * 60_000

async function waitForComposioCredential(
  context: RpcContext,
  botId: string,
  promptId: string
): Promise<void> {
  const caller = forkCallerOf(context)
  const admission = willyAuthority(caller, method)
  const save = willyDeferredBusinessCompletion(caller, method)
  if (!admission || !save) {
    throw new Error('A verified request is required to wait for this credential.')
  }
  const tasks = pending.get(context.runtime) ?? new Map<string, Pending>()
  pending.set(context.runtime, tasks)
  const interrupted = tasks.get(botId)
  interrupted?.cancel()
  const expire = () => {
    task.cancel()
    void task.save('failed').catch(() => {
      console.warn('[bots] Could not save the verified Composio tool outcome.', { botId })
    })
  }
  const timer = setTimeout(expire, CREDENTIAL_WAIT_MS)
  timer.unref?.()
  const task: Pending = {
    promptId,
    save,
    cancel: () => {
      if (tasks.get(botId) === task) {
        tasks.delete(botId)
      }
      clearTimeout(timer)
      admission.grantRevocation?.removeEventListener('abort', expire)
    },
    check: () => {
      if (!willyAuthority(caller, method)) {
        throw new Error('The verified request for the Composio tool has ended.')
      }
    }
  }
  tasks.set(botId, task)
  admission.grantRevocation?.addEventListener('abort', expire, { once: true })
  await interrupted?.save('failed')
}

export async function finishComposioCredential(
  context: RpcContext,
  botId: string,
  bots: ComposioBots,
  promptId: string | undefined,
  decline = false
): Promise<void> {
  if (!isLocalOwnerWindow(context) && !decline) {
    return
  }
  const tasks = pending.get(context.runtime)
  const task = tasks?.get(botId)
  if (!task || task.promptId !== promptId) {
    return
  }
  task.cancel()
  if (decline) {
    await task.save('declined')
    return
  }
  let added = false
  try {
    task.check()
    await runWithWillyBusinessEffect(task.check, () => bots.ensureTool(botId))
    added = true
  } catch {
    console.warn('[bots] The saved Composio credential did not complete the pending tool setup.', {
      botId
    })
  } finally {
    await task.save(added ? 'succeeded' : 'failed')
  }
}

export function composioAddMethod(
  composio: (context: RpcContext, botId: string) => ComposioBots,
  setup: (context: RpcContext) => Pick<ComposioSetup, 'card'>
) {
  return defineMethod({
    name: 'bots.composio.add',
    permission: 'workspace',
    params: ComposioBot,
    handler: async ({ botId }, context) => {
      const bots = composio(context, botId)
      if (currentWillyBusinessEffect() && (await bots.keyState()) !== 'ok') {
        assertWillyBusinessEffectCurrent()
        const { card, message } = await setup(context).card(botId)
        assertWillyBusinessEffectCurrent()
        if (!card?.promptId) {
          throw new Error('The Composio credential prompt changed.')
        }
        await waitForComposioCredential(context, botId, card.promptId)
        return { added: false, state: 'pending', message, promptId: card.promptId }
      }
      await bots.ensureTool(botId)
      return { added: true }
    }
  })
}

export function composioDeclineKeyMethod(
  composio: (context: RpcContext, botId: string) => ComposioBots,
  resolveSetup: (context: RpcContext) => Pick<ComposioSetup, 'credentialPrompt' | 'keyDeclined'>
) {
  return defineMethod({
    name: 'bots.composio.declineKey',
    permission: 'workspace',
    params: ComposioKeyDeclined,
    handler: async ({ botId, promptId }, context) => {
      ownerBusinessOnly(
        context,
        'bots.composio.declineKey',
        'Only your owner answers setup cards, in Orca.'
      )
      const bots = composio(context, botId)
      const setup = resolveSetup(context)
      const prompt = setup.credentialPrompt(botId)
      await setup.keyDeclined(botId, currentWillyBusinessEffect(), promptId)
      if (!promptId || promptId === prompt) {
        await finishComposioCredential(context, botId, bots, prompt, true)
      }
      return { declined: true }
    }
  })
}
