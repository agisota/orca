import { test, expect } from './helpers/rox-app'
import { getStoreState, waitForSessionReady } from './helpers/store'

test.describe('usage overview', () => {
  test.beforeEach(async ({ roxPage }) => {
    await waitForSessionReady(roxPage)
  })

  test('Stats & Usage opens on the combined overview with provider controls', async ({
    roxPage
  }) => {
    await roxPage.evaluate(() => {
      const state = window.__store!.getState()
      state.openSettingsPage()
    })

    await expect
      .poll(async () => getStoreState<string>(roxPage, 'activeView'), { timeout: 5_000 })
      .toBe('settings')
    await roxPage.getByRole('button', { name: 'Stats & Usage' }).click()
    await expect(roxPage.getByRole('heading', { name: 'Usage Analytics' })).toBeVisible()
    const providerDropdown = roxPage.getByTestId('usage-provider-select')
    await expect(providerDropdown).toHaveAttribute(
      'aria-label',
      'Usage analytics provider: Overview'
    )
    await expect(roxPage.getByTestId('usage-overview-pane')).toBeVisible()
    await expect(roxPage.getByRole('heading', { name: 'Usage Overview' })).toBeVisible()
    await expect(roxPage.getByRole('heading', { name: 'Providers' })).toBeVisible()
    await expect(roxPage.getByRole('button', { name: 'Enable Claude' })).toBeVisible()
    await expect(roxPage.getByRole('button', { name: 'Enable Codex' })).toBeVisible()
    await expect(roxPage.getByRole('button', { name: 'Enable OpenCode' })).toBeVisible()

    await providerDropdown.click()
    await roxPage.getByRole('menuitem', { name: 'Codex', exact: true }).click()
    await expect(roxPage.getByRole('heading', { name: 'Codex Usage Tracking' })).toBeVisible()
    await expect(providerDropdown).toHaveAttribute('aria-label', 'Usage analytics provider: Codex')

    await providerDropdown.click()
    await roxPage.getByRole('menuitem', { name: 'OpenCode', exact: true }).click()
    await expect(roxPage.getByRole('heading', { name: 'OpenCode Usage Tracking' })).toBeVisible()
    await expect(providerDropdown).toHaveAttribute(
      'aria-label',
      'Usage analytics provider: OpenCode'
    )
  })
})
