import { describe, expect, it } from 'vitest'
import {
  canCleanupUnregisteredRoxWorktreeDirectory,
  isWorktreePathMissing,
  stripRoxProvenanceMetaUpdates
} from './worktree-removal-safety'

describe('isWorktreePathMissing', () => {
  it('recognizes missing-path errors from local and remote stat providers', async () => {
    await expect(
      isWorktreePathMissing('/missing', async () => {
        throw Object.assign(new Error('missing'), { code: 'ENOENT' })
      })
    ).resolves.toBe(true)

    await expect(
      isWorktreePathMissing('/missing', () => Promise.reject({ code: 'ENOTDIR' }))
    ).resolves.toBe(true)
  })

  it('does not classify existing paths or unrelated stat failures as missing', async () => {
    await expect(isWorktreePathMissing('/exists', async () => ({}))).resolves.toBe(false)

    await expect(
      isWorktreePathMissing('/unknown', async () => {
        throw new Error('permission denied')
      })
    ).resolves.toBe(false)
  })
})

describe('canCleanupUnregisteredRoxWorktreeDirectory', () => {
  it('does not treat roxCreatedAt alone as cleanup authority', () => {
    expect(
      canCleanupUnregisteredRoxWorktreeDirectory({
        meta: { roxCreatedAt: Date.now() },
        worktreePath: '/outside/orphan',
        repo: { path: '/repo' },
        knownRoxLayouts: []
      })
    ).toBe(false)
    expect(
      canCleanupUnregisteredRoxWorktreeDirectory({
        meta: {
          roxCreatedAt: Date.now(),
          roxCreationSource: 'runtime'
        },
        worktreePath: '/outside/orphan',
        repo: { path: '/repo' },
        knownRoxLayouts: []
      })
    ).toBe(true)
  })

  it('accepts legacy Rox-created metadata before explicit provenance existed', () => {
    expect(
      canCleanupUnregisteredRoxWorktreeDirectory({
        meta: { createdAt: Date.now() },
        worktreePath: '/outside/orphan',
        repo: { path: '/repo' },
        knownRoxLayouts: []
      })
    ).toBe(true)
  })

  it('accepts legacy repo-nested Rox workspace paths without metadata provenance', () => {
    expect(
      canCleanupUnregisteredRoxWorktreeDirectory({
        meta: undefined,
        worktreePath: '/rox/workspaces/app/legacy-orphan',
        repo: { path: '/repos/app' },
        knownRoxLayouts: [{ path: '/rox/workspaces', nestWorkspaces: true }]
      })
    ).toBe(true)
  })

  it('does not trust flat workspace-root paths without legacy metadata', () => {
    expect(
      canCleanupUnregisteredRoxWorktreeDirectory({
        meta: undefined,
        worktreePath: '/rox/workspaces/legacy-orphan',
        repo: { path: '/repos/app' },
        knownRoxLayouts: [{ path: '/rox/workspaces', nestWorkspaces: false }]
      })
    ).toBe(false)
  })
})

describe('stripRoxProvenanceMetaUpdates', () => {
  it('removes Rox-owned provenance fields from user metadata updates', () => {
    expect(
      stripRoxProvenanceMetaUpdates({
        comment: 'keep me',
        roxCreatedAt: 123,
        roxCreationSource: 'desktop',
        roxCreationWorkspaceLayout: { path: '/workspace', nestWorkspaces: false },
        automationProvenance: {
          kind: 'created-by-automation',
          automationId: 'automation-1',
          automationNameSnapshot: 'Nightly review',
          automationRunId: 'run-1',
          automationRunTitleSnapshot: 'Nightly review run',
          createdAt: 123,
          executionTargetType: 'local',
          executionTargetId: 'local',
          projectId: 'repo-1'
        }
      })
    ).toEqual({ comment: 'keep me' })
  })
})
