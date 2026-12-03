import type { BotAgent } from '../bots/bot-record-schemas'

export type ChatNlCommand =
  | { kind: 'switch'; target: string }
  | { kind: 'handoff'; targetBot: string; note?: string }

export type SwitchModelCandidate = {
  agent: BotAgent
  agentLabel: string
  models: readonly { value: string; label: string }[]
}

export type MatchedSwitchModel = {
  agent: BotAgent
  model?: string
  label: string
}

const MAX_NL_COMMAND_LENGTH = 160

// Only intercept concise, explicit imperative commands at the start of a single-line message.
const SWITCH_PATTERN =
  /^(?:please\s+)?(?:switch|change|swap)(?:\s+(?:the\s+)?(?:model|provider|agent))?\s+to\s+([^\n.,;!?]+?)\s*[.!]?$/i

const USE_MODEL_PATTERN = /^(?:please\s+)?use\s+model\s+([^\n.,;!?]+?)\s*[.!]?$/i

const HANDOFF_PATTERN =
  /^(?:please\s+)?(?:hand\s*off|handoff|transfer|pass)(?:\s+(?:this|the\s+chat|session|this\s+chat|this\s+session))?\s+to\s+([^\n:;,!?]+?)(?:\s*(?:[:;-]|and\s+)\s*(.+))?$/i

const AGENT_ALIASES: Readonly<Record<string, BotAgent>> = {
  claude: 'claude',
  'claude code': 'claude',
  anthropic: 'claude',
  codex: 'codex',
  openai: 'codex',
  gemini: 'antigravity',
  antigravity: 'antigravity',
  agy: 'antigravity',
  neon: 'antigravity',
  grok: 'grok',
  opencode: 'opencode',
  copilot: 'copilot',
  kimi: 'kimi',
  cursor: 'cursor',
  hermes: 'hermes',
  kiro: 'kiro',
  goose: 'goose',
  pi: 'pi'
}

const MODEL_FAMILY_AGENTS: readonly { token: string; agent: BotAgent }[] = [
  { token: 'neon', agent: 'antigravity' },
  { token: 'gemini', agent: 'antigravity' },
  { token: 'opus', agent: 'claude' },
  { token: 'sonnet', agent: 'claude' },
  { token: 'haiku', agent: 'claude' },
  { token: 'fable', agent: 'claude' },
  { token: 'gpt', agent: 'codex' },
  { token: 'o3', agent: 'codex' },
  { token: 'o4', agent: 'codex' },
  { token: 'sol', agent: 'codex' },
  { token: 'terra', agent: 'codex' },
  { token: 'luna', agent: 'codex' }
]

export function parseChatNlCommand(raw: string): ChatNlCommand | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_NL_COMMAND_LENGTH || trimmed.includes('\n')) {
    return null
  }
  const handoffMatch = HANDOFF_PATTERN.exec(trimmed)
  if (handoffMatch) {
    const rawTarget = handoffMatch[1]?.trim() ?? ''
    const note = handoffMatch[2]?.trim()
    const targetBot = rawTarget.replace(/^@/, '').trim()
    if (targetBot.length > 0 && targetBot.length <= 64) {
      return note ? { kind: 'handoff', targetBot, note } : { kind: 'handoff', targetBot }
    }
  }
  const switchMatch = SWITCH_PATTERN.exec(trimmed) ?? USE_MODEL_PATTERN.exec(trimmed)
  if (switchMatch) {
    const target = switchMatch[1]?.trim() ?? ''
    if (target.length > 0 && target.length <= 80) {
      return { kind: 'switch', target }
    }
  }
  return null
}

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function matchHandoffBotTarget<T extends { id: string; name: string }>(
  targetBot: string,
  bots: readonly T[]
): T | null {
  const query = normalizeToken(targetBot)
  if (!query) {
    return null
  }
  const exact = bots.find((bot) => normalizeToken(bot.name) === query)
  if (exact) {
    return exact
  }
  const prefixMatches = bots.filter((bot) => normalizeToken(bot.name).startsWith(query))
  return prefixMatches.length === 1 ? prefixMatches[0] : null
}

export function matchSwitchModelTarget(
  target: string,
  candidates: readonly SwitchModelCandidate[]
): MatchedSwitchModel | null {
  const query = normalizeToken(target)
  if (!query || candidates.length === 0) {
    return null
  }
  const queryWords = query.split(' ').filter(Boolean)

  // 1. Exact model value or label match across all available providers.
  for (const candidate of candidates) {
    for (const model of candidate.models) {
      if (
        normalizeToken(model.value) === query ||
        normalizeToken(model.label) === query ||
        normalizeToken(`${candidate.agentLabel} ${model.label}`) === query
      ) {
        return { agent: candidate.agent, model: model.value, label: model.label }
      }
    }
  }

  // 2. Direct agent name/alias match (e.g. "codex", "claude", "neon", "gemini", "grok").
  const directAgent = AGENT_ALIASES[query]
  if (directAgent) {
    const found = candidates.find((candidate) => candidate.agent === directAgent)
    if (found) {
      const matchingModel = found.models.find(
        (model) =>
          normalizeToken(model.label).includes(query) || normalizeToken(model.value).includes(query)
      )
      return matchingModel
        ? { agent: found.agent, model: matchingModel.value, label: matchingModel.label }
        : { agent: found.agent, label: found.agentLabel }
    }
  }
  for (const candidate of candidates) {
    const label = normalizeToken(candidate.agentLabel)
    if (candidate.agent === query || label === query) {
      return { agent: candidate.agent, label: candidate.agentLabel }
    }
  }

  // 3. All query words appear in a model's combined agent + label + value text.
  const wordMatches: MatchedSwitchModel[] = []
  for (const candidate of candidates) {
    for (const model of candidate.models) {
      const haystack = normalizeToken(
        `${candidate.agent} ${candidate.agentLabel} ${model.value} ${model.label}`
      )
      if (queryWords.every((word) => haystack.includes(word))) {
        wordMatches.push({ agent: candidate.agent, model: model.value, label: model.label })
      }
    }
  }
  if (wordMatches.length > 0) {
    return wordMatches[0]
  }

  for (const family of MODEL_FAMILY_AGENTS) {
    if (queryWords.includes(family.token)) {
      const found = candidates.find((candidate) => candidate.agent === family.agent)
      if (found) {
        const model = found.models.find(
          (entry) =>
            normalizeToken(entry.label).includes(family.token) ||
            normalizeToken(entry.value).includes(family.token)
        )
        return model
          ? { agent: found.agent, model: model.value, label: model.label }
          : { agent: found.agent, label: found.agentLabel }
      }
    }
  }

  return null
}
