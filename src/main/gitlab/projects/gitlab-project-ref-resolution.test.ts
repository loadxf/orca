import { beforeEach, describe, expect, it, vi } from 'vitest'
import type * as GlabExecFileModule from '../../git/command-runner/hosted-cli/glab-exec-file'

vi.mock('../../git/command-runner/hosted-cli/glab-exec-file', async (importOriginal) => {
  const actual = await importOriginal<typeof GlabExecFileModule>()
  return {
    ...actual,
    glabExecFileAsync: vi.fn(async () => ({ stdout: '{}', stderr: '' }))
  }
})

import {
  glabExecFileAsync,
  redirectPortedHostnameToEnv
} from '../../git/command-runner/hosted-cli/glab-exec-file'
import { updateIssue } from '../issues/issue-update'
import { glabHostnameArgs } from './gitlab-project-ref-resolution'

describe('glabHostnameArgs local repository host targeting (C27)', () => {
  beforeEach(() => {
    vi.mocked(glabExecFileAsync).mockClear()
  })

  it('passes --hostname for local repositories as well as SSH repositories when host is present', () => {
    expect(glabHostnameArgs({ host: 'gitlab.corp.example:8443' }, null)).toEqual([
      '--hostname',
      'gitlab.corp.example:8443'
    ])
    expect(glabHostnameArgs({ host: 'gitlab.corp.example' })).toEqual([
      '--hostname',
      'gitlab.corp.example'
    ])
    expect(glabHostnameArgs({ host: 'gitlab.corp.example' }, 'ssh-1')).toEqual([
      '--hostname',
      'gitlab.corp.example'
    ])
    expect(glabHostnameArgs(null, null)).toEqual([])
    expect(glabHostnameArgs({ host: '' }, 'ssh-1')).toEqual([])
  })

  it('targets the same host for body PUT and title update in local updateIssue and routes ported hosts via GITLAB_HOST', async () => {
    const projectRef = { host: 'gitlab.corp.example:8443', path: 'group/proj' }

    const result = await updateIssue(
      '/local/repo',
      42,
      { title: 'Updated', body: 'New body' },
      undefined,
      null,
      projectRef
    )

    expect(result).toEqual({ ok: true })
    expect(vi.mocked(glabExecFileAsync)).toHaveBeenCalledTimes(2)

    const [bodyCall, titleCall] = vi.mocked(glabExecFileAsync).mock.calls
    expect(bodyCall?.[0]).toEqual([
      'api',
      '--hostname',
      'gitlab.corp.example:8443',
      '-X',
      'PUT',
      'projects/group%2Fproj/issues/42',
      '-f',
      'description=New body'
    ])
    expect(titleCall?.[1]?.env?.GITLAB_HOST).toBe('gitlab.corp.example:8443')

    // Verify ported --hostname flows cleanly through redirectPortedHostnameToEnv into GITLAB_HOST.
    const redirected = redirectPortedHostnameToEnv(bodyCall![0], bodyCall![1] ?? {})
    expect(redirected.args).not.toContain('--hostname')
    expect(redirected.options.env?.GITLAB_HOST).toBe('gitlab.corp.example:8443')
  })
})
