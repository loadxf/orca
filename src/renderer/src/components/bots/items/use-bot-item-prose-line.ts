// The item's question in prose as a line the comment box can name. The box never names it unasked
// (typing straight in stays a comment of its own); only an answer begun on its Needs you card does.
import { useState } from 'react'
import type { BotItem } from '../../../../../shared/bots/bot-items'
import {
  botItemProseQuestionLine,
  type BotItemWaitingLine
} from '../../../../../shared/bots/bot-item-question-answers'

export function useBotItemProseLine(item: Pick<BotItem, 'question' | 'status' | 'waitingAsk'>): {
  /** The prose question, once an answer to it began. */
  named: BotItemWaitingLine | null
  /** The box answers `first`, else the prose question, which it names from then on. */
  answer: (first: BotItemWaitingLine | undefined, bind: (id: string) => void) => void
} {
  const [begun, setBegun] = useState<string | null>(null)
  const prose = botItemProseQuestionLine(item)
  return {
    named: prose && prose.eventId === begun ? prose : null,
    answer: (first, bind) => {
      const line = first ?? prose
      if (line === prose && prose) {
        setBegun(prose.eventId)
      }
      if (line) {
        bind(line.id)
      }
    }
  }
}
