// Quiet hours and limits, as the window's: how much it says unasked, its quiet hours, its daily caps,
// and a review of the day's chats on demand.
import { useState } from 'react'
import { ListRow } from '../../components/list/ListGroup'
import { SheetHeader } from '../../components/nav-bar/SheetHeader'
import { mobileForkActionErrorText } from '../../fork-bots/mobile-fork-chat-actions'
import { ChoiceRows, DrillRow } from '../../host-screen/workspace-options/workspace-option-rows'
import { useBackClaim } from '../../navigation/use-back-claim'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import { SettingsSection } from '../../settings/settings-screen-frame'
import { runAssistantReviewNow, type PhoneAssistantLimits } from './assistant-settings-operations'
import { levelLabel, type AssistantLevel } from './assistant-settings-copy'
import { MobileAssistantNumberPage } from './MobileAssistantNumberPage'
import type { AssistantSettingsPageProps } from './use-mobile-assistant-settings'

type LimitsValue = Pick<
  PhoneAssistantLimits,
  'level' | 'quietFrom' | 'quietUntil' | 'messagesPerDay' | 'routineRunsPerDay' | 'reviewRunsPerDay'
>
type NumberKey = Exclude<keyof LimitsValue, 'level'>
const LEVELS: readonly AssistantLevel[] = ['messages', 'suggestions', 'off']

export function MobileAssistantLimitsPage(props: AssistantSettingsPageProps) {
  const t = useMobileTranslation()
  const [editing, setEditing] = useState<NumberKey | 'level' | null>(null)
  const [reviewing, setReviewing] = useState(false)
  useBackClaim(
    editing === 'level'
      ? () => {
          setEditing(null)
          return true
        }
      : null
  )
  const limits = props.settings.limits
  // Only the fields the computer takes; it refuses anything else.
  const kept = (): LimitsValue => ({
    level: limits.level,
    quietFrom: limits.quietFrom,
    quietUntil: limits.quietUntil,
    messagesPerDay: limits.messagesPerDay,
    routineRunsPerDay: limits.routineRunsPerDay,
    reviewRunsPerDay: limits.reviewRunsPerDay
  })
  const write = (next: LimitsValue) =>
    props.save({ method: 'bots.fork.setAssistantLimits', params: { limits: next } })
  const numbers: { key: NumberKey; label: string; max: number; detail: string }[] = [
    {
      key: 'quietFrom',
      label: t('fork.assistant.limits.quietFrom', 'Quiet from (hour, 0–23)'),
      max: 23,
      detail: t(
        'fork.assistant.settings.quietDetail',
        'No banners or pushes it causes in quiet hours.'
      )
    },
    {
      key: 'quietUntil',
      label: t('fork.assistant.limits.quietUntil', 'Quiet until (hour, 0–23)'),
      max: 23,
      detail: t(
        'fork.assistant.settings.quietDetail',
        'No banners or pushes it causes in quiet hours.'
      )
    },
    {
      key: 'messagesPerDay',
      label: t('fork.assistant.limits.messages', 'Messages to you a day'),
      max: 1000,
      detail: t('fork.assistant.settings.capDetail', 'It stops for the day once it reaches this.')
    },
    {
      key: 'routineRunsPerDay',
      label: t('fork.assistant.limits.routines', 'Routine runs a day'),
      max: 1000,
      detail: t('fork.assistant.settings.capDetail', 'It stops for the day once it reaches this.')
    },
    {
      key: 'reviewRunsPerDay',
      label: t('fork.assistant.limits.reviews', 'Review runs a day'),
      max: 1000,
      detail: t('fork.assistant.settings.capDetail', 'It stops for the day once it reaches this.')
    }
  ]
  const reviewNow = async () => {
    if (!props.client || reviewing) {
      return
    }
    setReviewing(true)
    try {
      const lines = await runAssistantReviewNow(props.client)
      props.showToast(
        lines.length > 0
          ? lines.join(' ')
          : t('fork.assistant.review.nothing', 'Nothing new to review.'),
        3000
      )
    } catch (error) {
      props.showToast(
        mobileForkActionErrorText(
          error,
          t('bots.errors.generic', 'Something went wrong. Try again.'),
          t
        ),
        2400
      )
    } finally {
      setReviewing(false)
    }
  }

  const number = numbers.find((entry) => entry.key === editing)
  if (number) {
    return (
      <MobileAssistantNumberPage
        title={number.label}
        detail={number.detail}
        saved={limits[number.key]}
        min={0}
        max={number.max}
        locked={props.locked}
        banner={props.banner}
        save={(value) => {
          const next = kept()
          next[number.key] = value
          return write(next)
        }}
        onBack={() => setEditing(null)}
      />
    )
  }
  if (editing === 'level') {
    return (
      <>
        <SheetHeader
          title={t('fork.assistant.limits.level', 'Unasked, it may')}
          onBack={{
            label: t('fork.assistant.limits.title', 'Quiet hours and limits'),
            onPress: () => setEditing(null)
          }}
        />
        {props.banner}
        <ChoiceRows
          choices={LEVELS.map((id) => ({ id, label: levelLabel(t, id) }))}
          selected={limits.level}
          disabled={props.locked}
          onSelect={(level) =>
            void write({ ...kept(), level }).then((ok) => ok && setEditing(null))
          }
        />
      </>
    )
  }
  return (
    <>
      <SheetHeader
        title={t('fork.assistant.limits.title', 'Quiet hours and limits')}
        onBack={props.onBack}
      />
      {props.banner}
      <SettingsSection first>
        <DrillRow
          label={t('fork.assistant.limits.level', 'Unasked, it may')}
          value={levelLabel(t, limits.level)}
          disabled={props.locked}
          onPress={() => setEditing('level')}
        />
        {numbers.map((entry) => (
          <DrillRow
            key={entry.key}
            label={entry.label}
            value={String(limits[entry.key])}
            disabled={props.locked}
            onPress={() => setEditing(entry.key)}
          />
        ))}
      </SettingsSection>
      <SettingsSection
        footer={t(
          'fork.assistant.settings.reviewDetail',
          'It reviews your chats each night to learn. This runs it now, within today’s review runs.'
        )}
      >
        <ListRow
          title={
            reviewing
              ? t('fork.assistant.review.running', 'Reviewing…')
              : t('fork.assistant.review.now', 'Review chats now')
          }
          accent
          busy={reviewing}
          disabled={props.locked || reviewing}
          onPress={() => void reviewNow()}
          accessibilityRole="button"
        />
      </SettingsSection>
    </>
  )
}
