/**
 * Why: a repo reached over SSH runs the Rox CLI through the relay shim, which
 * is always deployed as plain `rox` (Unix) / `rox.cmd` (Windows). The
 * Linux-only `rox-ide` rename — which exists solely to avoid shadowing the
 * GNOME Rox screen reader on a local desktop — must not be applied to those
 * remotes, or `rox-ide claude-teams` lands on a PATH where it does not exist.
 * `connectionId` is the SSH signal; WSL and local stay false.
 */
export function repoIsRemote(repo: { connectionId?: string | null }): boolean {
  return Boolean(repo.connectionId)
}
