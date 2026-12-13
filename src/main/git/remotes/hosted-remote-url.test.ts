import { describe, expect, it } from 'vitest'
import { buildHostedRemoteCommitUrl, buildHostedRemoteFileUrl } from './hosted-remote-url'

describe('buildHostedRemoteFileUrl branch encoding (C30)', () => {
  it('preserves slash separators in branch names across GitHub, GitLab, and Bitbucket', () => {
    expect(
      buildHostedRemoteFileUrl(
        'https://github.com/acme/app.git',
        'src/index.ts',
        'feature/auth',
        10
      )
    ).toBe('https://github.com/acme/app/blob/feature/auth/src/index.ts#L10')

    expect(
      buildHostedRemoteFileUrl(
        'https://gitlab.com/acme/sub/app.git',
        'src/index.ts',
        'user/fix/login',
        10,
        20
      )
    ).toBe('https://gitlab.com/acme/sub/app/-/blob/user/fix/login/src/index.ts#L10-20')

    expect(
      buildHostedRemoteFileUrl(
        'https://bitbucket.org/acme/app.git',
        'src/index.ts',
        'feature/auth',
        10,
        20
      )
    ).toBe('https://bitbucket.org/acme/app/src/feature/auth/src/index.ts#index.ts-10:20')
  })

  it('percent-encodes special characters within each branch segment while preserving commit SHAs and fragments', () => {
    expect(
      buildHostedRemoteFileUrl(
        'git@github.com:acme/app.git',
        'src\\nested file.ts',
        'user/fix #1?a=b%20+c',
        10,
        20
      )
    ).toBe(
      'https://github.com/acme/app/blob/user/fix%20%231%3Fa%3Db%2520%2Bc/src/nested%20file.ts#L10-L20'
    )

    expect(
      buildHostedRemoteFileUrl(
        'https://github.com/acme/app.git',
        'src/index.ts',
        'abc1234deadbeef',
        42
      )
    ).toBe('https://github.com/acme/app/blob/abc1234deadbeef/src/index.ts#L42')

    expect(buildHostedRemoteCommitUrl('https://gitlab.com/acme/app.git', 'abc1234')).toBe(
      'https://gitlab.com/acme/app/-/commit/abc1234'
    )
  })
})
