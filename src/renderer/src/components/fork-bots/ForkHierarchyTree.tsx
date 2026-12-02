// The project's hierarchy as a tree under the owner (plan 8.1): the leader first, then each bot that
// reports to no bot, with the bots that report to each nested under it.
import { useTranslate } from '@/i18n/use-translate'
import { BotAvatar } from '../bots/BotAvatar'
import type { Bot } from '../../../../shared/bot-types'
import {
  hierarchyTree,
  type ForkHierarchy,
  type ForkHierarchyNode
} from '../../../../shared/fork-bots/fork-hierarchy'

function TreeNodes({
  nodes,
  bots
}: {
  nodes: readonly ForkHierarchyNode[]
  bots: readonly Bot[]
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <ul className="ml-2.5 border-l border-border pl-3">
      {nodes.map((node) => {
        const bot = bots.find((entry) => entry.id === node.botId)
        return (
          <li key={node.botId}>
            <div className="flex min-h-7 items-center gap-2 text-sm">
              {bot ? <BotAvatar bot={bot} className="size-5 rounded-[5px] text-3xs" /> : null}
              <span className="min-w-0 truncate">{bot?.name ?? node.botId}</span>
              {node.leader ? (
                <span className="text-xs text-muted-foreground">
                  {t('fork.bots.hierarchy.leads', 'Leader')}
                </span>
              ) : null}
            </div>
            {node.reports.length > 0 ? <TreeNodes nodes={node.reports} bots={bots} /> : null}
          </li>
        )
      })}
    </ul>
  )
}

export function ForkHierarchyTree({
  hierarchy,
  bots
}: {
  hierarchy: ForkHierarchy
  bots: readonly Bot[]
}): React.JSX.Element {
  const t = useTranslate()
  const nodes = hierarchyTree(
    hierarchy,
    bots.map((bot) => bot.id)
  )
  return (
    <div
      role="group"
      aria-label={t('fork.bots.hierarchy.tree', 'Hierarchy as a tree')}
      className="rounded-md border border-border px-3 py-2"
    >
      <div className="flex min-h-7 items-center text-sm font-medium">
        {t('fork.bots.hierarchy.you', 'You')}
      </div>
      <TreeNodes nodes={nodes} bots={bots} />
    </div>
  )
}
