import { useLocalSearchParams } from 'expo-router'
import { ComputerPluginsScreen } from '../src/settings/computer/ComputerPluginsScreen'
import { firstParam } from '../src/navigation/route-param-reader'

export default function ComputerPluginsRoute() {
  const params = useLocalSearchParams<{ hostId?: string | string[] }>()
  const hostId = firstParam(params.hostId) ?? ''
  // Keyed on the computer: another computer's page never shows this one's reads.
  return <ComputerPluginsScreen key={hostId} hostId={hostId} />
}
