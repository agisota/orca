/**
 * Stress test for dead-terminal reproduction (setup-split flow).
 *
 * Why @headful: the dead-terminal bug is a WebGL canvas staleness issue — after
 * wrapInSplit() reparents the existing pane's container, the WebGL canvas can
 * fail to repaint. In headless mode WebGL is NEVER active, so the DOM fallback
 * renderer is used and the bug cannot manifest. Running headful ensures real
 * WebGL contexts matching production.
 *
 * See helpers/dead-terminal.ts for the shared worktree-creation helper that
 * replicates the exact activateAndRevealWorktree + ensureWorktreeHasInitialTerminal
 * production flow.
 */

import { test, expect } from './helpers/rox-app'
import {
  waitForSessionReady,
  waitForActiveWorktree,
  getActiveWorktreeId,
  switchToWorktree,
  ensureTerminalVisible
} from './helpers/store'
import { waitForActiveTerminalManager, waitForPaneCount } from './helpers/terminal'
import {
  createAndActivateWorktreeWithSetup,
  removeWorktreeViaStore,
  waitForAllPanesToHaveContent,
  checkWebglState
} from './helpers/dead-terminal'

const STRESS_ITERATIONS = 5

test.describe('Dead Terminal Reproduction @headful', () => {
  const createdWorktreeIds: string[] = []

  test.beforeEach(async ({ roxPage }) => {
    await waitForSessionReady(roxPage)
    await waitForActiveWorktree(roxPage)
    await ensureTerminalVisible(roxPage)

    await roxPage.evaluate(async () => {
      const state = window.__store?.getState()
      if (!state) {
        return
      }
      state.updateSettings({ setupScriptLaunchMode: 'split-vertical' })
    })
  })

  test.afterEach(async ({ roxPage }) => {
    for (const id of createdWorktreeIds) {
      await removeWorktreeViaStore(roxPage, id)
    }
    createdWorktreeIds.length = 0
  })

  test('@headful setup-split flow does not produce dead terminals', async ({ roxPage }) => {
    test.setTimeout(120_000)
    const homeWorktreeId = await waitForActiveWorktree(roxPage)
    await waitForActiveTerminalManager(roxPage, 30_000)
    await checkWebglState(roxPage, 'home-initial')

    for (let i = 0; i < STRESS_ITERATIONS; i++) {
      const direction = i % 2 === 0 ? 'vertical' : 'horizontal'
      const newId = await createAndActivateWorktreeWithSetup(roxPage, `setup-${i}`, direction)
      createdWorktreeIds.push(newId)

      await expect.poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 }).toBe(newId)
      await ensureTerminalVisible(roxPage)
      await waitForActiveTerminalManager(roxPage, 30_000)
      await waitForPaneCount(roxPage, 2, 15_000)
      await checkWebglState(roxPage, `setup-${i}`)
      await waitForAllPanesToHaveContent(roxPage, `setup-${i} both panes`)

      await switchToWorktree(roxPage, homeWorktreeId)
      await expect
        .poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 })
        .toBe(homeWorktreeId)
      await removeWorktreeViaStore(roxPage, newId)
      createdWorktreeIds.pop()
    }
  })

  test('@headful setup-split then switch-back does not leave panes dead', async ({ roxPage }) => {
    test.setTimeout(120_000)
    const homeWorktreeId = await waitForActiveWorktree(roxPage)
    await waitForActiveTerminalManager(roxPage, 30_000)

    for (let i = 0; i < STRESS_ITERATIONS; i++) {
      const newId = await createAndActivateWorktreeWithSetup(roxPage, `switchback-${i}`, 'vertical')
      createdWorktreeIds.push(newId)

      await expect.poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 }).toBe(newId)
      await ensureTerminalVisible(roxPage)
      await waitForActiveTerminalManager(roxPage, 30_000)
      await waitForPaneCount(roxPage, 2, 15_000)
      await waitForAllPanesToHaveContent(roxPage, `switchback-${i} initial`)

      await switchToWorktree(roxPage, homeWorktreeId)
      await expect
        .poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 })
        .toBe(homeWorktreeId)
      await ensureTerminalVisible(roxPage)
      await waitForActiveTerminalManager(roxPage, 15_000)

      await switchToWorktree(roxPage, newId)
      await expect.poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 }).toBe(newId)
      await ensureTerminalVisible(roxPage)
      await waitForActiveTerminalManager(roxPage, 15_000)
      await waitForAllPanesToHaveContent(roxPage, `switchback-${i} after return`)

      await switchToWorktree(roxPage, homeWorktreeId)
      await expect
        .poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 })
        .toBe(homeWorktreeId)
      await removeWorktreeViaStore(roxPage, newId)
      createdWorktreeIds.pop()
    }
  })

  test('@headful rapid switching between many setup-split worktrees', async ({ roxPage }) => {
    test.setTimeout(120_000)
    const homeWorktreeId = await waitForActiveWorktree(roxPage)
    await waitForActiveTerminalManager(roxPage, 30_000)

    const worktreeIds = [homeWorktreeId]
    for (let i = 0; i < 4; i++) {
      const newId = await createAndActivateWorktreeWithSetup(roxPage, `multi-${i}`, 'vertical')
      createdWorktreeIds.push(newId)
      worktreeIds.push(newId)

      await expect.poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 }).toBe(newId)
      await ensureTerminalVisible(roxPage)
      await waitForActiveTerminalManager(roxPage, 30_000)
      await waitForPaneCount(roxPage, 2, 15_000)
      await waitForAllPanesToHaveContent(roxPage, `multi-create-${i}`)
    }

    for (let round = 0; round < 3; round++) {
      for (const wId of worktreeIds) {
        await switchToWorktree(roxPage, wId)
        await expect.poll(async () => getActiveWorktreeId(roxPage), { timeout: 10_000 }).toBe(wId)
        await ensureTerminalVisible(roxPage)
        await waitForActiveTerminalManager(roxPage, 15_000)
        await waitForAllPanesToHaveContent(roxPage, `multi-r${round}-${wId.slice(0, 8)}`)
      }
    }
  })
})
