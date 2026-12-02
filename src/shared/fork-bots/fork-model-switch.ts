// The divider a chat shows where it continued on another agent (plan 5.7).
/** What the chat's divider names: the agent it left and the agent and model it continues on. */
export type ForkModelSwitch = { fromAgent: string; agent: string; model?: string }

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 512

export function readForkModelSwitch(value: unknown): ForkModelSwitch | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const fields: Record<string, unknown> = { ...value }
  if (!isName(fields.fromAgent) || !isName(fields.agent)) {
    return null
  }
  return {
    fromAgent: fields.fromAgent,
    agent: fields.agent,
    ...(isName(fields.model) ? { model: fields.model } : {})
  }
}
