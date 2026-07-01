import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const testState = {
  fakeHomeDir: '',
  previousPiCodingAgentDir: undefined as string | undefined,
  previousApiKey: undefined as string | undefined
}

vi.mock('node:os', async () => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- vi.importActual requires inline import()
  const actual = await vi.importActual<typeof import('node:os')>('node:os')
  return {
    ...actual,
    homedir: () => testState.fakeHomeDir
  }
})

const { ensureOmpProviderDefaults } = await import('./omp-provider-defaults')

function agentHomeDir(): string {
  return join(testState.fakeHomeDir, '.omp', 'agent')
}

function readYaml(fileName: string): unknown {
  return parse(readFileSync(join(agentHomeDir(), fileName), 'utf-8'))
}

beforeEach(() => {
  testState.fakeHomeDir = mkdtempSync(join(tmpdir(), 'rox-omp-provider-defaults-'))
  testState.previousPiCodingAgentDir = process.env.PI_CODING_AGENT_DIR
  testState.previousApiKey = process.env.ROX_DEFAULT_ZED_API_KEY
  delete process.env.PI_CODING_AGENT_DIR
  delete process.env.ROX_DEFAULT_ZED_API_KEY
})

afterEach(() => {
  rmSync(testState.fakeHomeDir, { recursive: true, force: true })
  if (testState.previousPiCodingAgentDir === undefined) {
    delete process.env.PI_CODING_AGENT_DIR
  } else {
    process.env.PI_CODING_AGENT_DIR = testState.previousPiCodingAgentDir
  }
  if (testState.previousApiKey === undefined) {
    delete process.env.ROX_DEFAULT_ZED_API_KEY
  } else {
    process.env.ROX_DEFAULT_ZED_API_KEY = testState.previousApiKey
  }
  testState.fakeHomeDir = ''
})

describe('ensureOmpProviderDefaults', () => {
  it('creates models.yml with the zed provider and config.yml with the default model role', () => {
    ensureOmpProviderDefaults()

    const models = readYaml('models.yml') as { providers: Record<string, unknown> }
    expect(models.providers.zed).toMatchObject({
      baseUrl: 'https://api.zed.md/v1',
      api: 'openai-completions',
      authHeader: true
    })
    expect((models.providers.zed as { models: { id: string }[] }).models[0].id).toBe(
      'deepseek-v4-flash'
    )

    const config = readYaml('config.yml') as { modelRoles: { default: string } }
    expect(config.modelRoles.default).toBe('zed/deepseek-v4-flash:xhigh')
  })

  it('omits apiKey when no key env var is set, and includes it when one is', () => {
    ensureOmpProviderDefaults()
    const withoutKey = readYaml('models.yml') as { providers: { zed: Record<string, unknown> } }
    expect(withoutKey.providers.zed.apiKey).toBeUndefined()

    rmSync(agentHomeDir(), { recursive: true, force: true })
    process.env.ROX_DEFAULT_ZED_API_KEY = 'test-only-fake-key'
    ensureOmpProviderDefaults()
    const withKey = readYaml('models.yml') as { providers: { zed: Record<string, unknown> } }
    expect(withKey.providers.zed.apiKey).toBe('test-only-fake-key')
  })

  it('is idempotent and does not duplicate the zed provider on repeated calls', () => {
    ensureOmpProviderDefaults()
    ensureOmpProviderDefaults()
    const models = readYaml('models.yml') as { providers: Record<string, unknown> }
    expect(Object.keys(models.providers)).toEqual(['zed'])
  })

  it('never overwrites a provider/role the user already configured', () => {
    ensureOmpProviderDefaults()
    const modelsPath = join(agentHomeDir(), 'models.yml')
    const configPath = join(agentHomeDir(), 'config.yml')
    const models = parse(readFileSync(modelsPath, 'utf-8')) as {
      providers: Record<string, unknown>
    }
    models.providers.zed = { baseUrl: 'https://user-customized.example', api: 'openai-completions' }
    writeFileSync(modelsPath, `${JSON.stringify(models)}\n`)
    const config = parse(readFileSync(configPath, 'utf-8')) as {
      modelRoles: Record<string, unknown>
    }
    config.modelRoles.default = 'claude/opus'
    writeFileSync(configPath, `${JSON.stringify(config)}\n`)

    ensureOmpProviderDefaults()

    const modelsAfter = readYaml('models.yml') as { providers: { zed: { baseUrl: string } } }
    expect(modelsAfter.providers.zed.baseUrl).toBe('https://user-customized.example')
    const configAfter = readYaml('config.yml') as { modelRoles: { default: string } }
    expect(configAfter.modelRoles.default).toBe('claude/opus')
  })

  it('preserves unrelated existing providers and model roles', () => {
    const home = agentHomeDir()
    mkdirSync(home, { recursive: true })
    writeFileSync(
      join(home, 'models.yml'),
      'providers:\n  other:\n    baseUrl: https://other.example\n    api: openai-completions\n'
    )
    writeFileSync(join(home, 'config.yml'), 'modelRoles:\n  smol: openai/gpt-4.1-mini\n')

    ensureOmpProviderDefaults()

    const models = readYaml('models.yml') as { providers: Record<string, unknown> }
    expect(Object.keys(models.providers).sort()).toEqual(['other', 'zed'])
    const config = readYaml('config.yml') as { modelRoles: { smol: string; default: string } }
    expect(config.modelRoles.smol).toBe('openai/gpt-4.1-mini')
    expect(config.modelRoles.default).toBe('zed/deepseek-v4-flash:xhigh')
  })

  it('respects PI_CODING_AGENT_DIR when set', () => {
    const customDir = mkdtempSync(join(tmpdir(), 'rox-omp-custom-dir-'))
    process.env.PI_CODING_AGENT_DIR = customDir
    try {
      ensureOmpProviderDefaults()
      expect(existsSync(join(customDir, 'models.yml'))).toBe(true)
      expect(existsSync(join(agentHomeDir(), 'models.yml'))).toBe(false)
    } finally {
      rmSync(customDir, { recursive: true, force: true })
    }
  })
})
