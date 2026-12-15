export type BotSoulView = {
  approved: { revision: string; text: string | null } | null
  storeAvailable: boolean
  disk: { text: string | null; signature: string | null } | null
}
