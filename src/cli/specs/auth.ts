import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

// Separate from `orca account` (agent accounts): this is the host's own Orca account.
export const AUTH_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['auth', 'local-enroll'],
    summary: 'Start interactive account enrollment on the verified local host',
    usage:
      'orca auth local-enroll --provider <claude|codex|antigravity|opencode|devin|linear|jira|bitbucket> [target flags]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'provider',
      'email',
      'organization',
      'account',
      'workspace',
      'site'
    ],
    notes: [
      'Claude target: --email and --organization <uuid|none>. Codex target: --account and --workspace <id|none>.',
      'Linear target: --organization and --account. Jira Cloud target: --site and --account. Bitbucket Cloud target: --account.',
      'Task grants require an exact target. A verified direct request can leave target selection to the provider.',
      'Finish in the provider window. The command returns only a flow ID and state.'
    ],
    examples: ['orca auth local-enroll --provider codex']
  },
  {
    path: ['auth', 'local-enroll-status'],
    summary: 'Read or cancel a local enrollment started by the current session',
    usage: 'orca auth local-enroll-status --flow <id> [--cancel]',
    allowedFlags: [...GLOBAL_FLAGS, 'flow', 'cancel'],
    booleanFlags: ['cancel'],
    examples: ['orca auth local-enroll-status --flow <id>']
  },
  {
    path: ['auth', 'setup'],
    summary: 'Open hosted provider setup from a verified direct request',
    usage: 'orca auth setup --provider <github|linear|slack|slack-app|composio> [target flags]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'provider',
      'bot',
      'team',
      'app',
      'account',
      'workspace',
      'switch',
      'add-access'
    ],
    booleanFlags: ['switch', 'add-access'],
    notes: [
      'GitHub --add-access asks the provider to open its installation selector.',
      'Slack app setup needs --bot <uuid> and --team <id>. Composio needs --bot <uuid> and --app <slug>.',
      'Finish sign-in or installation in the provider browser on this computer.'
    ],
    examples: ['orca auth setup --provider github --add-access']
  },
  {
    path: ['auth', 'setup-status'],
    summary: 'Read hosted setup status from the local session that started it',
    usage: 'orca auth setup-status --flow <id>',
    allowedFlags: [...GLOBAL_FLAGS, 'flow'],
    examples: ['orca auth setup-status --flow <id>']
  },
  {
    path: ['auth', 'enroll'],
    summary: 'Enroll an exact provider target from a verified local request or grant',
    usage: 'orca auth enroll --provider <orca|google|bot-tool|mcp-server> <target flags>',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'provider',
      'profile',
      'user',
      'origin',
      'server-client-id',
      'switch',
      'email',
      'services',
      'client-id',
      'bot',
      'name',
      'server',
      'url',
      'issuer',
      'resource',
      'scopes'
    ],
    booleanFlags: ['switch'],
    notes: [
      'Orca needs --profile, --user, --origin, --client-id, --server-client-id and --scopes. Add --switch only for an explicit account switch.',
      'Google needs --email, --client-id and comma-separated --services (gmail,calendar,files).',
      'Bot tools need --bot and --name. MCP needs --server. Both need the configured --url, --issuer, --resource and comma-separated --scopes.',
      'The host browser handles provider verification. Use the returned flow ID to check actual completion.'
    ],
    examples: [
      'orca auth enroll --provider google --email name@example.test --client-id <id> --services files'
    ]
  },
  {
    path: ['auth', 'enrollment-status'],
    summary: 'Read an enrollment result from the local session that started it',
    usage: 'orca auth enrollment-status --provider <orca|google|bot-tool|mcp-server> --flow <id>',
    allowedFlags: [...GLOBAL_FLAGS, 'provider', 'flow'],
    examples: ['orca auth enrollment-status --provider google --flow <id>']
  },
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
    usage: 'orca auth logout [--profile <id>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'profile'],
    examples: ['orca auth logout']
  }
]
