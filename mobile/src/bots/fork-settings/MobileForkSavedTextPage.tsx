// A saved owner text as its own page, as the desktop's ForkSavedTextEditor: a bot's agent rules, or a
// project's instructions. The draft follows a change saved elsewhere until it is edited here, and
// leaving with an edit asks first.
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { ListRow } from '../../components/list/ListGroup'
import { TextField } from '../../components/composer-input/TextField'
import { ConfirmContent } from '../../components/sheets/ConfirmModal'
import { useBackClaim } from '../../navigation/use-back-claim'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../../settings/settings-screen-frame'
import { spacing } from '../../theme/mobile-theme'
import { themedStyleSheet, useThemedStyles } from '../../theme/themed-styles'

export function MobileForkSavedTextPage(props: {
  title: string
  placeholder: string
  detail: string
  maxLength: number
  saved: string
  save: (text: string) => Promise<boolean>
  locked: boolean
  busy: boolean
  banner: ReactNode
  onBack: () => void
  /** On a settings screen with its own bar: no sheet header, Save is a row, and the bar's Back calls
   *  the leave this fills, so it asks before a draft is dropped too. */
  embeddedLeave?: RefObject<(() => void) | null>
}) {
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  // Null until edited here, so a save from the desktop or another phone shows at once.
  const [edit, setEdit] = useState<string | null>(null)
  const draft = edit ?? props.saved
  const tooLong = draft.length > props.maxLength
  const dirty = draft !== props.saved
  // One save at a time: a second tap would race the first and read its own write as a conflict.
  const [saving, setSaving] = useState(false)
  const busy = props.busy || saving
  const [confirmingLeave, setConfirmingLeave] = useState(false)
  const leave = () => (dirty ? setConfirmingLeave(true) : props.onBack())
  const embeddedLeave = props.embeddedLeave
  useEffect(() => {
    if (!embeddedLeave) {
      return
    }
    embeddedLeave.current = leave
    return () => {
      embeddedLeave.current = null
    }
  })
  // This page owns Back: it asks before an edit is dropped, as other drafts do.
  useBackClaim(() => {
    if (confirmingLeave) {
      setConfirmingLeave(false)
    } else {
      leave()
    }
    return true
  })
  const save = async () => {
    if (busy) {
      return
    }
    setSaving(true)
    try {
      if (await props.save(draft)) {
        props.onBack()
      }
    } finally {
      setSaving(false)
    }
  }
  if (confirmingLeave) {
    return (
      <ConfirmContent
        title={t('bots.forkSettings.discardTitle', 'Discard changes?')}
        message={t('bots.forkSettings.discardMessage', 'Your edits here will be lost.')}
        confirmLabel={t('bots.forkSettings.discard', 'Discard')}
        cancelLabel={t('bots.forkSettings.keepEditing', 'Keep editing')}
        destructive
        onCancel={() => setConfirmingLeave(false)}
        onConfirm={props.onBack}
      />
    )
  }
  const saveDisabled = props.locked || tooLong || !dirty || busy
  return (
    <>
      {embeddedLeave ? null : (
        <SheetHeader
          title={props.title}
          leading={{ label: t('bots.forkSettings.cancel', 'Cancel'), onPress: leave }}
          trailing={{
            label: t('bots.forkSettings.save', 'Save'),
            onPress: () => void save(),
            disabled: saveDisabled,
            busy
          }}
        />
      )}
      {props.banner}
      <TextField
        accessibilityLabel={props.title}
        value={draft}
        onChangeText={(text) => setEdit(text === props.saved ? null : text)}
        placeholder={props.placeholder}
        multiline
        editable={!props.locked && !busy}
        style={styles.field}
      />
      <SettingsNote error={tooLong}>
        {tooLong
          ? t('bots.forkSettings.rulesTooLong', 'Keep it under {{max}} characters.', {
              max: props.maxLength
            })
          : props.detail}
      </SettingsNote>
      {embeddedLeave ? (
        <SettingsSection>
          <ListRow
            title={t('bots.forkSettings.save', 'Save')}
            accent
            busy={busy}
            disabled={saveDisabled}
            onPress={() => void save()}
            accessibilityRole="button"
          />
        </SettingsSection>
      ) : null}
    </>
  )
}

const stylesSheet = themedStyleSheet(() => ({
  field: { marginTop: spacing.sm, minHeight: 160 }
}))
