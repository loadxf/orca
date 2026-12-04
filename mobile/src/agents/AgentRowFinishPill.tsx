import { MobileChatFinishPill } from '../fork-bots/MobileChatFinishPill'
import { useHostClient } from '../transport/connection/host-client-hooks'

/** Finish on a Home list's agent row, which spans computers: it finishes through the row's own. */
export function AgentRowFinishPill({ hostId, sessionId }: { hostId: string; sessionId: string }) {
  const { client } = useHostClient(hostId)
  return <MobileChatFinishPill client={client} sessionId={sessionId} />
}
