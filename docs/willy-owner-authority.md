# Willy's verified local requests

Willy can use selected Orca operations while answering a request entered in his own chat in the local Orca window. A fresh local comment on one of Willy's items can also start a verified turn. An item comment with attachments, added skills, or an outside conversation answer does not confer authority. The authenticated socket, active input and isolated provider process must agree on the request.

For model defaults, run `orca bot model set --bot <name-or-id> --model <model-id> --effort <effort>`. Pass either option or both. Orca checks the choices against the bot's model catalog and saves them for future chats. Use `orca bot propose-skill --bot <name-or-id> --skill <name> --file <SKILL.md>` to write a skill in its home. To change project membership or a project's skill switch, run `orca bot settings project <add|remove> --bot <bot> --project-id <id>` or `orca bot settings skill <enable|disable> --bot <bot> --repo-id <id> --skill <name>`.

Use `orca bot propose-soul --bot <name-or-id> --file <SOUL.md>` to submit the whole final text for review. This includes Willy's own SOUL. Justin opens the details in **Waiting for your OK** in the main Orca window and approves or declines that version. Orca checks the registered bot home and prior active file at approval, so a later edit requires a fresh draft. Always Allow and task grants do not activate a draft. Generic bot file commands and activity Undo cannot change the active SOUL. To restore an earlier version, submit it for review.

Willy can send up to 48 handovers or questions from one verified request, with the usual depth limit. Ordinary turns retain the cap of 12.

To delegate one task, Willy supplies a JSON file with one to eight operations. Each names an `action` and the exact target. Use the UUID reported by `orca bot list` for a `botId`.

```json
[{ "action": "bot.soul", "botId": "9d6b76fe-e065-41b7-9410-8f513038b0cc" }]
```

Each exact scope entry can run once for the task. Add `--owner-scope-file <file>` to `orca orchestration send --type handoff --to bot:<name> --chat new` or supply an existing local `--chat <id>`. For worker tasks, add the flag to a fresh local `orca orchestration worker-start`. A child worktree from a bot's folder needs `--worktree new-child --repo <repo>`.

| Action                              | Other fields                            | Operation                                                                                |
| ----------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------- |
| `bot.soul`                          | `botId`                                 | Propose another bot's SOUL. Willy's own SOUL is excluded from grants.                    |
| `bot.launch`                        | `botId`                                 | Choose a supported model or effort with `bot model set`                                  |
| `bot.pause`                         | `botId`, `paused`                       | Set only the bot's pause state                                                           |
| `bot.writeSkill`                    | `botId`, `skill`                        | Write the named skill with `bot propose-skill`                                           |
| `bot.skill`                         | `botId`, `repoId`, `skill`, `on`        | Set a project's skill switch with `bot settings skill`                                   |
| `project.assignBot`                 | `botId`, `projectId`, `assigned`        | Change one membership with `bot settings project`                                        |
| `project.approveJoin`               | `offerId`                               | Apply one pending project Join                                                           |
| `chat.finish`, `chat.unarchive`     | `sessionId`                             | Finalize or unarchive a chat                                                             |
| `chat.continue`, `chat.switchModel` | `sessionId`, `agent`, optional `launch` | Change one chat's agent or model, with optional effort and fast mode                     |
| `room.newThread`                    | `groupId`                               | Open a thread in a local room                                                            |
| `room.renameThread`                 | `groupId`, `threadId`, `title`          | Set one thread's title                                                                   |
| `item.status`                       | `uid`, `status`                         | Move a single item without an owner comment                                              |
| `item.snooze`                       | `uid`, `until`                          | Snooze an item until an epoch time in milliseconds, or use `null` to bring it back       |
| `schedule.enable`                   | `id`, `enabled`                         | Enable or disable an existing local bot schedule with no event or account binding        |
| `projectGroup.rename`               | `groupId`, `name`                       | Rename one local project group                                                           |
| `repo.visibility`                   | `repo`, `hidden`                        | Set the sidebar visibility for an exact local `id:<repo-id>`                             |
| `computer.bot`                      | `botId`, `control`                      | Select bot settings with `open`, or select and change its state with `pause` or `resume` |

Orca binds the scope when it delivers the task to the named chat or dispatch. The recipient uses ordinary commands from that turn. The grant expires after 30 minutes at most, or sooner when the turn or dispatch ends. Forwarded mail, worker follow-ups and retries cannot reuse a grant. Local structured Claude, Antigravity and Windows Codex have the required process binding. Existing provider and memory restrictions still apply, including when a restricted bot's worker must use Claude.

Open **Settings → Bots → Personal assistant** to turn off delegation, revoke a grant, or see verified request activity. Turning delegation off invalidates outstanding grants. The audit records request references, bot and session IDs, operations and outcomes without chat text, SOUL contents or credentials.

On a verified local request Willy can propose a switch with `orca bot settings delegation enable` or `orca bot settings delegation disable`, or propose a revocation with `orca bot settings delegation revoke --grant-id <uuid>`. Justin approves or declines the exact proposal in the main Orca window. If the policy changed or a grant ended before approval, the proposal cannot apply. Agents cannot create owner provenance, alter audit records, or simulate a provider or device verification. Justin performs those steps in the trusted Orca or provider UI.

External input and mixed turns do not confer authority. Calls from phones, paired computers, remote workers and plugin bridges keep their existing permissions. Manual approval and pairing controls retain their own checks.

When the settings CLI does not cover the requested interaction and Justin asks Willy to use Orca's window, run `orca computer orca-bots --json` to read local bot IDs, settings versions and pause states. Then run `orca computer orca-bot <open|pause|resume> --bot-id <uuid> --version <version>`. Orca selects the real bot settings page in its trusted window, shows who opened it, and returns the selected bot's state. For pause or resume, Orca applies the change through the normal bot handler after the renderer confirms the selection. Refresh the list after a stale version. A delegate needs the matching `computer.bot` scope and can get the target's `updatedAt` from the ordinary bot roster. Orca refuses navigation while the person is editing or using a settings subpage or modal. The renderer confirms only a local bot settings page. The fallback exposes only these controls. Generic computer-use commands still block Orca's window.
