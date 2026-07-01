import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { access, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const RUNTIME_METADATA_FILE = 'rox-runtime.json'
let roxDevUserDataPath: string | null = null
let roxServeProcess: ChildProcess | null = null
let roxServeStdout = ''
let roxServeStderr = ''

export type CliResult = {
  stdout: string
  stderr: string
}

type RunRoxCliOptions = {
  retryMissingRuntimeMetadata?: boolean
}

export async function runRoxCli(
  args: string[],
  options: RunRoxCliOptions = {}
): Promise<CliResult> {
  try {
    return await runRoxCliOnce(args)
  } catch (error) {
    if (
      options.retryMissingRuntimeMetadata !== false &&
      isMissingRuntimeMetadataError(args, error)
    ) {
      // Why: Windows CI can let the dev runtime exit while launching the
      // fixture app; reopen once so the desktop action gets a live runtime.
      await ensureRoxRuntimeLaunched()
      return await runRoxCliOnce(args)
    }
    throw error
  }
}

async function runRoxCliOnce(args: string[]): Promise<CliResult> {
  const devCli = join(process.cwd(), 'config/scripts/rox-dev.mjs')
  const command = process.env.ROX_COMPUTER_CLI ?? process.execPath
  const cliArgs = process.env.ROX_COMPUTER_CLI ? args : [devCli, ...args]
  const env = { ...process.env }
  if (!process.env.ROX_COMPUTER_CLI && !env.ROX_DEV_USER_DATA_PATH) {
    env.ROX_DEV_USER_DATA_PATH = await getComputerE2eRoxDevUserDataPath()
  }
  try {
    const result = await execFileAsync(command, cliArgs, {
      env,
      maxBuffer: 20 * 1024 * 1024
    })
    return { stdout: result.stdout, stderr: result.stderr }
  } catch (error) {
    if (error && typeof error === 'object' && 'stdout' in error && 'stderr' in error) {
      const output = error as { message: string; stdout: string; stderr: string }
      throw new Error(`${output.message}\nstdout:\n${output.stdout}\nstderr:\n${output.stderr}`)
    }
    throw error
  }
}

export async function ensureRoxRuntimeLaunched(): Promise<void> {
  if (!process.env.ROX_COMPUTER_CLI && process.platform === 'win32') {
    await ensureRoxRuntimeServed()
    return
  }
  await runRoxCli(['open', '--json'], { retryMissingRuntimeMetadata: false })
  await waitForRoxRuntimeReady()
}

export async function stopRoxRuntime(): Promise<void> {
  const processToStop = roxServeProcess
  if (!processToStop?.pid) {
    return
  }
  roxServeProcess = null
  if (process.platform === 'win32') {
    try {
      await execFileAsync('taskkill.exe', ['/PID', String(processToStop.pid), '/T', '/F'])
    } catch {
      // The foreground test runtime may already have exited.
    }
    return
  }
  processToStop.kill()
}

export function parseJsonOutput<T>(stdout: string): T {
  return JSON.parse(stdout) as T
}

async function getComputerE2eRoxDevUserDataPath(): Promise<string> {
  if (!roxDevUserDataPath) {
    // Why: the shared rox-dev profile can keep an older runtime alive across
    // local test runs, making computer-use E2E exercise stale provider code.
    roxDevUserDataPath = await mkdtemp(join(tmpdir(), 'rox-computer-runtime-'))
  }
  return roxDevUserDataPath
}

async function waitForRoxRuntimeReady(): Promise<void> {
  const userDataPath = await getComputerE2eRoxDevUserDataPath()
  const metadataPath = join(userDataPath, RUNTIME_METADATA_FILE)
  const deadline = Date.now() + 15000
  let lastError: unknown = null

  while (Date.now() < deadline) {
    try {
      await access(metadataPath)
      const status = parseJsonOutput<{
        result: { runtime: { reachable: boolean } }
      }>((await runRoxCli(['status', '--json'], { retryMissingRuntimeMetadata: false })).stdout)
      if (status.result.runtime.reachable) {
        return
      }
    } catch (error) {
      lastError = error
    }
    await delay(250)
  }

  const detail = [
    lastError instanceof Error ? `Last error: ${lastError.message}` : null,
    roxServeStdout.trim() ? `serve stdout: ${roxServeStdout.trim()}` : null,
    roxServeStderr.trim() ? `serve stderr: ${roxServeStderr.trim()}` : null
  ]
    .filter(Boolean)
    .join(' ')
  throw new Error(`Rox runtime metadata was not ready at ${metadataPath}.${detail}`)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function ensureRoxRuntimeServed(): Promise<void> {
  if (!roxServeProcess || roxServeProcess.exitCode !== null) {
    const devCli = join(process.cwd(), 'config/scripts/rox-dev.mjs')
    const env = {
      ...process.env,
      ROX_DEV_USER_DATA_PATH: await getComputerE2eRoxDevUserDataPath()
    }
    roxServeStdout = ''
    roxServeStderr = ''
    roxServeProcess = spawn(process.execPath, [devCli, 'serve', '--no-pairing', '--json'], {
      env,
      windowsHide: true
    })
    roxServeProcess.stdout?.on('data', (chunk) => {
      roxServeStdout += String(chunk)
    })
    roxServeProcess.stderr?.on('data', (chunk) => {
      roxServeStderr += String(chunk)
    })
    roxServeProcess.once('exit', () => {
      roxServeProcess = null
    })
    process.once('exit', () => {
      roxServeProcess?.kill()
    })
  }
  await waitForRoxRuntimeReady()
}

function isMissingRuntimeMetadataError(args: string[], error: unknown): boolean {
  if (args[0] !== 'computer') {
    return false
  }
  if (!error || typeof error !== 'object' || !('message' in error)) {
    return false
  }
  const message = String((error as { message?: unknown }).message)
  return (
    message.includes('"code": "runtime_unavailable"') &&
    message.includes('Could not read Rox runtime metadata')
  )
}
