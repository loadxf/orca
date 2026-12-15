import type { Bot } from '../../../../shared/bot-types'
import {
  BotLaunchSchema,
  botLaunchFromChoices,
  botLaunchWithPicks
} from '../../../../shared/bots/bot-launch'
import type { BotUpdateParams } from '../../../../shared/rpc-contract/bots-params'
import type { AgentModelCatalogService } from '../../../native-chat/agent-model-catalog/agent-model-catalog-service-contract'
import { InvalidArgumentError } from '../core'

export async function resolveBotLaunchSelection(
  runtime: {
    structuredAgentModelCatalog: () => Promise<
      Pick<AgentModelCatalogService, 'read'> | null | undefined
    >
  },
  bot: Bot,
  selection: NonNullable<BotUpdateParams['launchSelection']>
) {
  const catalog = await runtime.structuredAgentModelCatalog()
  const listing = await catalog?.read({ agent: bot.agent, waitForListing: true })
  if (!listing || listing.origin === 'unknown') {
    throw new InvalidArgumentError('Orca could not verify the models available to this bot.')
  }
  const modelId = selection.model ?? bot.launch?.model
  const model = listing.models.find((row) => (modelId ? row.id === modelId : row.isDefault))
  if (!model) {
    throw new InvalidArgumentError('Choose a model listed for this bot’s agent.')
  }
  const efforts =
    model.effortsKnown === false ? [] : [...model.efforts, ...(model.chatEfforts ?? [])]
  if (selection.effort !== undefined && !efforts.some(({ value }) => value === selection.effort)) {
    throw new InvalidArgumentError('Choose an effort listed for this model.')
  }
  const priorModel = bot.launch?.model ?? listing.models.find((row) => row.isDefault)?.id
  let base = bot.launch
  if (base && priorModel !== model.id) {
    const priorOptions = base.options
    const options: Record<string, string> = {}
    if (priorOptions?.effort && efforts.some(({ value }) => value === priorOptions.effort)) {
      options.effort = priorOptions.effort
    }
    if (priorOptions?.fastMode !== undefined && model.supportsFastMode === true) {
      options.fastMode = priorOptions.fastMode
    }
    base = botLaunchFromChoices({ model: model.id, options })
  }
  const launch =
    modelId === undefined && selection.effort !== undefined
      ? botLaunchFromChoices({ options: { ...base?.options, effort: selection.effort } })
      : botLaunchWithPicks(base, [
          { modelId: model.id, optionId: 'model', value: model.id },
          ...(selection.effort === undefined
            ? []
            : [{ modelId: model.id, optionId: 'effort', value: selection.effort }])
        ])
  if (
    !BotLaunchSchema.safeParse(launch).success ||
    (modelId !== undefined && launch?.model !== model.id) ||
    (selection.effort !== undefined && launch?.options?.effort !== selection.effort)
  ) {
    throw new InvalidArgumentError('This model or effort cannot be saved as a bot launch setting.')
  }
  return launch
}
