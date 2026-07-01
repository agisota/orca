import { describe, expect, it } from 'vitest'
import {
  filterGitHubProjectRowsForRepos,
  findRepoForGitHubProjectRepository,
  normalizeGitHubRepositorySlug
} from './github-project-repo-match'

const repos = [
  { id: 'repo-1', path: '/Users/me/rox', displayName: 'rox' },
  { id: 'repo-2', path: '/Users/me/other', displayName: 'other' }
]

describe('GitHub project repo matching', () => {
  it('normalizes owner/repo slugs case-insensitively', () => {
    expect(normalizeGitHubRepositorySlug(' StablyAI/Rox ')).toBe('stablyai/rox')
    expect(normalizeGitHubRepositorySlug('rox')).toBeNull()
    expect(normalizeGitHubRepositorySlug('stablyai/rox/extra')).toBeNull()
  })

  it('matches project rows by resolved repo slug before path/display heuristics', () => {
    expect(
      findRepoForGitHubProjectRepository('stablyai/rox', repos, {
        'repo-1': { path: '/Users/me/rox', slug: 'stablyai/rox' }
      })
    ).toBe(repos[0])
  })

  it('does not pick a repo when resolved slugs are ambiguous', () => {
    expect(
      findRepoForGitHubProjectRepository('stablyai/rox', repos, {
        'repo-1': { path: '/Users/me/rox', slug: 'stablyai/rox' },
        'repo-2': { path: '/Users/me/other', slug: 'stablyai/rox' }
      })
    ).toBeNull()
  })

  it('falls back to exact display/path slug matching when slug resolution is unavailable', () => {
    expect(
      findRepoForGitHubProjectRepository('stablyai/rox', [
        { id: 'repo-1', path: '/Users/me/stablyai/rox', displayName: 'rox' }
      ])
    ).toEqual({ id: 'repo-1', path: '/Users/me/stablyai/rox', displayName: 'rox' })
  })

  it('normalizes Windows paths before path slug fallback matching', () => {
    expect(
      findRepoForGitHubProjectRepository('stablyai/rox', [
        { id: 'repo-1', path: 'C:\\Users\\me\\stablyai\\rox', displayName: 'rox' }
      ])
    ).toEqual({ id: 'repo-1', path: 'C:\\Users\\me\\stablyai\\rox', displayName: 'rox' })
  })

  it('does not path-match a repo whose resolved slug points somewhere else', () => {
    expect(
      findRepoForGitHubProjectRepository(
        'stablyai/rox',
        [{ id: 'repo-1', path: '/Users/me/stablyai/rox', displayName: 'rox' }],
        {
          'repo-1': { path: '/Users/me/stablyai/rox', slug: 'fork/rox' }
        }
      )
    ).toBeNull()
  })

  it('filters project rows to rows backed by open repositories', () => {
    const rows = [
      { id: 'row-1', content: { repository: 'stablyai/rox' } },
      { id: 'row-2', content: { repository: 'other/missing' } },
      { id: 'row-3', content: { repository: null } }
    ]

    expect(
      filterGitHubProjectRowsForRepos(rows, repos, {
        'repo-1': { path: '/Users/me/rox', slug: 'stablyai/rox' }
      }).map((row) => row.id)
    ).toEqual(['row-1'])
  })
})
