// What powers it, as the window's: the agent its chats with no tools run on, and the provider check,
// two short chats on its provider whose result shows line by line.
import { useState } from 'react'
import { Check, X } from 'lucide-react-native'
import { BOT_AGENTS } from '../../../../src/shared/bots/bot-record-schemas'
import { ListRow } from '../../components/list/ListGroup'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { ChoiceRows, DrillRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useBackClaim } from '../../navigation/use-back-claim'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsNote, SettingsSection } from '../../settings/settings-screen-frame'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'
import { botAgentLabel } from '../mobile-bot-sheet-copy'
import type { AssistantSettingsPageProps } from './use-mobile-assistant-settings'

const OWN = 'own'

export function MobileAssistantPowersPage(props: AssistantSettingsPageProps) {
  const t = useMobileTranslation()
  const colors = useMobileColors()
  const [picking, setPicking] = useState(false)
  useBackClaim(
    picking
      ? () => {
          setPicking(false)
          return true
        }
      : null
  )
  const agent = props.settings.toolFreeAgent
  const check = props.settings.providerCheck
  const checking = props.providerCheck.running

  if (picking) {
    return (
      <>
        <SheetHeader
          title={t('fork.assistant.check.toolFree', 'Its chats with no tools run on')}
          onBack={{
            label: t('fork.assistant.check.title', 'What powers it'),
            onPress: () => setPicking(false)
          }}
        />
        {props.banner}
        <ChoiceRows
          choices={[
            { id: OWN, label: t('fork.assistant.check.ownAgent', 'Its own agent') },
            ...BOT_AGENTS.map((id) => ({ id, label: botAgentLabel(id) }))
          ]}
          selected={agent ?? OWN}
          disabled={props.locked}
          onSelect={(id) => {
            const picked = BOT_AGENTS.find((each) => each === id) ?? null
            void props
              .save({ method: 'bots.fork.setAssistantToolFreeAgent', params: { agent: picked } })
              .then((ok) => ok && setPicking(false))
          }}
        />
        <SettingsNote>
          {t(
            'fork.assistant.settings.toolFreeDetail',
            'Its outside chats, routines and nightly review run with no tools. Pick another agent for them when its own provider can run a tool without asking.'
          )}
        </SettingsNote>
      </>
    )
  }

  return (
    <>
      <SheetHeader
        title={t('fork.assistant.check.title', 'What powers it')}
        onBack={props.onBack}
      />
      {props.banner}
      <SettingsSection first>
        <DrillRow
          label={t('fork.assistant.check.toolFree', 'Its chats with no tools run on')}
          value={agent ? botAgentLabel(agent) : t('fork.assistant.check.ownAgent', 'Its own agent')}
          disabled={props.locked}
          onPress={() => setPicking(true)}
        />
      </SettingsSection>
      <SettingsSection
        title={t('fork.assistant.settings.providerCheck', 'Provider check')}
        footer={
          check
            ? undefined
            : t(
                'fork.assistant.check.none',
                'Not checked yet. Check runs two short chats on its provider.'
              )
        }
      >
        {(check?.lines ?? []).map((line) => (
          <ListRow
            key={line.name}
            leading={
              line.ok ? (
                <Check size={16} color={colors.statusGreen} />
              ) : (
                <X size={16} color={colors.statusRed} />
              )
            }
            title={line.name}
            wrapTitle
            subtitle={line.detail}
            subtitleLines={3}
          />
        ))}
        <ListRow
          title={
            checking
              ? t('fork.assistant.check.running', 'Checking…')
              : t('fork.assistant.check.run', 'Check')
          }
          accent
          busy={checking}
          disabled={props.locked || checking}
          onPress={props.providerCheck.run}
          accessibilityRole="button"
        />
      </SettingsSection>
    </>
  )
}
