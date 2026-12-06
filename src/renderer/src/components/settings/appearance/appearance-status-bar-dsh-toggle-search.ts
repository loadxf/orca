import type { StatusBarItem } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export function getDshStatusBarToggleSearchEntry(): {
  id: StatusBarItem
  title: string
  description: string
  keywords: string[]
  toggleDescription: string
} {
  return {
    id: 'dsh',
    title: translate('fork.usage.dsh.toggleTitle', 'DeepSeek usage'),
    description: translate(
      'fork.usage.dsh.toggleSearchDescription',
      'Show the DeepSeek account balance in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.896eb53fd4',
        'status bar'
      ),
      ...translateSearchKeyword('fork.usage.dsh.keyword', 'deepseek'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.00a028f25f', 'usage')
    ],
    toggleDescription: translate(
      'fork.usage.dsh.toggleDescription',
      'Show the balance of the DeepSeek account DeepSeek Harness signs in with.'
    )
  }
}
