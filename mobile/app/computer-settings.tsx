import { useLocalSearchParams } from 'expo-router'
import { ComputerSettingsScreen } from '../src/settings/computer/ComputerSettingsScreen'
import { firstParam } from '../src/navigation/route-param-reader'

export default function ComputerSettingsRoute() {
  const params = useLocalSearchParams<{ hostId?: string | string[] }>()
  const hostId = firstParam(params.hostId) ?? ''
  // Keyed on the computer: another computer's page never shows this one's reads.
  return <ComputerSettingsScreen key={hostId} hostId={hostId} />
}
