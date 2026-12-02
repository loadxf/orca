// Fork lines for a bot's Tools section, beside Orca's own: built with the session's CLI form, and sent
// again to a running chat when they change, as the rest of Tools is.

/** Plan 6.3: a bot files its chat when its owner names a project; 9.4: it reads shared memory
 *  through Orca. */
export function forkBotTools(cli: string): string[] {
  return [
    `- When your owner says this conversation's work is for one of their projects (by its name), run \`${cli} bot file --project "<name>"\` once. It files this chat there, or, if the project came up after the chat's first message, starts a new chat there and says how to hand the work over. If it shows your owner a Join card, wait for their answer; if it lists several projects with that name, ask which.`,
    `- Another bot's memory, when it shares it with you: \`${cli} bot memory read --bot <name>\`. Your file tools cannot open another bot's folder or chat logs; don't try other ways in.`
  ]
}
