import { describe, expect, it } from 'vitest'
import { pickRemoteCliEnv } from './remote-cli-env'

describe('pickRemoteCliEnv', () => {
  it('forwards SSH Rox terminal and worktree context for remote CLI calls', () => {
    expect(
      pickRemoteCliEnv({
        ROX_TERMINAL_HANDLE: 'term_ssh',
        ROX_WORKTREE_ID: 'repo::remote',
        ROX_USER_DATA_PATH: '/tmp/rox',
        PATH: '/usr/bin',
        SECRET_TOKEN: 'nope'
      })
    ).toEqual({
      ROX_TERMINAL_HANDLE: 'term_ssh',
      ROX_WORKTREE_ID: 'repo::remote',
      ROX_USER_DATA_PATH: '/tmp/rox',
      PATH: '/usr/bin'
    })
  })
})
