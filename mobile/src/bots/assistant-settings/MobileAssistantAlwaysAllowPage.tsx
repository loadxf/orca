// Always allow, as the window's: per kind, whether the assistant does it without asking you first,
// and for sending and changing bots, only to whom or which bots.
import { useState } from 'react'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { DrillRow, SwitchRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsSection } from '../../settings/settings-screen-frame'
import { MobileForkSavedTextPage } from '../fork-settings/MobileForkSavedTextPage'
import {
  ALWAYS_ALLOW_KINDS,
  alwaysAllowCopy,
  splitNarrowing,
  type AlwaysAllowKind
} from './assistant-settings-copy'
import type { AssistantSettingsPageProps } from './use-mobile-assistant-settings'

// The window's field has no limit; this keeps one page of addresses or names.
const NARROWING_MAX_LENGTH = 4000

export function MobileAssistantAlwaysAllowPage(props: AssistantSettingsPageProps) {
  const t = useMobileTranslation()
  const [narrowing, setNarrowing] = useState<AlwaysAllowKind | null>(null)
  const current = props.settings.alwaysAllow
  // One kind at a time; a switch leaves `only` out so the computer keeps that kind's saved list.
  const write = (kind: AlwaysAllowKind, on: boolean, only?: string[]) =>
    props.save({
      method: 'bots.fork.setAssistantAlwaysAllow',
      params: { kind, on, ...(only === undefined ? {} : { only }) }
    })

  if (narrowing) {
    const copy = alwaysAllowCopy(t, narrowing).only
    const entry = current[narrowing]
    return (
      <MobileForkSavedTextPage
        title={copy?.title ?? ''}
        placeholder={copy?.placeholder ?? ''}
        detail={t(
          'fork.assistant.always.onlyDetail',
          'Separate them with commas. Leave it empty to allow every one.'
        )}
        maxLength={NARROWING_MAX_LENGTH}
        saved={entry?.only.join(', ') ?? ''}
        save={(text) => write(narrowing, true, splitNarrowing(text))}
        locked={props.locked}
        busy={false}
        banner={props.banner}
        onBack={() => setNarrowing(null)}
      />
    )
  }

  return (
    <>
      <SheetHeader title={t('fork.assistant.always.title', 'Always allow')} onBack={props.onBack} />
      {props.banner}
      <SettingsSection
        first
        footer={t(
          'fork.assistant.always.note',
          'It does these without asking and lists them under What it did. Never for anything that began with someone else.'
        )}
      >
        {ALWAYS_ALLOW_KINDS.flatMap((kind) => {
          const copy = alwaysAllowCopy(t, kind)
          const entry = current[kind]
          const on = entry?.on === true
          const only = entry?.only ?? []
          return [
            <SwitchRow
              key={kind}
              label={copy.label}
              value={on}
              disabled={props.locked}
              onChange={(next) => void write(kind, next)}
            />,
            ...(copy.only && on
              ? [
                  <DrillRow
                    key={`${kind}-only`}
                    label={copy.only.title}
                    value={only.length > 0 ? only.join(', ') : copy.only.any}
                    detail
                    disabled={props.locked}
                    onPress={() => setNarrowing(kind)}
                  />
                ]
              : [])
          ]
        })}
      </SettingsSection>
    </>
  )
}
