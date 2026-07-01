import type { FsChangedPayload } from '../../../shared/types'

export const ROX_WORKTREE_FILE_CHANGE_EVENT = 'rox:worktree-file-change'

export type WorktreeFileChangeEventDetail = {
  payload: FsChangedPayload
  runtimeEnvironmentId: string | null
}
