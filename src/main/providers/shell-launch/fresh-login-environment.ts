import { stripInheritedAgentSessionEnv } from '../../../shared/agent-launch/startup/parent-agent-session-env'

const inheritedLogin = {
  claude:
    /^(ANTHROPIC_(BASE_URL|API_KEY|AUTH_TOKEN)|CLAUDE_CODE_(CUSTOM_OAUTH_URL|OAUTH_TOKEN.*|USE_(BEDROCK|VERTEX|FOUNDRY)))$/i,
  codex: /^(OPENAI_API_KEY|CODEX_API_KEY|CODEX_OAUTH_ISSUER|CODEX_OAUTH_CLIENT_ID)$/i,
  data: /^(XDG_.*_HOME|OPENCODE_.*|DEVIN_.*|WINDSURF_API_KEY)$/i
}

export function providerLoginEnvironment(
  provider?: keyof typeof inheritedLogin
): NodeJS.ProcessEnv {
  const env = { ...process.env }
  stripInheritedAgentSessionEnv(env)
  if (provider) {
    for (const name of Object.keys(env)) {
      if (name.toUpperCase() === 'BROWSER' || inheritedLogin[provider].test(name)) {
        delete env[name]
      }
    }
  }
  return env
}
