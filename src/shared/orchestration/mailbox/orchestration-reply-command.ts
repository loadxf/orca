import { ORCA_SESSION_ADDRESS_PREFIX } from '../../agent-session/identity/orca-session-address-prefix'

export function orchestrationReplyCommand(cli: string, id: string, recipient: string): string {
  const from =
    recipient.startsWith('run:') ||
    recipient.startsWith('dispatch:') ||
    recipient.startsWith(ORCA_SESSION_ADDRESS_PREFIX)
      ? ''
      : ` --from ${recipient}`
  return `${cli} orchestration reply --id ${id}${from} --body "..."`
}
