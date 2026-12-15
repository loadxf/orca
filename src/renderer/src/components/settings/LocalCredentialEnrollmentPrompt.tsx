import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  LocalCredentialPrompt,
  LocalCredentialReply
} from '../../../../shared/agent-accounts/local-enrollment-prompt'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const names = { linear: 'Linear', jira: 'Jira Cloud', bitbucket: 'Bitbucket Cloud' }

export function LocalCredentialEnrollmentPrompt(): React.JSX.Element | null {
  const { t } = useTranslation()
  const [prompt, setPrompt] = useState<LocalCredentialPrompt | null>(null)
  useEffect(() => {
    const offPrompt = window.api.ui.onLocalCredentialPrompt?.(setPrompt)
    const offDismiss = window.api.ui.onDismissLocalCredentialPrompt?.((id) =>
      setPrompt((current) => (current?.promptId === id ? null : current))
    )
    return () => {
      offPrompt?.()
      offDismiss?.()
    }
  }, [])
  if (!prompt) {
    return null
  }
  const { provider, requestId, actorName, site } = prompt
  function answer(credentials: LocalCredentialReply['credentials']): void {
    window.api.ui.replyLocalCredentialPrompt?.({ requestId, credentials })
    setPrompt(null)
  }
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!event.nativeEvent.isTrusted) {
      return
    }
    const form = new FormData(event.currentTarget)
    const token = form.get('token')
    const email = form.get('email')
    const siteValue = form.get('site')
    if (typeof token === 'string' && token.trim()) {
      event.currentTarget.reset()
      answer({
        token,
        ...(typeof email === 'string' ? { email } : {}),
        ...(typeof siteValue === 'string' ? { site: siteValue.trim() } : {})
      })
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          answer(null)
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('fork.localEnrollment.title', 'Connect {{provider}}', { provider: names[provider] })}
          </DialogTitle>
          <DialogDescription>
            {t(
              'fork.localEnrollment.description',
              'The Orca bot {{actorName}} started this connection. Enter your provider credentials here on this computer.',
              { actorName }
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" autoComplete="off">
          {provider === 'jira' ? (
            <div className="space-y-2">
              <Label htmlFor="local-enrollment-site">
                {t('fork.localEnrollment.jiraSite', 'Jira Cloud site')}
              </Label>
              <Input
                id="local-enrollment-site"
                name="site"
                type="url"
                placeholder={t(
                  'fork.localEnrollment.jiraPlaceholder',
                  'https://team.atlassian.net'
                )}
                defaultValue={site}
                readOnly={site !== undefined}
                required
              />
            </div>
          ) : null}
          {provider !== 'linear' ? (
            <div className="space-y-2">
              <Label htmlFor="local-enrollment-email">
                {t('fork.localEnrollment.email', 'Account email')}
              </Label>
              <Input
                id="local-enrollment-email"
                name="email"
                type="email"
                maxLength={320}
                required
              />
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="local-enrollment-token">
              {provider === 'linear'
                ? t('fork.localEnrollment.apiKey', 'API key')
                : t('fork.localEnrollment.apiToken', 'API token')}
            </Label>
            <Input
              id="local-enrollment-token"
              name="token"
              type="password"
              maxLength={16_384}
              autoComplete="off"
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => answer(null)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="submit">{t('fork.localEnrollment.connect', 'Connect')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
