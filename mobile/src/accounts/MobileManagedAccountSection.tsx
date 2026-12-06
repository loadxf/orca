// Accounts › Claude or Codex: the system default, each saved account with its usage (tap to switch,
// long-press to rename), Add account, and Codex's reset credit.
import { ActivityIndicator, View } from 'react-native'
import { ClaudeIcon, OpenAIIcon } from '../components/icons/AgentIcons'
import { ListGroup, ListRow, SectionHeader } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import type { ConnectionState } from '../transport/connection/connection-state'
import { getProviderDisplayName } from '../../../src/shared/agent-usage/display/usage-provider-windows'
import {
  getManagedAccountInlineLabel,
  getManagedAccountPrimaryLabel
} from '../../../src/shared/agent-accounts/managed-account-display-names'
import {
  getCodexAccountDisplayDetail,
  getCodexAccountDisplayLabel
} from '../../../src/shared/agent-accounts/codex-account-display-label'
import type { AccountsSnapshot } from './accounts-snapshot'
import { ProviderUsageWindows } from './ProviderUsageWindows'
import {
  type ProviderKey,
  getAccountUsageReadings,
  getActiveProviderRateLimits,
  getInactiveProviderUsage,
  getSystemDefaultProviderUsage,
  hasActiveProviderUsage
} from './usage/usage-selectors'
import {
  getActiveCodexAccountIdForRateLimitTarget,
  getCodexResetCreditSummary
} from './usage/codex-reset-credit'
import { CodexResetCreditAction } from './usage/CodexResetCreditAction'
import { UsageStatusNote } from './usage/UsageStatusNote'
import type { useAccountsScreenSignIn } from './sign-in/use-accounts-screen-sign-in'
import type { useAccountRename } from './use-account-rename'

export function ManagedAccountSection({
  provider,
  snapshot,
  now,
  busyAccountId,
  resettingCodex,
  live,
  connState,
  codexReset,
  signIn,
  rename,
  selectAccount
}: {
  provider: ProviderKey
  snapshot: AccountsSnapshot | null
  now: number
  busyAccountId: string | null
  resettingCodex: boolean
  live: boolean
  connState: ConnectionState
  codexReset: {
    supported: boolean
    resetScope: unknown
    scopeLabel: string | null
    confirmReset: () => void
  }
  signIn: ReturnType<typeof useAccountsScreenSignIn>
  rename: ReturnType<typeof useAccountRename>['start']
  selectAccount: (provider: ProviderKey, accountId: string | null) => Promise<void>
}) {
  const colors = useMobileColors()
  const t = useMobileTranslation()
  if (!snapshot) {
    return null
  }
  const state = provider === 'claude' ? snapshot.claude : snapshot.codex
  const activeAccountId =
    provider === 'codex' && snapshot.codex.activeAccountIdsByRuntime
      ? getActiveCodexAccountIdForRateLimitTarget(snapshot)
      : state.activeAccountId
  const activeUsage = getActiveProviderRateLimits(snapshot, provider)
  const readingFor = getAccountUsageReadings(snapshot, provider)
  const sysUsage = getSystemDefaultProviderUsage(snapshot, provider, activeAccountId, readingFor)
  const activeAcct = state.accounts.find((a) => a.id === activeAccountId) ?? null
  const sel = activeAcct ? readingFor(activeAcct) : sysUsage.limits
  const resetCredit = provider === 'codex' ? getCodexResetCreditSummary(sel, now, t) : null
  const Icon = provider === 'claude' ? ClaudeIcon : OpenAIIcon
  // Stored rows may name a selection or Codex target the desktop has since changed.
  const switchBlocked = busyAccountId !== null || resettingCodex || !live
  const spinner = <ActivityIndicator size="small" color={colors.textSecondary} />
  return (
    <View>
      <SectionHeader
        title={getProviderDisplayName(provider)}
        icon={<Icon size={14} />}
        first={provider === 'claude'}
      />
      <ListGroup>
        {/* A blocked row drops its press instead of dimming, so the picked one keeps full contrast. */}
        <ListRow
          key="default"
          title={t('accounts.screen.default', 'System default')}
          subtitle={t('accounts.screen.agentLogin', "Use the agent's own login")}
          detail={
            hasActiveProviderUsage(sysUsage.limits) ? (
              <ProviderUsageWindows
                limits={sysUsage.limits}
                now={now}
                isFetching={sysUsage.isFetching}
                showEmptyWindows
              />
            ) : undefined
          }
          accessory={busyAccountId === `${provider}:default` ? spinner : undefined}
          selected={activeAccountId === null}
          onPress={switchBlocked ? undefined : () => void selectAccount(provider, null)}
        />
        {state.accounts.map((account) => {
          const isActive = activeAccountId === account.id
          const inactiveEntry = !isActive
            ? getInactiveProviderUsage(snapshot, provider, account.id)
            : null
          const usage = readingFor(account)
          const isFetching =
            (isActive && activeUsage?.status === 'fetching') ||
            (!isActive && inactiveEntry?.isFetching === true)
          const title = getManagedAccountPrimaryLabel(account)
          // Codex logins can share an email across workspaces; desktop tells them apart the same way.
          const detail =
            provider === 'codex' ? getCodexAccountDisplayDetail(account, state.accounts) : null
          const signedOutRow = signIn.rowFor(provider, account, activeAccountId, snapshot)
          const { signedOut, offerSignIn } = signedOutRow
          return (
            <ListRow
              key={account.id}
              title={title}
              titleEllipsis="email"
              subtitle={
                [title === account.email ? null : account.email, detail, signedOutRow.note]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              {...signedOutRow.props}
              accessibilityLabel={signedOutRow.label(
                provider === 'codex'
                  ? getCodexAccountDisplayLabel(account, state.accounts)
                  : getManagedAccountInlineLabel(account)
              )}
              // A signed-out account has no usage to show until it signs in again.
              detail={
                signedOut ? undefined : (
                  <>
                    <ProviderUsageWindows
                      limits={usage}
                      now={now}
                      isFetching={isFetching}
                      showEmptyWindows
                    />
                    {usage ? <UsageStatusNote limits={usage} /> : null}
                  </>
                )
              }
              accessory={busyAccountId === account.id ? spinner : undefined}
              selected={isActive}
              onPress={
                offerSignIn
                  ? () => signIn.start({ provider, accountId: account.id })
                  : switchBlocked || isActive || signedOut
                    ? undefined
                    : () => void selectAccount(provider, account.id)
              }
              onLongPress={rename ? () => rename({ provider, account }) : undefined}
              accessibilityActions={
                rename
                  ? [{ name: 'rename', label: t('accounts.screen.rename', 'Rename') }]
                  : undefined
              }
              onAccessibilityAction={
                rename
                  ? (event) => {
                      if (event.nativeEvent.actionName === 'rename') {
                        rename({ provider, account })
                      }
                    }
                  : undefined
              }
            />
          )
        })}
        {signIn.addRow(provider, state.accounts)}
        {resetCredit &&
        codexReset.supported &&
        codexReset.resetScope &&
        connState === 'connected' ? (
          <CodexResetCreditAction
            key="codex-reset"
            summary={resetCredit}
            scopeLabel={codexReset.scopeLabel}
            busy={resettingCodex}
            disabled={resettingCodex || busyAccountId !== null || connState !== 'connected'}
            onPress={codexReset.confirmReset}
          />
        ) : null}
      </ListGroup>
    </View>
  )
}
