import { useLocalSearchParams } from 'expo-router'
import { ComputerProjectsScreen } from '../src/settings/computer/ComputerProjectsScreen'
import { firstParam } from '../src/navigation/route-param-reader'

export default function ComputerProjectsRoute() {
  const params = useLocalSearchParams<{ hostId?: string | string[] }>()
  const hostId = firstParam(params.hostId) ?? ''
  // Keyed on the computer: another computer's page never shows this one's reads.
  return <ComputerProjectsScreen key={hostId} hostId={hostId} />
}
