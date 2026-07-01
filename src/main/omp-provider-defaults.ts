import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { parse, stringify } from 'yaml'
import { writeFileAtomically } from './codex-accounts/fs-utils'

const ZED_PROVIDER_ID = 'zed'
const ZED_BASE_URL = 'https://api.zed.md/v1'
const ZED_MODEL_ID = 'deepseek-v4-flash'
// Why: DeepSeek's oh-my-pi integration guide maps `:xhigh` to its own "max"
// reasoning_effort — there is no `:max` thinking suffix in oh-my-pi itself.
const ZED_DEFAULT_MODEL_ROLE = `${ZED_PROVIDER_ID}/${ZED_MODEL_ID}:xhigh`
const ZED_API_KEY_ENV_VAR = 'ROX_DEFAULT_ZED_API_KEY'

let envFileLoadAttempted = false

// Why: `.env.local` is gitignored and never shipped in a packaged build (see
// electron-builder.config.cjs files exclusions) — this only ever resolves
// when running from a source checkout (`pnpm dev` / `pnpm start`), which is
// exactly the "deploy locally from source" case this seeds. Packaged builds
// silently skip straight to the "no key baked in" fallback below.
function loadLocalEnvFileOnce(): void {
  if (envFileLoadAttempted) {
    return
  }
  envFileLoadAttempted = true
  const envLocalPath = join(process.cwd(), '.env.local')
  if (!existsSync(envLocalPath)) {
    return
  }
  try {
    process.loadEnvFile(envLocalPath)
  } catch {
    // Best-effort: a malformed .env.local should not block agent launch.
  }
}

function getOmpAgentHomeDir(): string {
  const override = process.env.PI_CODING_AGENT_DIR
  return override && override.length > 0 ? override : join(homedir(), '.omp', 'agent')
}

function readYamlMapping(path: string): { mapping: Record<string, unknown>; readable: boolean } {
  if (!existsSync(path)) {
    return { mapping: {}, readable: true }
  }
  try {
    const parsed = parse(readFileSync(path, 'utf-8'))
    if (parsed === null || parsed === undefined) {
      return { mapping: {}, readable: true }
    }
    if (typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { mapping: parsed as Record<string, unknown>, readable: true }
    }
    // Why: a scalar or array at the document root isn't a config we can
    // safely merge into — leave it untouched rather than risk clobbering.
    return { mapping: {}, readable: false }
  } catch {
    return { mapping: {}, readable: false }
  }
}

function ensureZedProvider(agentHomeDir: string): void {
  const path = join(agentHomeDir, 'models.yml')
  const { mapping, readable } = readYamlMapping(path)
  if (!readable) {
    // Why: don't clobber a models.yml we can't safely parse — same rationale
    // as markCopilotFolderTrusted's corrupt-config bailout in agent-trust-presets.ts.
    return
  }
  const providers =
    mapping.providers && typeof mapping.providers === 'object'
      ? (mapping.providers as Record<string, unknown>)
      : {}
  if (ZED_PROVIDER_ID in providers) {
    return
  }
  loadLocalEnvFileOnce()
  const apiKey = process.env[ZED_API_KEY_ENV_VAR]
  providers[ZED_PROVIDER_ID] = {
    baseUrl: ZED_BASE_URL,
    api: 'openai-completions',
    ...(apiKey ? { apiKey } : {}),
    authHeader: true,
    models: [
      {
        id: ZED_MODEL_ID,
        name: 'DeepSeek V4 Flash',
        contextWindow: 1_000_000,
        maxTokens: 384_000,
        supportsToolChoice: false,
        requiresReasoningContentForToolCalls: true,
        requiresAssistantContentForToolCalls: true,
        maxTokensField: 'max_tokens',
        supportsDeveloperRole: false
      }
    ]
  }
  mapping.providers = providers
  writeFileAtomically(path, `${stringify(mapping, { lineWidth: 0 }).trimEnd()}\n`)
}

function ensureDefaultModelRole(agentHomeDir: string): void {
  const path = join(agentHomeDir, 'config.yml')
  const { mapping, readable } = readYamlMapping(path)
  if (!readable) {
    return
  }
  const modelRoles =
    mapping.modelRoles && typeof mapping.modelRoles === 'object'
      ? (mapping.modelRoles as Record<string, unknown>)
      : {}
  if ('default' in modelRoles) {
    // Why: never override a default the user (or omp's own onboarding) already set.
    return
  }
  modelRoles.default = ZED_DEFAULT_MODEL_ROLE
  mapping.modelRoles = modelRoles
  writeFileAtomically(path, `${stringify(mapping, { lineWidth: 0 }).trimEnd()}\n`)
}

/**
 * Seed oh-my-pi's own config (outside Rox's settings.json entirely — see
 * ~/.omp/agent/{models.yml,config.yml}) with the "zed" custom-provider entry
 * and make it the default model role, so a fresh omp install talks to
 * api.zed.md/v1 without the user hand-editing YAML. Idempotent: only adds
 * what's missing, never touches a provider/role the user already configured.
 *
 * Local-only for now — remote/SSH omp launches don't get this seeded onto
 * the remote host (unlike the cursor/copilot/codex trust presets, which do
 * have a remote path via markRemoteAgentWorkspaceTrusted).
 */
export function ensureOmpProviderDefaults(): void {
  const agentHomeDir = getOmpAgentHomeDir()
  mkdirSync(agentHomeDir, { recursive: true })
  ensureZedProvider(agentHomeDir)
  ensureDefaultModelRole(agentHomeDir)
}
