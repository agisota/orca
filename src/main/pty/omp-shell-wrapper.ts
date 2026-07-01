// Why: OMP 15.x discovers built-in user extensions from ~/.omp/agent, but a
// typed `omp` in an existing terminal still needs Rox's status extension
// passed explicitly. Do not redirect PI_CODING_AGENT_DIR here: that variable
// is OMP's mutable home, so config/auth/session commands must keep the user's
// normal source of truth.

const OMP_SUBCOMMANDS = [
  '__complete',
  'acp',
  'agents',
  'auth-broker',
  'auth-gateway',
  'bench',
  'commit',
  'completions',
  'config',
  'dry-balance',
  'gallery',
  'grep',
  'grievances',
  'install',
  'join',
  'models',
  'plugin',
  'read',
  'say',
  'search',
  'setup',
  'shell',
  'ssh',
  'stats',
  'tiny-models',
  'token',
  'ttsr',
  'update',
  'usage',
  'worktree',
  'q',
  'wt'
] as const

export function getPosixOmpShellWrapper(): string {
  const subcommands = OMP_SUBCOMMANDS.join('|')
  return `# Why: OMP does not auto-load Rox's managed status extension; wrap only
# interactive launch invocations so subcommands such as \`omp config\` keep
# their normal argv shape.
__rox_omp_should_skip_extension() {
  case "\${1:-}" in
    help|--help|-h|--version|-v) return 0 ;;
    ${subcommands}) return 0 ;;
  esac
  return 1
}
__rox_omp() {
  local __rox_use_extension=1
  __rox_omp_should_skip_extension "\${1:-}" && __rox_use_extension=0
  if [[ $__rox_use_extension -eq 1 && -n "\${ROX_OMP_STATUS_EXTENSION:-}" && -f "\${ROX_OMP_STATUS_EXTENSION}" ]]; then
    if [[ "\${1:-}" == "launch" ]]; then
      shift
      command omp launch --extension "\${ROX_OMP_STATUS_EXTENSION}" "$@"
    else
      command omp --extension "\${ROX_OMP_STATUS_EXTENSION}" "$@"
    fi
  else
    command omp "$@"
  fi
}
if [[ -n "\${ROX_OMP_STATUS_EXTENSION:-}" ]]; then
  omp() { __rox_omp "$@"; }
fi
`
}

export function getPowerShellOmpShellWrapper(): string {
  const subcommands = OMP_SUBCOMMANDS.map((value) => `'${value}'`).join(', ')
  return `# Why: OMP does not auto-load Rox's managed status extension; wrap only
# interactive launch invocations so subcommands such as \`omp config\` keep
# their normal argv shape.
function Global:__RoxOmpShouldSkipExtension {
    param([string]$Name)
    $skip = @("help", "--help", "-h", "--version", "-v") + @(${subcommands})
    return $skip -contains $Name
}
if ($env:ROX_OMP_STATUS_EXTENSION) {
    function Global:omp {
        $roxUseExtension = -not (__RoxOmpShouldSkipExtension -Name ([string]($args[0])))
        $roxStatus = 0
        $roxCommand = Get-Command omp -CommandType Application,ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $roxCommand) {
            Write-Error "omp executable not found"
            $roxStatus = 127
        } elseif ($roxUseExtension -and $env:ROX_OMP_STATUS_EXTENSION -and
            (Test-Path -LiteralPath $env:ROX_OMP_STATUS_EXTENSION)) {
            if ($args.Count -gt 0 -and $args[0] -eq "launch") {
                $roxLaunchArgs = @($args | Select-Object -Skip 1)
                & $roxCommand.Source launch --extension $env:ROX_OMP_STATUS_EXTENSION @roxLaunchArgs
            } else {
                & $roxCommand.Source --extension $env:ROX_OMP_STATUS_EXTENSION @args
            }
            $roxStatus = $LASTEXITCODE
        } else {
            & $roxCommand.Source @args
            $roxStatus = $LASTEXITCODE
        }

        $global:LASTEXITCODE = $roxStatus
    }
}
`
}
