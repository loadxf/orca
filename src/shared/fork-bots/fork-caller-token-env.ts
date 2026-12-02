/** A bot chat's (or its agent's) proof of who is calling: names the bot and the chat it was minted for. */
export const FORK_CALLER_TOKEN_ENV = 'ORCA_FORK_CALLER_TOKEN'

export function readInjectedForkCallerToken(
  env: Readonly<Record<string, string | undefined>> = process.env
): string | undefined {
  const value = env[FORK_CALLER_TOKEN_ENV]?.trim()
  return value ? value : undefined
}
