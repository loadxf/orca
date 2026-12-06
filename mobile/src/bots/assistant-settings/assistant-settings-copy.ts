// The words and counts the assistant's settings pages share, in the window's wording.
import type { Translate } from '../../i18n/mobile-i18n'
import type { PhoneAssistantSettings } from './assistant-settings-operations'

export type AlwaysAllowKind = 'send-outside' | 'shared-work' | 'delete' | 'change-bot' | 'schedule'
export type GatherRoutine = 'brief' | 'summary' | 'triage' | 'prep'
export type AssistantLevel = PhoneAssistantSettings['limits']['level']

export const ALWAYS_ALLOW_KINDS: readonly AlwaysAllowKind[] = [
  'send-outside',
  'shared-work',
  'delete',
  'change-bot',
  'schedule'
]

export const GATHER_ROUTINES: readonly GatherRoutine[] = ['brief', 'summary', 'triage', 'prep']

/** The hour a routine runs at when none was set, as the computer's default. */
export const ROUTINE_DEFAULT_HOURS: Readonly<Record<GatherRoutine, number>> = {
  brief: 8,
  summary: 18,
  triage: 13,
  prep: 0
}

export function alwaysAllowOnCount(settings: PhoneAssistantSettings['alwaysAllow']): number {
  return ALWAYS_ALLOW_KINDS.filter((kind) => settings[kind]?.on === true).length
}

export function routinesOnCount(settings: PhoneAssistantSettings['routines']): number {
  return GATHER_ROUTINES.filter((routine) => settings[routine]?.on === true).length
}

export function alwaysAllowCopy(
  t: Translate,
  kind: AlwaysAllowKind
): { label: string; only: { title: string; placeholder: string; any: string } | null } {
  switch (kind) {
    case 'send-outside':
      return {
        label: t('fork.assistant.always.send', 'Send email, invites, posts and replies as you'),
        only: {
          title: t('fork.assistant.always.sendOnlyTitle', 'Only to'),
          placeholder: t('fork.assistant.always.sendOnly', 'Only to (emails, comma-separated)'),
          any: t('fork.assistant.always.anyone', 'Anyone')
        }
      }
    case 'shared-work':
      return {
        label: t('fork.assistant.always.shared', 'Change shared work (merges, issue states)'),
        only: null
      }
    case 'delete':
      return { label: t('fork.assistant.always.delete', 'Delete things'), only: null }
    case 'change-bot':
      return {
        label: t('fork.assistant.always.bots', 'Change other bots and give them skills'),
        only: {
          title: t('fork.assistant.always.botsOnlyTitle', 'Only these bots'),
          placeholder: t(
            'fork.assistant.always.botsOnly',
            'Only these bots (names, comma-separated)'
          ),
          any: t('fork.assistant.always.anyBot', 'Any bot')
        }
      }
    case 'schedule':
      return {
        label: t('fork.assistant.always.schedule', 'Schedules that run other bots'),
        only: null
      }
  }
}

export function routineLabel(t: Translate, routine: GatherRoutine): string {
  switch (routine) {
    case 'brief':
      return t('fork.assistant.routines.brief', 'Morning brief')
    case 'summary':
      return t('fork.assistant.routines.summary', 'End-of-day summary')
    case 'triage':
      return t('fork.assistant.routines.triage', 'Inbox triage')
    case 'prep':
      return t('fork.assistant.routines.prep', 'Meeting prep, 15 minutes before')
  }
}

export function levelLabel(t: Translate, level: AssistantLevel): string {
  switch (level) {
    case 'messages':
      return t('fork.assistant.limits.levelMessages', 'Message you')
    case 'suggestions':
      return t('fork.assistant.limits.levelSuggestions', 'Only suggest, no banners')
    case 'off':
      return t('fork.assistant.limits.levelOff', 'Stay quiet')
  }
}

/** A comma-separated field's names or addresses, as the window splits them. */
export function splitNarrowing(text: string): string[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
}
