import { describe, expect, it } from 'vitest'
import { localizedHostedReviewCopy } from '@/i18n/hosted-review-localized-copy'
import { authRequiredDetail, hostedReviewSignInHint } from './hosted-review-sign-in-copy'

function identityTranslate(
  _key: string,
  fallback?: string,
  vars?: Record<string, unknown>
): string {
  const text = fallback ?? ''
  if (!vars) {
    return text
  }
  return text.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(vars[name] ?? ''))
}

describe('hosted-review-sign-in-copy (R7c)', () => {
  it('instructs setting both ORCA_GITEA_TOKEN and ORCA_GITEA_API_BASE_URL for Gitea', () => {
    const copy = localizedHostedReviewCopy('gitea', identityTranslate)
    const detail = authRequiredDetail('gitea', copy, identityTranslate)
    const hint = hostedReviewSignInHint('gitea', identityTranslate)

    expect(detail).toContain('ORCA_GITEA_TOKEN')
    expect(detail).toContain('ORCA_GITEA_API_BASE_URL')
    expect(hint).toContain('ORCA_GITEA_TOKEN')
    expect(hint).toContain('ORCA_GITEA_API_BASE_URL')
  })

  it('preserves sign-in guidance for other hosted review providers', () => {
    expect(
      authRequiredDetail(
        'azure-devops',
        localizedHostedReviewCopy('azure-devops', identityTranslate),
        identityTranslate
      )
    ).toContain('ORCA_AZURE_DEVOPS_TOKEN')
    expect(hostedReviewSignInHint('azure-devops', identityTranslate)).toContain(
      'ORCA_AZURE_DEVOPS_TOKEN'
    )
    expect(hostedReviewSignInHint('github', identityTranslate)).toContain('gh auth login')
    expect(hostedReviewSignInHint('gitlab', identityTranslate)).toContain('glab auth login')
    expect(hostedReviewSignInHint('bitbucket', identityTranslate)).toContain(
      'Settings > Integrations'
    )
  })
})
