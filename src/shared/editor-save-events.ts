export const ROX_EDITOR_SAVE_DIRTY_FILES_EVENT = 'rox:editor-save-dirty-files'
export const ROX_EDITOR_PREPARE_HOT_EXIT_EVENT = 'rox:editor-prepare-hot-exit'

export type EditorSaveDirtyFilesDetail = {
  claim: () => void
  resolve: () => void
  reject: (message: string) => void
}

export type EditorPrepareHotExitDetail = EditorSaveDirtyFilesDetail
