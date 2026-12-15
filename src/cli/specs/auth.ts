import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

// Separate from `orca account` (agent accounts): this is the host's own Orca account.
export const AUTH_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['auth', 'login'],
    summary: "Sign this host's Orca in to your Orca account",
    usage: 'orca auth login [--org <id|name>] [--switch] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'org', 'switch'],
    notes: [
      'Prints a link to open in any browser, and a code. Sign in there, check the page shows the same code, and approve; nothing is pasted back.',
      'The running Orca on this host keeps the sign-in; this command never writes it. Start Orca on this host first.',
      '--switch replaces an account that is already signed in. --org picks the organization when you belong to more than one.'
    ],
    examples: ['orca auth login', 'orca auth login --org Acme', 'orca auth login --switch']
  },
  {
    path: ['auth', 'check'],
    summary: 'Open a provider verification step from Willy’s verified local request',
    usage:
      'orca auth check --provider <orca|google|bot-tool|mcp-server> [--target <email|name|id>]',
    allowedFlags: [...GLOBAL_FLAGS, 'provider', 'target'],
    notes: [
      'The provider’s browser still requires the person to complete any verification or consent.',
      'This check does not create or change a connection. The host returns a check ID for status.'
    ],
    examples: [
      'orca auth check --provider orca',
      'orca auth check --provider google --target name@example.com'
    ]
  },
  {
    path: ['auth', 'check-status'],
    summary: 'Read the result of a provider check from the same local Willy chat',
    usage: 'orca auth check-status --flow <id>',
    allowedFlags: [...GLOBAL_FLAGS, 'flow'],
    examples: ['orca auth check-status --flow <id>']
  },
  {
    path: ['auth', 'status'],
    summary: "Show which Orca account this host's Orca is signed in to",
    usage: 'orca auth status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ['Exits 0 when signed in and 1 otherwise.'],
    examples: ['orca auth status']
  },
  {
    path: ['auth', 'logout'],
    summary: "Sign this host's Orca out of its Orca account",
    usage: 'orca auth logout [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['orca auth logout']
  }
]
