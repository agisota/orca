import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS } from '../args'

export const AGENT_HOOK_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['agent', 'hooks', 'status'],
    summary: 'Show whether Rox-managed agent status hooks are enabled',
    usage: 'rox agent hooks status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['rox agent hooks status', 'rox agent hooks status --json']
  },
  {
    path: ['agent', 'hooks', 'off'],
    summary: 'Disable Rox-managed agent status hooks and remove local hook entries',
    usage: 'rox agent hooks off [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['rox agent hooks off']
  },
  {
    path: ['agent', 'hooks', 'on'],
    summary: 'Enable Rox-managed agent status hooks',
    usage: 'rox agent hooks on [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['rox agent hooks on']
  }
]
