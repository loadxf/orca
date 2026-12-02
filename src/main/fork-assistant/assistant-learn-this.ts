// Plan 9.1 (A50): "Learn this". The owner presses it and Orca asks the assistant, in its ongoing chat,
// to turn what they just did together into a skill of its own.
import { runtimeBotChats } from '../bots/bot-chat-session'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { recordActivity } from './assistant-activity'
import { assistantBotId } from './assistant-mark'

export const LEARN_THIS =
  'Learn this: turn what we just did together into a skill of yours, so next time you can do it without me explaining. Write it to skills/<short-name>/SKILL.md with a one-line description, the steps, the commands, and what to check at the end. Tell me its name when it is saved.'

export async function learnThis(runtime: OrcaRuntimeService): Promise<void> {
  const assistant = assistantBotId()
  if (!assistant) {
    throw new Error('There is no assistant on this computer.')
  }
  await runtimeBotChats(runtime).sendToChat(assistant, LEARN_THIS)
  recordActivity({ line: 'You asked it to learn what you just did as a skill' })
}
