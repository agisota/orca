import { describe, expect, it } from 'vitest'
import {
  NEW_WORKSPACE_PROJECT_OPTION_QUERY_MAX_BYTES,
  buildNewWorkspaceFolderSourceOptions,
  buildNewWorkspaceProjectOptions,
  getRepoIdFromNewWorkspaceFolderSourceOptionId,
  isNewWorkspaceProjectOptionQueryTooLarge,
  searchNewWorkspaceProjectOptions,
  type NewWorkspaceProjectOption
} from './new-workspace-project-options'
import type { Project, ProjectGroup, ProjectHostSetup, Repo } from '../../../shared/types'

function repo(id: string, overrides: Partial<Repo> = {}): Repo {
  return {
    id,
    path: `/tmp/${id}`,
    displayName: id,
    badgeColor: '#111111',
    addedAt: 1,
    upstream: { owner: 'stablyai', repo: 'rox' },
    ...overrides
  }
}

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: 'github:stablyai/rox',
    displayName: 'rox',
    badgeColor: '#111111',
    providerIdentity: { provider: 'github', owner: 'stablyai', repo: 'rox' },
    sourceRepoIds: ['local-repo', 'ssh-repo'],
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

function setup(overrides: Partial<ProjectHostSetup>): ProjectHostSetup {
  return {
    id: overrides.id ?? 'local-setup',
    projectId: overrides.projectId ?? 'github:stablyai/rox',
    hostId: overrides.hostId ?? 'local',
    repoId: overrides.repoId ?? 'local-repo',
    path: overrides.path ?? '/tmp/rox',
    displayName: overrides.displayName ?? 'rox',
    setupState: overrides.setupState ?? 'ready',
    setupMethod: overrides.setupMethod ?? 'legacy-repo',
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

function group(overrides: Partial<ProjectGroup> = {}): ProjectGroup {
  return {
    id: 'group-1',
    name: 'Platform',
    parentPath: '/tmp/platform',
    parentGroupId: null,
    createdFrom: 'folder-scan',
    tabOrder: 1,
    isCollapsed: false,
    color: null,
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  }
}

describe('buildNewWorkspaceProjectOptions', () => {
  it('deduplicates a logical project across local and SSH setups', () => {
    const options = buildNewWorkspaceProjectOptions({
      projects: [project()],
      projectHostSetups: [
        setup({ id: 'local-setup', hostId: 'local', repoId: 'local-repo' }),
        setup({ id: 'ssh-setup', hostId: 'ssh:builder', repoId: 'ssh-repo' })
      ],
      eligibleRepos: [repo('local-repo'), repo('ssh-repo', { connectionId: 'ssh:builder' })]
    })

    expect(options).toEqual([
      {
        id: 'github:stablyai/rox',
        kind: 'project',
        projectId: 'github:stablyai/rox',
        displayName: 'rox',
        badgeColor: '#111111',
        detail: 'stablyai/rox'
      }
    ])
  })

  it('excludes projects that do not have a ready eligible setup', () => {
    const options = buildNewWorkspaceProjectOptions({
      projects: [project(), project({ id: 'repo:other', displayName: 'other' })],
      projectHostSetups: [
        setup({ id: 'local-setup', repoId: 'local-repo' }),
        setup({
          id: 'other-setup',
          projectId: 'repo:other',
          repoId: 'other-repo',
          setupState: 'not-set-up'
        })
      ],
      eligibleRepos: [repo('local-repo'), repo('other-repo')]
    })

    expect(options.map((option) => option.id)).toEqual(['github:stablyai/rox'])
  })

  it('filters project options by display name and detail', () => {
    const options: NewWorkspaceProjectOption[] = [
      {
        kind: 'project',
        id: 'rox',
        projectId: 'rox',
        displayName: 'Rox',
        badgeColor: '#111111',
        detail: 'stablyai/rox'
      },
      {
        kind: 'project',
        id: 'docs',
        projectId: 'docs',
        displayName: 'Docs',
        badgeColor: '#222222',
        detail: 'stablyai/docs'
      }
    ]

    expect(searchNewWorkspaceProjectOptions(options, 'docs')).toEqual([options[1]])
    expect(searchNewWorkspaceProjectOptions(options, 'stablyai/rox')).toEqual([options[0]])
  })

  it('rejects oversized pasted searches before reading project options', () => {
    const oversizedQuery = 'secret-project-option'.repeat(
      NEW_WORKSPACE_PROJECT_OPTION_QUERY_MAX_BYTES
    )
    const throwingOptions = [
      {
        id: 'secret',
        badgeColor: '#111111',
        get displayName(): string {
          throw new Error('oversized project option queries must not scan names')
        },
        get detail(): string {
          throw new Error('oversized project option queries must not scan details')
        }
      }
    ] as NewWorkspaceProjectOption[]

    expect(isNewWorkspaceProjectOptionQueryTooLarge(oversizedQuery)).toBe(true)
    expect(searchNewWorkspaceProjectOptions(throwingOptions, oversizedQuery)).toEqual([])
  })
})

describe('buildNewWorkspaceFolderSourceOptions', () => {
  it('keeps concrete source repos separate even when they are the same logical project', () => {
    const options = buildNewWorkspaceFolderSourceOptions([
      repo('local-repo', { displayName: 'rox', path: '/tmp/rox' }),
      repo('ssh-repo', {
        displayName: 'rox',
        path: '/srv/rox',
        connectionId: 'ssh:builder'
      })
    ])

    expect(options.map((option) => option.id).sort()).toEqual([
      'folder-source:local-repo',
      'folder-source:ssh-repo'
    ])
    expect(options.map((option) => option.detail).sort()).toEqual(['/srv/rox', '/tmp/rox'])
    expect(getRepoIdFromNewWorkspaceFolderSourceOptionId('folder-source:ssh-repo')).toBe('ssh-repo')
  })
})

describe('buildNewWorkspaceCreateTargetOptions', () => {
  it('includes folder-backed repo groups and excludes organizational groups', async () => {
    const { buildNewWorkspaceCreateTargetOptions } = await import('./new-workspace-project-options')
    const options = buildNewWorkspaceCreateTargetOptions({
      projects: [project()],
      projectHostSetups: [setup({ id: 'local-setup', repoId: 'local-repo' })],
      eligibleRepos: [repo('local-repo')],
      projectGroups: [
        group({ id: 'folder-group', name: 'Platform', parentPath: '/tmp/platform' }),
        group({ id: 'org-group', name: 'Org', parentPath: null })
      ]
    })

    expect(options.map((option) => option.id).sort()).toEqual([
      'github:stablyai/rox',
      'project-group:folder-group'
    ])
    expect(options.find((option) => option.id === 'project-group:folder-group')).toMatchObject({
      kind: 'project-group',
      projectGroupId: 'folder-group',
      displayName: 'Platform',
      detail: '/tmp/platform'
    })
  })
})
