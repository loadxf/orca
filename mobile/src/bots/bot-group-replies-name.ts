import type { useMobileTranslation } from '../i18n/use-mobile-translation'

/** The Replies pill's spoken name; a project's room answers as its project's settings say. */
export function botGroupRepliesName(
  t: ReturnType<typeof useMobileTranslation>,
  audience: string,
  projectRoom: boolean
): string {
  return projectRoom
    ? t(
        'bots.groups.repliesProjectRoom',
        'Replies: {{value0}}. Set in Project Settings, under Bots.',
        { value0: audience }
      )
    : t('bots.groups.repliesValue', 'Replies: {{value0}}', { value0: audience })
}
