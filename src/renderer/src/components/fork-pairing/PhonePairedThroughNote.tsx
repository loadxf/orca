import { useTranslate } from '@/i18n/use-translate'
import type { PhonePairedThrough } from '../../../../shared/fork-pairing/phone-paired-through'

/** Says which paired computer a phone came through, so it is not taken for one paired here. */
export function PhonePairedThroughNote({
  pairedThrough,
  className = 'text-muted-foreground text-xs'
}: {
  pairedThrough: PhonePairedThrough
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className={className}>
      {pairedThrough.kind === 'added-by-computer'
        ? t(
            'fork.pairing.devices.addedByComputer',
            'Added by {{computer}}, a paired computer. It can’t act as you.',
            { computer: pairedThrough.computer }
          )
        : t(
            'fork.pairing.devices.linkFromComputerTerminal',
            'Paired with a link made in a terminal {{computer}} opened. It can’t act as you.',
            { computer: pairedThrough.computer }
          )}
    </div>
  )
}
