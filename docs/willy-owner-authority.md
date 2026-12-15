# Willy's verified local requests

Willy can use selected Orca operations while answering a request entered in his own chat in the local Orca window. A fresh local comment on one of Willy's items can also start a verified turn. An item comment with attachments, added skills, or an outside conversation answer does not confer authority. The authenticated socket, active input and isolated provider process must agree on the request.

For model defaults, run `orca bot model set --bot <name-or-id> --model <model-id> --effort <effort>`. Pass either option or both. Orca checks the choices against the bot's model catalog and saves them for future chats. Use `orca bot propose-soul --bot <name-or-id> --file <SOUL.md>` to replace the named bot's SOUL from a verified turn. The version seen before an authorized write must still match.

Willy can send up to 48 handovers or questions from one verified request, with the usual depth limit. Ordinary turns retain the cap of 12. To let one recipient perform a named operation, supply a JSON file with one to eight entries containing an `action` and an exact `botId`. The actions are `bot.launch` and `bot.soul`. Add `--owner-scope-file <file>` to a local `orchestration send --type handoff --to bot:<name> --chat new` or to a new local `orchestration worker-start` in the current workspace. Delegated recipients use a fresh structured Claude chat. Recipients cannot delegate or transfer the grant.

Open **Settings → Bots → Personal assistant** to turn off delegation, revoke a grant, or see verified request activity. Turning delegation off invalidates outstanding grants. The audit records request references, actor IDs, operations and outcomes without chat text, SOUL contents or credentials.

External input and mixed turns do not confer authority. Calls from phones, paired computers, remote workers and plugin bridges keep their existing permissions. Manual approval and pairing controls retain their own checks.

If Justin wants to inspect a setting in the window, `orca computer open-orca-bot-settings` sends a bot-attributed navigation request to the current trusted Orca window from a verified Willy turn. It sends no keystrokes, grants no additional permission and does not confirm that the renderer acted. Generic computer-use commands still block Orca's window.
