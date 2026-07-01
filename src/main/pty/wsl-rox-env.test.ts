import { describe, expect, it } from 'vitest'
import { addRoxWslInteropEnv } from './wsl-rox-env'

describe('addRoxWslInteropEnv', () => {
  it('marks the Rox terminal handle for Windows to WSL env import', () => {
    const env: Record<string, string> = { ROX_TERMINAL_HANDLE: 'term_wsl' }

    addRoxWslInteropEnv(env)

    expect(env.WSLENV).toBe('ROX_TERMINAL_HANDLE/u')
  })

  it('preserves existing WSLENV entries and does not duplicate the handle entry', () => {
    const env: Record<string, string> = {
      WSLENV: 'FOO/u:ROX_TERMINAL_HANDLE/u:BAR/p'
    }

    addRoxWslInteropEnv(env)

    expect(env.WSLENV).toBe('FOO/u:ROX_TERMINAL_HANDLE/u:BAR/p')
  })

  it('marks OMP status and hook env for Windows to WSL import', () => {
    const env: Record<string, string> = {
      ROX_TERMINAL_HANDLE: 'term_wsl',
      ROX_OMP_STATUS_EXTENSION: 'C:\\Users\\jin\\.omp\\agent\\extensions\\rox-agent-status.ts',
      ROX_PANE_KEY: 'tab-1:leaf-1',
      ROX_TAB_ID: 'tab-1',
      ROX_WORKTREE_ID: 'repo::\\\\wsl.localhost\\Ubuntu\\home\\jin\\repo',
      ROX_AGENT_HOOK_PORT: '4567',
      ROX_AGENT_HOOK_TOKEN: 'token',
      ROX_AGENT_HOOK_ENV: 'dev',
      ROX_AGENT_HOOK_VERSION: '1'
    }

    addRoxWslInteropEnv(env)

    expect(env.WSLENV).toContain('ROX_TERMINAL_HANDLE/u')
    expect(env.WSLENV).toContain('ROX_OMP_STATUS_EXTENSION/p')
    expect(env.WSLENV).toContain('ROX_PANE_KEY/u')
    expect(env.WSLENV).toContain('ROX_TAB_ID/u')
    expect(env.WSLENV).toContain('ROX_WORKTREE_ID/u')
    expect(env.WSLENV).toContain('ROX_AGENT_HOOK_PORT/u')
    expect(env.WSLENV).toContain('ROX_AGENT_HOOK_TOKEN/u')
    expect(env.WSLENV).toContain('ROX_AGENT_HOOK_ENV/u')
    expect(env.WSLENV).toContain('ROX_AGENT_HOOK_VERSION/u')
  })
})
