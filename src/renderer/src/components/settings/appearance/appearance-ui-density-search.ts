import type { SettingsSearchEntry } from '../search/settings-search'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const getUiDensityEntries = createLocalizedCatalog((): SettingsSearchEntry[] => [
  {
    title: translate('fork.density.title', 'Density'),
    description: translate(
      'fork.density.description',
      'How much room rows and lists take in the sidebar, Settings and chats. Text size stays as set.'
    ),
    keywords: [
      ...translateSearchKeyword('fork.density.keywords.compact', 'compact'),
      ...translateSearchKeyword('fork.density.keywords.comfortable', 'comfortable'),
      ...translateSearchKeyword('fork.density.keywords.padding', 'padding'),
      ...translateSearchKeyword('fork.density.keywords.spacing', 'spacing')
    ]
  }
])
