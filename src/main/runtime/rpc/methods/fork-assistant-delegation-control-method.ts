import { DelegationControlProposal } from '../../../../shared/fork-assistant/delegation-control-approval'
import { proposeDelegationControl } from '../../../fork-assistant/assistant-delegation-approval'
import { defineMethod } from '../core'

export const DELEGATION_CONTROL_METHOD = defineMethod({
  name: 'bots.fork.proposeDelegationControl',
  permission: 'settings-write',
  params: DelegationControlProposal,
  handler: proposeDelegationControl
})
