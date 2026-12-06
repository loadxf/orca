// Accounts › a Claude or Codex account › Rename, as the desktop's rename: a name shown in place of the
// sign-in email on the computer that keeps the account. Empty clears it back to the email.
import { useState } from 'react'
import { WifiOff } from 'lucide-react-native'
import * as z from 'zod'
import { BottomDrawer } from '../components/bottom-drawer/BottomDrawer'
import { TextInputSheetContent } from '../components/sheets/TextInputModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { bindDeferredRpcOperation, defineRpcOperation } from '../transport/rpc/rpc-operation'
import { rpcResultVariant } from '../transport/rpc/rpc-operation-result-reader'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import type { ProviderKey } from './usage/usage-selectors'

const renameClaude = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'accounts.rename-claude',
    method: 'accounts.renameClaude',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('claude-account-renamed', z.unknown())
  })
)

const renameCodex = bindDeferredRpcOperation(
  defineRpcOperation({
    name: 'accounts.rename-codex',
    method: 'accounts.renameCodex',
    acceptance: 'require-result-or-throw-message',
    barrier: 'after-caller-barrier',
    read: rpcResultVariant('codex-account-renamed', z.unknown())
  })
)

type RenameTarget = {
  provider: ProviderKey
  account: { id: string; email: string; displayName?: string }
}

export function useAccountRename(args: {
  client: RpcClient | null
  connected: boolean
  /** Reads the accounts again once a rename lands. */
  onRenamed: () => void
}) {
  const t = useMobileTranslation()
  const [target, setTarget] = useState<RenameTarget | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const [value, setValue] = useState('')
  const close = () => {
    setTarget(null)
    setError(undefined)
  }
  const open = (next: RenameTarget) => {
    setValue(next.account.displayName ?? '')
    setError(undefined)
    setTarget(next)
  }
  const submit = async (name: string) => {
    const { client } = args
    if (!client || !target || !args.connected) {
      return
    }
    const params = { accountId: target.account.id, displayName: name.trim() || null }
    setBusy(true)
    setError(undefined)
    try {
      const operation = target.provider === 'claude' ? renameClaude : renameCodex
      operation.interpret(await operation.request(client, params, { failWhenDisconnected: true }))
      close()
      args.onRenamed()
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message
          ? failure.message
          : t('accounts.screen.renameFailed', 'Couldn’t rename the account. Try again.')
      )
    } finally {
      setBusy(false)
    }
  }
  return {
    /** Opens the rename sheet for one account; null while the computer can't take it. */
    start: args.connected ? open : null,
    modal: (
      <BottomDrawer visible={target !== null} onClose={close}>
        <TextInputSheetContent
          value={value}
          onChangeText={setValue}
          title={t('accounts.screen.renameTitle', 'Rename account')}
          message={t(
            'accounts.screen.renameMessage',
            'Shown in place of {{email}}. Leave empty to show the email.',
            { email: target?.account.email ?? '' }
          )}
          placeholder={target?.account.email}
          allowEmpty
          selectTextOnFocus
          busy={busy}
          error={error}
          // An open sheet stays editable offline; Save waits for the computer and says so.
          submitBlocked={!args.connected}
          notice={
            args.connected
              ? null
              : {
                  icon: WifiOff,
                  text: t(
                    'accounts.screen.renameOffline',
                    'The computer is offline. Save once it’s back.'
                  )
                }
          }
          onSubmit={(name) => void submit(name)}
          onCancel={close}
        />
      </BottomDrawer>
    )
  }
}
