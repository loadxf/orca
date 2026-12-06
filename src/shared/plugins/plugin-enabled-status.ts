import type { PluginHostListEntry } from './plugin-list-entry'

/** The user has it switched on; a crashed plugin still counts, so the switch can turn it off. */
export function isPluginEnabled(plugin: Pick<PluginHostListEntry, 'status'>): boolean {
  return (
    plugin.status === 'running' ||
    plugin.status === 'restarting' ||
    plugin.status === 'idle' ||
    plugin.status === 'errored'
  )
}
