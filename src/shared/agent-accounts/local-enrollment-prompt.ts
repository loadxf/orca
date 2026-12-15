import type { CredentialEnrollment } from '../rpc-contract/accounts/local-account-enrollment-params'

export const LOCAL_CREDENTIAL_PROMPT = 'accounts:localCredentialPrompt'
export const LOCAL_CREDENTIAL_REPLY = 'accounts:localCredentialReply'
export const LOCAL_CREDENTIAL_DISMISS = 'accounts:localCredentialDismiss'

export type LocalCredentialPrompt = {
  requestId: string
  promptId: string
  provider: CredentialEnrollment['provider']
  actorName: string
  site?: string
}

export type LocalCredentialReply = {
  requestId: string
  credentials: { token: string; email?: string; site?: string } | null
}

export type LocalCredentialPromptBridge = {
  onLocalCredentialPrompt?: (listener: (prompt: LocalCredentialPrompt) => void) => () => void
  onDismissLocalCredentialPrompt?: (listener: (promptId: string) => void) => () => void
  replyLocalCredentialPrompt?: (reply: LocalCredentialReply) => void
}
