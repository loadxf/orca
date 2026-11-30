// A small picker over a few fixed choices and a project's bots (at most 32), for the hierarchy rows.
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select'

export type ForkBotChoice = { value: string; label: string }

export function ForkBotChoiceSelect({
  value,
  choices,
  ariaLabel,
  onChange,
  disabled
}: {
  value: string
  choices: readonly ForkBotChoice[]
  ariaLabel: string
  onChange: (value: string) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger size="xs" aria-label={ariaLabel} className="max-w-48 min-w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="end" sideOffset={4}>
        {choices.map((choice) => (
          <SelectItem key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
