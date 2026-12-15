import type { SqlAgentSessionJournal } from '../../agent-session-journal/journal-sql-store'
import { structuredAgentSessionCommandRunning } from '../operations/structured-agent-session-command-turn'
import { selectableStructuredSubmission } from './structured-agent-session-input-selection'
import type { StructuredAgentSessionDeliveryLoop } from './structured-agent-session-delivery-loop'
import type { StructuredAgentSessionDeliveryLoopDeps } from './structured-agent-session-delivery-loop-deps'

export function createStructuredAgentSessionCommitWake(
  loop: Pick<StructuredAgentSessionDeliveryLoop, 'acceptsWake' | 'wake'>,
  input: Pick<
    StructuredAgentSessionDeliveryLoopDeps,
    'serialize' | 'trackStart' | 'logger' | 'deliveryOrder' | 'currentWork'
  >
): (sessionId: string, journal: SqlAgentSessionJournal) => void {
  const queued = new Set<string>()
  return (sessionId, journal) => {
    if (!loop.acceptsWake() || queued.has(sessionId)) {
      return
    }
    queued.add(sessionId)
    const wake = input.serialize(sessionId, async () => {
      queued.delete(sessionId)
      if (!loop.acceptsWake()) {
        return
      }
      await input.deliveryOrder.reconcile(sessionId, journal)
      const work = await input.currentWork(sessionId)
      if (
        work &&
        !structuredAgentSessionCommandRunning(work) &&
        (await selectableStructuredSubmission(journal, work))
      ) {
        void loop.wake(sessionId)
      }
    })
    void input.trackStart(wake).catch((error: unknown) => {
      input.logger.warn('waking the delivery loop after a commit failed', {
        scope: 'delivery-wake',
        sessionId,
        error
      })
    })
  }
}
