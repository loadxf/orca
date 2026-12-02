// The "Join project?" card (plan 5.2, decision 13): a bot asked to file its chat under a project it is
// not assigned to, and nothing the owner typed at the desktop named that project. Only the owner's
// Approve on the card adds the bot.
import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type {
  AgentJournalItemBody,
  AgentJournalPlainStatusItem
} from '../agent-session/journal/agent-session-journal-types'

export const FORK_PROJECT_JOIN_PRESENTATION = 'fork-project-join'

export const ForkProjectJoinCardSchema = lazyZodSchema(() =>
  z.object({
    botId: z.string().min(1),
    /** The host's record of the request, which Approve acts on. */
    offerId: z.string().min(1),
    projectId: z.string().min(1),
    projectName: z.string()
  })
)

export type ForkProjectJoinCard = z.infer<typeof ForkProjectJoinCardSchema>

export const ForkApproveProjectJoin = lazyZodSchema(() =>
  z.object({ offerId: z.string().min(1).max(128) })
)

/** The status line carrying the card; its text is what a client that can't draw it shows. */
export function forkProjectJoinBody(
  card: ForkProjectJoinCard,
  botName: string
): AgentJournalPlainStatusItem & { forkProjectJoin: ForkProjectJoinCard } {
  return {
    kind: 'status',
    text: `${botName} asks to join ${card.projectName}. Approve it in Orca on this computer.`,
    presentation: FORK_PROJECT_JOIN_PRESENTATION,
    forkProjectJoin: card
  }
}

/** The card on a journal item, or null when it carries none or one this build can't read. */
export function forkProjectJoinOf(body: AgentJournalItemBody): ForkProjectJoinCard | null {
  if (!('forkProjectJoin' in body)) {
    return null
  }
  const parsed = ForkProjectJoinCardSchema.safeParse(body.forkProjectJoin)
  return parsed.success ? parsed.data : null
}
