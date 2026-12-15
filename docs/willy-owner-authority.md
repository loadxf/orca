# Willy's verified local requests

Willy can use selected Orca operations while answering a request entered in his own chat in the local Orca window. A fresh local comment on one of Willy's items can also start a verified turn. An item comment with attachments, added skills, or an outside conversation answer does not confer authority. The authenticated socket, active input and isolated provider process must agree on the request.

For model defaults, run `orca bot model set --bot <name-or-id> --model <model-id> --effort <effort>`. Pass either option or both. Orca checks the choices against the bot's model catalog and saves them for future chats. Use `orca bot propose-soul --bot <name-or-id> --file <SOUL.md>` to replace the named bot's SOUL from a verified turn. The version seen before an authorized write must still match.

Willy can send up to 48 handovers or questions from one verified request, with the usual depth limit. Ordinary turns retain the cap of 12.

To delegate one task, Willy supplies a JSON file with one to eight operations. Each names an `action` and the exact `botId` it can change. Use the UUID reported by `orca bot list`.

```json
[{ "action": "bot.soul", "botId": "9d6b76fe-e065-41b7-9410-8f513038b0cc" }]
```

`bot.soul` applies to `orca bot propose-soul`. `bot.launch` applies to `orca bot model set`. Each action and bot pair can run once for the task. Add `--owner-scope-file <file>` to `orca orchestration send --type handoff --to bot:<name> --chat new` or supply an existing local `--chat <id>`. For worker tasks, add the flag to a fresh local `orca orchestration worker-start`. A child worktree from a bot's folder needs `--worktree new-child --repo <repo>`.

Orca binds the scope when it delivers the task to the named chat or dispatch. The recipient uses ordinary commands from that turn. The grant expires after 30 minutes at most, or sooner when the turn or dispatch ends. Forwarded mail, worker follow-ups and retries cannot reuse a grant. Local structured Claude, Antigravity and Windows Codex have the required process binding. Existing provider and memory restrictions still apply, including when a restricted bot's worker must use Claude.

Open **Settings → Bots → Personal assistant** to turn off delegation, revoke a grant, or see verified request activity. Turning delegation off invalidates outstanding grants. The audit records request references, bot and session IDs, operations and outcomes without chat text, SOUL contents or credentials.

External input and mixed turns do not confer authority. Calls from phones, paired computers, remote workers and plugin bridges keep their existing permissions. Manual approval and pairing controls retain their own checks.

If Justin wants to inspect a setting in the window, `orca computer open-orca-bot-settings` sends a bot-attributed navigation request to the current trusted Orca window from a verified Willy turn. It sends no keystrokes, grants no additional permission and does not confirm that the renderer acted. Generic computer-use commands still block Orca's window.
