// One whole number of the assistant's settings, typed on its own page (an hour, a daily cap): Save
// stays off until the number is in range, so the computer never gets a value it would set back.
import { useState, type ReactNode } from 'react'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { TextField } from '../../components/composer-input/TextField'
import { useBackClaim } from '../../navigation/use-back-claim'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsNote } from '../../settings/settings-screen-frame'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'

export function MobileAssistantNumberPage(props: {
  title: string
  detail: string
  saved: number
  min: number
  max: number
  locked: boolean
  banner: ReactNode
  save: (value: number) => Promise<boolean>
  onBack: () => void
}) {
  const t = useMobileTranslation()
  const styles = useThemedStyles(stylesSheet)
  const [draft, setDraft] = useState(String(props.saved))
  const [saving, setSaving] = useState(false)
  useBackClaim(() => {
    props.onBack()
    return true
  })
  const typed = draft.trim() === '' ? Number.NaN : Number(draft)
  const valid = Number.isInteger(typed) && typed >= props.min && typed <= props.max
  const save = async () => {
    if (!valid || saving) {
      return
    }
    setSaving(true)
    try {
      if (await props.save(typed)) {
        props.onBack()
      }
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <SheetHeader
        title={props.title}
        leading={{ label: t('bots.forkSettings.cancel', 'Cancel'), onPress: props.onBack }}
        trailing={{
          label: t('bots.forkSettings.save', 'Save'),
          onPress: () => void save(),
          disabled: props.locked || !valid || typed === props.saved,
          busy: saving
        }}
      />
      {props.banner}
      <TextField
        accessibilityLabel={props.title}
        value={draft}
        onChangeText={setDraft}
        keyboardType="number-pad"
        editable={!props.locked && !saving}
        style={styles.field}
      />
      <SettingsNote error={draft.trim() !== '' && !valid}>
        {draft.trim() !== '' && !valid
          ? t(
              'fork.assistant.settings.numberRange',
              'Enter a whole number from {{min}} to {{max}}.',
              {
                min: props.min,
                max: props.max
              }
            )
          : props.detail}
      </SettingsNote>
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  field: { marginTop: spacing.sm }
}))
