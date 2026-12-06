import { ListRow } from '../components/list/ListGroup'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { SettingsEmptyRow } from './settings-screen-frame'
import type { SettingsHostRead } from './use-settings-host-read'

/** The rows a section shows before its read lands: still reading, or why it failed and Retry. */
export function SettingsReadPending(props: {
  read: SettingsHostRead<unknown>
  loading: string
  failed: string
}) {
  const t = useMobileTranslation()
  if (props.read.error === null) {
    return <SettingsEmptyRow>{props.loading}</SettingsEmptyRow>
  }
  return (
    <>
      <SettingsEmptyRow>
        {props.read.error ? `${props.failed} ${props.read.error}` : props.failed}
      </SettingsEmptyRow>
      <ListRow
        title={t('settings.computer.retry', 'Retry')}
        accent
        onPress={props.read.retry}
        accessibilityRole="button"
      />
    </>
  )
}
