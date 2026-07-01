import { test, expect } from './helpers/rox-app'
import {
  execInTerminal,
  getTerminalContent,
  waitForActivePanePtyId,
  waitForActiveTerminalManager
} from './helpers/terminal'
import { ensureTerminalVisible, waitForActiveWorktree, waitForSessionReady } from './helpers/store'

type CodexHomeProbe = {
  codexHome: string | null
  roxCodexHome: string | null
}

function readCodexHomeProbe(pageContent: string, marker: string): CodexHomeProbe | null {
  const match = new RegExp(`${marker}:(\\{[^\\r\\n]+\\})`).exec(pageContent)
  if (!match) {
    return null
  }
  return JSON.parse(match[1] ?? 'null') as CodexHomeProbe | null
}

test.describe('Terminal Codex runtime home', () => {
  test.beforeEach(async ({ roxPage }) => {
    await waitForSessionReady(roxPage)
    await waitForActiveWorktree(roxPage)
    await ensureTerminalVisible(roxPage)
  })

  test('terminal process receives the Rox-managed Codex home', async ({ roxPage }) => {
    await waitForActiveTerminalManager(roxPage)
    const ptyId = await waitForActivePanePtyId(roxPage)
    const marker = `__ROX_CODEX_HOME_E2E_${Date.now()}__`
    const command = [
      'node -e',
      `"console.log('${marker}:' + JSON.stringify({codexHome: process.env.CODEX_HOME || null, roxCodexHome: process.env.ROX_CODEX_HOME || null}))"`
    ].join(' ')

    await execInTerminal(roxPage, ptyId, command)

    let probe: CodexHomeProbe | null = null
    await expect
      .poll(
        async () => {
          probe = readCodexHomeProbe(await getTerminalContent(roxPage), marker)
          return Boolean(
            probe?.codexHome &&
            probe.roxCodexHome &&
            probe.codexHome === probe.roxCodexHome &&
            /[\\/]codex-runtime-home[\\/]home$/.test(probe.codexHome)
          )
        },
        { timeout: 15_000, message: 'Terminal did not expose Rox-managed Codex home env' }
      )
      .toBe(true)

    expect(probe?.codexHome).toBe(probe?.roxCodexHome)
  })
})
