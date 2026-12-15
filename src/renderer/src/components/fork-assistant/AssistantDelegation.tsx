import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { WillyDelegationView } from '../../../../shared/fork-assistant/willy-delegation-scope'

export function AssistantDelegation(): React.JSX.Element | null {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [view, setView] = useState<WillyDelegationView | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    void window.api.forkBots?.willyDelegation().then(setView, () => setFailed(true))
  }, [])
  if (!view && !failed) {
    return null
  }
  const update = (change?: boolean | string): void => {
    setSaving(true)
    setFailed(false)
    void window.api.forkBots
      .willyDelegation(change)
      .then(setView, () => setFailed(true))
      .finally(() => setSaving(false))
  }
  return (
    <section className="flex flex-col gap-2 px-1">
      <h3 className="text-xs font-semibold text-muted-foreground">
        {t('fork.assistant.delegation.title', 'Task delegation')}
      </h3>
      {view ? (
        <>
          <label className="flex items-center justify-between gap-2 text-xs">
            <span>
              {t('fork.assistant.delegation.toggle', 'Allow Willy to delegate verified requests')}
            </span>
            <Switch checked={view.enabled} disabled={saving} onCheckedChange={update} />
          </label>
          {view.grants.map(({ id, recipient }) => (
            <div className="flex items-center justify-between gap-2 text-xs" key={id}>
              <code className="min-w-0 truncate">
                {recipient.kind === 'worker' ? recipient.dispatchId : recipient.messageId}
              </code>
              <Button size="sm" variant="outline" disabled={saving} onClick={() => update(id)}>
                {t('fork.assistant.delegation.revoke', 'Revoke')}
              </Button>
            </div>
          ))}
          <details className="text-xs">
            <summary className="cursor-pointer">
              {t('fork.assistant.delegation.audit', 'Verified request activity')}
            </summary>
            <ul className="my-2 flex max-h-64 flex-col gap-2 overflow-auto scrollbar-sleek">
              {view.audit.map((entry) => (
                <li key={entry.id} className="grid gap-1 border-b border-border pb-2">
                  <span>
                    {entry.command} · {entry.result} · {new Date(entry.at).toLocaleString(locale)}
                  </span>
                  <code className="break-all">{entry.request}</code>
                  <code className="break-all">
                    {entry.actor}
                    {entry.grantId ? ` / ${entry.grantId}` : ''}
                  </code>
                  {entry.actorSessionId && (
                    <code className="break-all">{entry.actorSessionId}</code>
                  )}
                  {entry.delegation && (
                    <div className="grid gap-1">
                      {entry.delegation.recipientBotId && (
                        <code className="break-all">{entry.delegation.recipientBotId}</code>
                      )}
                      {(entry.delegation.sessionId || entry.delegation.dispatchId) && (
                        <code className="break-all">
                          {[
                            entry.delegation.sessionId,
                            entry.delegation.dispatchId,
                            entry.delegation.taskId
                          ]
                            .filter(Boolean)
                            .join(' / ')}
                        </code>
                      )}
                      {entry.delegation.scopes?.length ? (
                        <span>{entry.delegation.scopes.join(', ')}</span>
                      ) : null}
                      {entry.delegation.expiresAt !== undefined && (
                        <span>
                          {t('fork.assistant.delegation.expiry', 'Expires')} ·{' '}
                          {new Date(entry.delegation.expiresAt).toLocaleString(locale)}
                        </span>
                      )}
                      {entry.delegation.enabled !== undefined && (
                        <span>
                          {entry.delegation.enabled
                            ? t('fork.assistant.delegation.on', 'Enabled')
                            : t('fork.assistant.delegation.off', 'Disabled')}
                        </span>
                      )}
                    </div>
                  )}
                  {entry.reconciliation && (
                    <div className="grid gap-1">
                      <span>
                        {entry.reconciliation.provider} · {entry.reconciliation.phase} ·{' '}
                        {entry.reconciliation.account} · {entry.reconciliation.credential}
                      </span>
                      <code className="break-all">{entry.reconciliation.flowId}</code>
                      {entry.reconciliation.actual && (
                        <span className="break-all">
                          {t('fork.assistant.delegation.providerAccount', 'Provider account')}{' '}
                          <code>{entry.reconciliation.actual}</code>
                        </span>
                      )}
                      {entry.reconciliation.connectionId && (
                        <span className="break-all">
                          {t('fork.assistant.delegation.providerConnection', 'Connection record')}{' '}
                          <code>{entry.reconciliation.connectionId}</code>
                        </span>
                      )}
                      {entry.reconciliation.intended && (
                        <span className="break-all">
                          {t(
                            'fork.assistant.delegation.nominatedAccountFingerprint',
                            'Nominated account fingerprint'
                          )}{' '}
                          <code>{entry.reconciliation.intended}</code>
                        </span>
                      )}
                      {entry.reconciliation.lastKnownCredential && (
                        <span>
                          {t(
                            'fork.assistant.delegation.lastKnownCredential',
                            'Last observed credential state'
                          )}{' '}
                          {entry.reconciliation.lastKnownCredential}
                        </span>
                      )}
                      {entry.reconciliation.installationTarget && (
                        <span>
                          {t(
                            'fork.assistant.delegation.unverifiedInstallationTarget',
                            'The provider did not confirm the installation target.'
                          )}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <Button size="sm" variant="outline" disabled={saving} onClick={() => update()}>
              {t('fork.assistant.delegation.refresh', 'Refresh activity')}
            </Button>
          </details>
        </>
      ) : null}
      {failed ? (
        <p role="alert" className="text-xs text-destructive">
          {t('fork.assistant.delegation.error', 'Could not read or update delegation.')}
        </p>
      ) : null}
    </section>
  )
}
