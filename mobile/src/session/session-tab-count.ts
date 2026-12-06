import type { Translate } from '../i18n/mobile-i18n'
import {
  countMobileSessionDesktopTabs,
  type MobileSessionTabSummary
} from './tabs/mobile-session-tab-rows'

/** What the tab count button shows: the chat's tabs, and how many others need you on its corner. */
export function sessionTabCount(
  tabs: readonly MobileSessionTabSummary[],
  activeTabId: string | null,
  /** Others in the sidebar that need you, e.g. a bot's items. */
  alsoNeedYou: number
): { count: number; needYou: number } {
  return {
    count: countMobileSessionDesktopTabs(tabs),
    needYou:
      countMobileSessionDesktopTabs(
        tabs.filter((row) => row.tab.id !== activeTabId && row.group === 'needs-you')
      ) + alsoNeedYou
  }
}

/** The tab count button's spoken name, wherever it is drawn. */
export function sessionTabCountLabel(t: Translate, count: number, needYou: number): string {
  const countLabel =
    count === 1
      ? t('session.tabBar.oneTab', '1 tab')
      : t('session.tabBar.tabCount', '{{count}} tabs', { count })
  if (needYou <= 0) {
    return countLabel
  }
  const needYouLabel =
    needYou === 1
      ? t('session.tabBar.needYou_one', '{{count}} needs you', { count: needYou })
      : t('session.tabBar.needYou_other', '{{count}} need you', { count: needYou })
  return `${countLabel}, ${needYouLabel}`
}
