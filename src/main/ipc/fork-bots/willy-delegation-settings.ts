import type { IpcMainInvokeEvent } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import { isTrustedUIRenderer } from '../ui'
import { assistantBotId } from '../../fork-assistant/assistant-mark'
import type { WillyDelegationView } from '../../../shared/fork-assistant/willy-delegation-scope'
import { willyDelegation } from '../../fork-assistant/willy-delegation'
import { readWillyAudit } from '../../fork-assistant/willy-owner-authority'
import { recoverProviderNotices } from '../../runtime/rpc/methods/provider-reconciliation-notices'
import { WILLY_BOT_ID } from '../../fork-assistant/willy-owner-identity'

export function registerWillyDelegationSettings(
  ipc: IpcHandleRegistrar,
  runtime: OrcaRuntimeService | undefined
): void {
  ipc.handle(
    'forkBots:willyDelegation',
    async (event: IpcMainInvokeEvent, update?: unknown): Promise<WillyDelegationView | null> => {
      if (
        !runtime ||
        event.senderFrame !== event.sender.mainFrame ||
        !isTrustedUIRenderer(event.sender) ||
        assistantBotId() !== WILLY_BOT_ID
      ) {
        return null
      }
      const ledger = willyDelegation()
      if (!ledger) {
        return null
      }
      if (typeof update === 'boolean') {
        await ledger.setEnabled(update)
      } else if (typeof update === 'string') {
        await ledger.revokeByOwner(update)
      } else if (update !== undefined) {
        throw new Error('Invalid delegation setting.')
      }
      const audit = readWillyAudit()
      recoverProviderNotices(runtime, audit)
      return { enabled: ledger.enabled(), grants: ledger.list(), audit }
    }
  )
}
