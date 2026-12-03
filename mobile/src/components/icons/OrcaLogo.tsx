import Svg, { Path } from 'react-native-svg'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

type Props = {
  size?: number
  color?: string
}

const SYMBOL_WIDTH = 20
const SYMBOL_HEIGHT = 14
// Orca Pixel master symbol; even-odd fill cuts out the eye and belly.
const SYMBOL_PATH =
  'M8.5 0 L11 0 L11 1 L12 1 L12 2 L13.5 2 L13.5 3.5 L18 3.5 L18 4.5 L19 4.5 L19 5.5 L20 5.5 L20 10 L19 10 L19 11 L17.5 11 L17.5 12 L14 12 L14 13 L12 13 L12 14 L9 14 L9 12 L6 12 L6 11 L5 11 L5 10.5 L3.5 10.5 L3.5 11.5 L2 11.5 L2 12 L0 12 L0 10 L1 10 L1 7.5 L0 7.5 L0 5 L2 5 L2 6 L4 6 L4 7 L5 7 L5 6 L6 6 L6 5 L7 5 L7 4 L9.5 4 L9.5 2 L8.5 2 Z M13 5.5 L17 5.5 L17 7 L13 7 Z M10 8.5 L19.25 8.5 L19.25 9.25 L18.5 9.25 L18.5 10 L17 10 L17 11 L13.5 11 L13.5 12.25 L11.25 12.25 L11.25 11 L6.25 11 L6.25 10.25 L5.25 10.25 L5.25 9.5 L10 9.5 Z'

export function OrcaLogo({ size = 24, color: colorProp }: Props) {
  const colors = useMobileColors()
  const color = colorProp ?? colors.textPrimary
  const width = (size * SYMBOL_WIDTH) / SYMBOL_HEIGHT
  return (
    <Svg width={width} height={size} viewBox={`0 0 ${SYMBOL_WIDTH} ${SYMBOL_HEIGHT}`}>
      <Path fill={color} fillRule="evenodd" d={SYMBOL_PATH} />
    </Svg>
  )
}
