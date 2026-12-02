// Plan 5.4: every Orca command is classified once. A new command upstream adds fails here until it is
// put on the ask-first list or among the free ones.
import { describe, expect, it } from 'vitest'
import { eraseRpcMethods } from '../runtime/rpc/core'
import { ALL_RPC_METHODS } from '../runtime/rpc/methods/rpc-method-registry'
import { ASK_FIRST_COMMANDS } from './ask-first-commands'
import { FREE_COMMANDS, classifyCommand } from './command-classification'

const allNames = eraseRpcMethods(ALL_RPC_METHODS).map((method) => method.name)

describe('ask-first classification of Orca commands', () => {
  it('classifies every command, so an unclassified one fails', () => {
    expect(allNames.filter((name) => classifyCommand(name).kind === 'unclassified')).toEqual([])
    expect(classifyCommand('bots.someNewCommand').kind).toBe('unclassified')
  })

  it('names only commands that exist', () => {
    const known = new Set(allNames)
    const listed = [
      ...Object.keys(ASK_FIRST_COMMANDS),
      ...Object.entries(FREE_COMMANDS).flatMap(([namespace, names]) =>
        names.split(' ').map((name) => `${namespace}.${name}`)
      )
    ]
    expect(listed.filter((name) => !known.has(name))).toEqual([])
  })

  it('puts the plan’s examples on the list, and keeps drafts, archiving and reads free', () => {
    expect(classifyCommand('google.gmail.send').kind).toBe('send-outside')
    expect(classifyCommand('github.mergePR').kind).toBe('shared-work')
    expect(classifyCommand('linear.issueSetState').kind).toBe('shared-work')
    expect(classifyCommand('bots.delete').kind).toBe('delete')
    expect(classifyCommand('bots.fork.setBotSkill').kind).toBe('change-bot')
    expect(classifyCommand('bots.tools.add').kind).toBe('bot-reach')
    expect(classifyCommand('accounts.selectClaude').kind).toBe('bot-reach')
    expect(classifyCommand('automation.create').kind).toBe('schedule')
    expect(classifyCommand('bots.fork.setProjectInstructions').kind).toBe('project')
    for (const free of [
      'google.gmail.draft',
      'google.gmail.modify',
      'bots.chats',
      'linear.issueComments'
    ]) {
      expect(classifyCommand(free).kind).toBe('free')
    }
  })
})
