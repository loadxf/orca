# Appendix A: commit coverage

Command that produces the list (run in `B:/orca`, pinned refs):

```
git log --reverse --no-merges --format="%h|%ad|%s" --date=short main ^upstream/main   # 413 commits, upstream/main = e8593440b9c
git log --reverse --merges    --format="%h|%ad|%s" --date=short main ^upstream/main   # 35 merge commits
```

Matched: 413 non-merge commits (one row each below) and merges listed in the second table. Every non-merge SHA is mapped to exactly one owning section; a commit may also be cited by other sections.

## A.1 Non-merge commits

| #   | SHA           | Date       | Subject                                                                                                                  | Section                                      |
| --- | ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| 1   | `74a0a479f71` | 2026-11-30 | feat(i18n): load a fork-owned English catalog alongside Orca's [F01]                                                     | [01](01-foundation-fork-store.md)            |
| 2   | `8add302bbfe` | 2026-11-30 | chore(fork): check that every fork commit carries exactly one item id [F02]                                              | [01](01-foundation-fork-store.md)            |
| 3   | `a4e9ae62898` | 2026-11-30 | feat(fork): add a fork-owned data store per profile [F03]                                                                | [01](01-foundation-fork-store.md)            |
| 4   | `588f7880c01` | 2026-11-30 | fix(agents): keep a chat working and unclearable while its agents run [B01]                                              | [02](02-bots-sidebar-chats.md)               |
| 5   | `3cf6670122c` | 2026-11-30 | feat(bots): file a bot chat under a project from its menu [B02]                                                          | [02](02-bots-sidebar-chats.md)               |
| 6   | `6a5e1d10b18` | 2026-11-30 | feat(bots): list filed chats under their project in the sidebar [B03]                                                    | [02](02-bots-sidebar-chats.md)               |
| 7   | `d561eaee9b1` | 2026-11-30 | fix(bots): show filed chats in the window-state sidebar list too [B03]                                                   | [02](02-bots-sidebar-chats.md)               |
| 8   | `a02c918957f` | 2026-11-30 | fix(fork): keep only project identity fields in the fork store [F03]                                                     | [01](01-foundation-fork-store.md)            |
| 9   | `4c7af1b71a3` | 2026-11-30 | feat(bots): drag a chat onto a project to file it [B04]                                                                  | [02](02-bots-sidebar-chats.md)               |
| 10  | `f2deb52a909` | 2026-11-30 | feat(bots): remove "Hand to bot…" from the workspace menu [B05]                                                          | [02](02-bots-sidebar-chats.md)               |
| 11  | `7e91b63a8d1` | 2026-11-30 | feat(bots): remove "Hand off" from chats, session history and terminals [B06]                                            | [02](02-bots-sidebar-chats.md)               |
| 12  | `36ebe781baa` | 2026-11-30 | feat(bots): one-line bot rows with a guide line to their chats [B07]                                                     | [02](02-bots-sidebar-chats.md)               |
| 13  | `246baf5fdf9` | 2026-11-30 | feat(bots): list a bot's chats by most recent, capped, with "Show older" [B08]                                           | [02](02-bots-sidebar-chats.md)               |
| 14  | `e72e3d0c35c` | 2026-11-30 | feat(bots): fold bots by default, unfolding the one you open [B09]                                                       | [02](02-bots-sidebar-chats.md)               |
| 15  | `9b46979c65f` | 2026-11-30 | feat(bots): bold a chat's title only while it is unread [B10]                                                            | [02](02-bots-sidebar-chats.md)               |
| 16  | `1fe65249734` | 2026-11-30 | feat(bots): show a blue unread-chat count on each bot [B11]                                                              | [02](02-bots-sidebar-chats.md)               |
| 17  | `6fa97a28186` | 2026-11-30 | feat(bots): show a blue unread-chat count on each project [B12]                                                          | [02](02-bots-sidebar-chats.md)               |
| 18  | `5cd9c169723` | 2026-11-30 | feat(bots): clear the green done dot once a chat is read [B13]                                                           | [02](02-bots-sidebar-chats.md)               |
| 19  | `b4c00c2ed2c` | 2026-11-30 | feat(bots): give each bot chat a caller token tied to bot and chat [B14]                                                 | [03](03-bots-callers-projects-handover.md)   |
| 20  | `5a771c0a147` | 2026-11-30 | feat(bots): agents a bot's chat starts carry that bot's caller token [B15]                                               | [03](03-bots-callers-projects-handover.md)   |
| 21  | `cc138f1edb3` | 2026-11-30 | fix(bots): name the chat-panes call under the bots group's prefix [B11]                                                  | [02](02-bots-sidebar-chats.md)               |
| 22  | `fefa4967c75` | 2026-11-30 | feat(bots): refuse gated bots commands from agents with no valid token [B16]                                             | [03](03-bots-callers-projects-handover.md)   |
| 23  | `33b72a33f81` | 2026-11-30 | perf(terminal): bring back a terminal parse benchmark [P1]                                                               | [15](15-build-ci-packaging-ratchets.md)      |
| 24  | `0d20cafda12` | 2026-11-30 | feat(bots): the home chat loses its name, pin and fixed title [B17]                                                      | [02](02-bots-sidebar-chats.md)               |
| 25  | `8429feba8d0` | 2026-11-30 | fix(bots): leave chats nobody wrote in out of the unread count [B11]                                                     | [02](02-bots-sidebar-chats.md)               |
| 26  | `93555921165` | 2026-11-30 | feat(bots): clicking a bot opens a new chat [B18]                                                                        | [02](02-bots-sidebar-chats.md)               |
| 27  | `1d5c94cbb90` | 2026-11-30 | feat(bots): requests from other bots open a new chat; "New Home Chat" removed [B19]                                      | [02](02-bots-sidebar-chats.md)               |
| 28  | `d2716d85e48` | 2026-11-30 | refactor(bots): one change signal for fork bots data [B20]                                                               | [03](03-bots-callers-projects-handover.md)   |
| 29  | `1ae85a413e6` | 2026-11-30 | feat(bots): default computer setting [B20]                                                                               | [03](03-bots-callers-projects-handover.md)   |
| 30  | `32a37adf959` | 2026-11-30 | feat(bots): per-project computer setting [B21]                                                                           | [03](03-bots-callers-projects-handover.md)   |
| 31  | `154fd791d97` | 2026-11-30 | fix(bots): default computer list draws through the host picker [B20]                                                     | [03](03-bots-callers-projects-handover.md)   |
| 32  | `52141ae84d0` | 2026-11-30 | feat(bots): project settings: assigned bots, owner-only [B22]                                                            | [03](03-bots-callers-projects-handover.md)   |
| 33  | `54da0e4d396` | 2026-11-30 | feat(bots): project settings: instructions for the project's bots, owner-only [B23]                                      | [03](03-bots-callers-projects-handover.md)   |
| 34  | `0c6a16d0787` | 2026-11-30 | feat(bots): bot settings: the projects a bot is assigned to [B24]                                                        | [03](03-bots-callers-projects-handover.md)   |
| 35  | `89ed6fe9b20` | 2026-11-30 | fix(bots): gated commands see the calling bot, not the owner [B16]                                                       | [03](03-bots-callers-projects-handover.md)   |
| 36  | `c8317bdc594` | 2026-11-30 | feat(bots): a bot files its own chat under a project when you name one [B25]                                             | [03](03-bots-callers-projects-handover.md)   |
| 37  | `50002b783d4` | 2026-11-30 | feat(bots): approval before a bot joins a project [B26]                                                                  | [03](03-bots-callers-projects-handover.md)   |
| 38  | `6fbfed62254` | 2026-11-30 | feat(bots): hierarchy settings: leader and "reports to", shown as a tree, owner-only [B27]                               | [03](03-bots-callers-projects-handover.md)   |
| 39  | `3b15d3af0c4` | 2026-11-30 | feat(bots): bots are told their place in the hierarchy for each project [B28]                                            | [03](03-bots-callers-projects-handover.md)   |
| 40  | `b98e1391e8f` | 2026-11-30 | feat(bots): handovers open a chat filed under the project, limited to that project's bots [B29]                          | [03](03-bots-callers-projects-handover.md)   |
| 41  | `a912607d11a` | 2026-11-30 | fix(bots): a handover on a runtime with no store yet goes as before [B29]                                                | [03](03-bots-callers-projects-handover.md)   |
| 42  | `a60810fb2c3` | 2026-11-30 | feat(bots): handover limits: maximum depth and a budget per request [B30]                                                | [03](03-bots-callers-projects-handover.md)   |
| 43  | `bb68a5ffe95` | 2026-11-30 | test(bots): address two status-note asks to the receiving chat [B19]                                                     | [02](02-bots-sidebar-chats.md)               |
| 44  | `205a3c3aff4` | 2026-11-30 | feat(bots): project room: a group chat linked to the project, members and leader from its settings [B31]                 | [03](03-bots-callers-projects-handover.md)   |
| 45  | `989ae220c2b` | 2026-11-30 | feat(bots): limit on bots naming each other in one room conversation [B32]                                               | [03](03-bots-callers-projects-handover.md)   |
| 46  | `8a306f86c65` | 2026-11-30 | feat(bots): agent rules: a bot setting, owner-only, delivered to its agents each turn [B33]                              | [04](04-bots-agent-config-memory-fencing.md) |
| 47  | `2203e7f754e` | 2026-11-30 | feat(bots): a switch per skill for each bot [B34]                                                                        | [04](04-bots-agent-config-memory-fencing.md) |
| 48  | `b7ebc855c83` | 2026-11-30 | feat(bots): agents take on their bot's skills [B35]                                                                      | [04](04-bots-agent-config-memory-fencing.md) |
| 49  | `e94099c2973` | 2026-11-30 | feat(bots): plugin switches for Claude-powered bots [B36]                                                                | [04](04-bots-agent-config-memory-fencing.md) |
| 50  | `0d38abac485` | 2026-11-30 | fix(bots): log a Claude plugin file that exists but cannot be read [B36]                                                 | [04](04-bots-agent-config-memory-fencing.md) |
| 51  | `026e8d88e56` | 2026-11-30 | feat(bots): plugins on or off for Codex-powered bots [B37]                                                               | [04](04-bots-agent-config-memory-fencing.md) |
| 52  | `5a7ca4f48af` | 2026-11-30 | feat(bots): agents take on their bot's plugin switches [B38]                                                             | [04](04-bots-agent-config-memory-fencing.md) |
| 53  | `79c49622864` | 2026-11-30 | feat(bots): a bot can write only its own memory [B39]                                                                    | [04](04-bots-agent-config-memory-fencing.md) |
| 54  | `e6c9ef55982` | 2026-11-30 | feat(bots): reads of another bot's memory or chats follow the sharing rules [B40]                                        | [04](04-bots-agent-config-memory-fencing.md) |
| 55  | `b5487ccdb30` | 2026-11-30 | feat(bots): file fence for Claude-powered bots and their agents [B41]                                                    | [04](04-bots-agent-config-memory-fencing.md) |
| 56  | `77e3c494b46` | 2026-11-30 | feat(bots): a bot with restricted sharing starts only agents that can be fenced [B42]                                    | [04](04-bots-agent-config-memory-fencing.md) |
| 57  | `a0eaad0468f` | 2026-11-30 | feat(bots): memory sharing settings, with the sync rules, owner-only [B43]                                               | [04](04-bots-agent-config-memory-fencing.md) |
| 58  | `5919babb2c1` | 2026-11-30 | feat(bots): "Share with the agents it starts" switch [B44]                                                               | [04](04-bots-agent-config-memory-fencing.md) |
| 59  | `a735d8f94db` | 2026-11-30 | fix(bots): shorter detail for the agents sharing switch [B44]                                                            | [04](04-bots-agent-config-memory-fencing.md) |
| 60  | `40ebd350b5e` | 2026-11-30 | feat(bots): bots created by bots start with no sharing [B45]                                                             | [04](04-bots-agent-config-memory-fencing.md) |
| 61  | `9a538d4c6bf` | 2026-11-30 | feat(bots): shared memory is marked as notes with its author; memory written for others is not shared [B46]              | [04](04-bots-agent-config-memory-fencing.md) |
| 62  | `bed2e11585f` | 2026-11-30 | feat(bots): project settings memory shortcut [B47]                                                                       | [04](04-bots-agent-config-memory-fencing.md) |
| 63  | `10553f30fd9` | 2026-11-30 | feat(bots): "Continue with another model" inside the same chat [B48]                                                     | [04](04-bots-agent-config-memory-fencing.md) |
| 64  | `91a67452eeb` | 2026-11-30 | feat(bots): the model switch keeps the bot's rules, or refuses [B49]                                                     | [04](04-bots-agent-config-memory-fencing.md) |
| 65  | `13e6591823b` | 2026-11-30 | feat(bots): show an agent's chat beside its bot's chat [B50]                                                             | [04](04-bots-agent-config-memory-fencing.md) |
| 66  | `460f3e711eb` | 2026-11-30 | perf(computer): stop the computer-use sidecar when idle [P4]                                                             | [15](15-build-ci-packaging-ratchets.md)      |
| 67  | `062c03e2913` | 2026-11-30 | fix(bench): start each startup bench launch without the home's AppData\Local [P3]                                        | [15](15-build-ci-packaging-ratchets.md)      |
| 68  | `2791223501b` | 2026-11-30 | perf(startup): check startup milestones against a budget [P3]                                                            | [15](15-build-ci-packaging-ratchets.md)      |
| 69  | `f80fce4b6f9` | 2026-11-30 | fix(bots): send the caller token only to this computer's Orca [B16]                                                      | [03](03-bots-callers-projects-handover.md)   |
| 70  | `94263121481` | 2026-11-30 | fix(bots): a worker gets a bot's grant only from a start that proved it [B15]                                            | [03](03-bots-callers-projects-handover.md)   |
| 71  | `c08d1a8bc1a` | 2026-11-30 | fix(bots): a chat in a bot's home is the bot's only if the bots runtime started it [B14]                                 | [03](03-bots-callers-projects-handover.md)   |
| 72  | `cc4fd5ceb12` | 2026-11-30 | fix(bots): a bot's worker keeps its grant after a restart or a model switch [B15]                                        | [03](03-bots-callers-projects-handover.md)   |
| 73  | `00873598896` | 2026-11-30 | fix(bots): a stopped chat's caller token stops working [B14]                                                             | [03](03-bots-callers-projects-handover.md)   |
| 74  | `e97d3321ee0` | 2026-11-30 | fix(bots): leaving out the caller token never reads more than a bot would [B40]                                          | [04](04-bots-agent-config-memory-fencing.md) |
| 75  | `694e6762a16` | 2026-11-30 | fix(bots): closing a chat's tab also stops its caller token [B14]                                                        | [03](03-bots-callers-projects-handover.md)   |
| 76  | `3e63590fb56` | 2026-11-30 | fix(bots): a bot's file fence fails closed when its bot cannot be told [B41]                                             | [04](04-bots-agent-config-memory-fencing.md) |
| 77  | `f823c1a7118` | 2026-11-30 | fix(bots): a bot's file tools never open another bot's folder [B41]                                                      | [04](04-bots-agent-config-memory-fencing.md) |
| 78  | `2c022bf1c41` | 2026-11-30 | fix(bots): bots are told to read shared memory through Orca [B46]                                                        | [04](04-bots-agent-config-memory-fencing.md) |
| 79  | `52cfe18e09e` | 2026-11-30 | fix(bots): the fork settings file is outside every bot's file tools [B41]                                                | [04](04-bots-agent-config-memory-fencing.md) |
| 80  | `645c22982c2` | 2026-11-30 | fix(bots): a running bot chat takes its newest file fence each message [B41]                                             | [04](04-bots-agent-config-memory-fencing.md) |
| 81  | `19e99d66ae4` | 2026-11-30 | fix(bots): an agent kept out of its bot's memory gets no memory in its home [B44]                                        | [04](04-bots-agent-config-memory-fencing.md) |
| 82  | `33bcdede323` | 2026-11-30 | fix(bots): chat subscriptions and item reads follow memory sharing [B40]                                                 | [04](04-bots-agent-config-memory-fencing.md) |
| 83  | `0d366980f54` | 2026-11-30 | fix(bots): Orca's file commands keep agents out of bots' homes [B40]                                                     | [04](04-bots-agent-config-memory-fencing.md) |
| 84  | `8cb68ca898a` | 2026-11-30 | fix(bots): a bot's memory edit through Orca keeps whom it was for [B39]                                                  | [04](04-bots-agent-config-memory-fencing.md) |
| 85  | `26ea1040ca1` | 2026-11-30 | fix(bots): the sharing note no longer promises a shell block on macOS and Linux [B43]                                    | [04](04-bots-agent-config-memory-fencing.md) |
| 86  | `b0042f082ed` | 2026-11-30 | fix(bots): two project transfers into one profile no longer lose each other's bots data [F03]                            | [01](01-foundation-fork-store.md)            |
| 87  | `368a3ea7453` | 2026-11-30 | fix(bots): a project moved into a closed profile carries its bots data on from there [F03]                               | [01](01-foundation-fork-store.md)            |
| 88  | `d2ae089a8f3` | 2026-11-30 | fix(bots): a project name two projects share always takes the Join card [B26]                                            | [03](03-bots-callers-projects-handover.md)   |
| 89  | `19a1715b2fb` | 2026-11-30 | fix(bots): an approved Join card whose filing failed can be approved again [B26]                                         | [03](03-bots-callers-projects-handover.md)   |
| 90  | `c0085f29252` | 2026-11-30 | fix(bots): a handover addressed to another bot's chat filed under another project is refused [B29]                       | [03](03-bots-callers-projects-handover.md)   |
| 91  | `85714627178` | 2026-11-30 | fix(bots): a handover's project and budget are checked again as it is stored [B30]                                       | [03](03-bots-callers-projects-handover.md)   |
| 92  | `3823a82dfda` | 2026-11-30 | fix(bots): a bot's chosen memory-sharing projects follow Orca's project id changes [B43]                                 | [04](04-bots-agent-config-memory-fencing.md) |
| 93  | `2b16669e07d` | 2026-11-30 | fix(bots): a project room's bots get the project's instructions and hierarchy [B28]                                      | [03](03-bots-callers-projects-handover.md)   |
| 94  | `a3b8966415d` | 2026-11-30 | fix(bots): moving a chat by its menu or by dragging checks the project's computer [B02]                                  | [02](02-bots-sidebar-chats.md)               |
| 95  | `69788fef1cc` | 2026-11-30 | fix(bots): the agent rule for a worker start follows the caller token [B42]                                              | [04](04-bots-agent-config-memory-fencing.md) |
| 96  | `13234584ee7` | 2026-11-30 | fix(bots): orca agent launch follows a restricted bot's agent rule [B42]                                                 | [04](04-bots-agent-config-memory-fencing.md) |
| 97  | `6908d24f932` | 2026-11-30 | fix(bots): a model switch makes the new chat before it stops the old one [B48]                                           | [04](04-bots-agent-config-memory-fencing.md) |
| 98  | `a96bbd6fb37` | 2026-11-30 | fix(bots): a model switch hands the chat's Runs to the new record [B48]                                                  | [04](04-bots-agent-config-memory-fencing.md) |
| 99  | `cbf1d34df93` | 2026-11-30 | fix(bots): the room mention budget reads only new lines after the first count [B32]                                      | [03](03-bots-callers-projects-handover.md)   |
| 100 | `dda17b8c097` | 2026-11-30 | fix(bots): Show beside chat opens only the agent's own chat [B50]                                                        | [04](04-bots-agent-config-memory-fencing.md) |
| 101 | `75eb8be4ec5` | 2026-12-01 | fix(bots): orca agent send into another bot's chat goes through a handover [B29]                                         | [03](03-bots-callers-projects-handover.md)   |
| 102 | `8ebffc7924f` | 2026-12-01 | test(watcher): compare the Rust and Node watchers on the same file operations [R1d]                                      | [15](15-build-ci-packaging-ratchets.md)      |
| 103 | `3aadd51b0b3` | 2026-12-01 | fix(mobile): clear the open portrait iPhone Duo's top edge on every screen                                               | [09](09-mobile-app.md)                       |
| 104 | `90be85cd0da` | 2026-12-01 | feat(pairing): ask in the Orca window before making a pairing link [A01]                                                 | [05](05-pairing-and-assistant-core.md)       |
| 105 | `2849387d412` | 2026-12-01 | feat(pairing): list a phone a paired computer added as its own, named row [A02]                                          | [05](05-pairing-and-assistant-core.md)       |
| 106 | `93260e67918` | 2026-12-01 | feat(pairing): only the window and a phone marked as yours count as you [A03]                                            | [05](05-pairing-and-assistant-core.md)       |
| 107 | `a592d9bf56b` | 2026-12-01 | feat(computer): Orca's computer-use helper refuses Orca's own window [A04]                                               | [05](05-pairing-and-assistant-core.md)       |
| 108 | `89365c99298` | 2026-12-01 | feat(assistant): mark the assistant in the fork store and create it once where Orca has its window [A05]                 | [05](05-pairing-and-assistant-core.md)       |
| 109 | `548a4fca0fa` | 2026-12-01 | feat(assistant): classify every Orca command as ask-first or free [A06]                                                  | [05](05-pairing-and-assistant-core.md)       |
| 110 | `9e746c4984e` | 2026-12-01 | feat(assistant): the assistant can't be deleted and only you change its settings [A07]                                   | [05](05-pairing-and-assistant-core.md)       |
| 111 | `ed04cdc8c1b` | 2026-12-01 | fix(assistant): create the assistant with Look around off [A05]                                                          | [05](05-pairing-and-assistant-core.md)       |
| 112 | `81f3e7020bb` | 2026-12-01 | feat(assistant): only Orca and you start chats in the assistant's home; no bot reads it [A08]                            | [05](05-pairing-and-assistant-core.md)       |
| 113 | `62e6fb5ef06` | 2026-12-01 | feat(assistant): each assistant chat is yours or outside from the start; outside has no tools [A09]                      | [05](05-pairing-and-assistant-core.md)       |
| 114 | `4c1ed266b5e` | 2026-12-01 | fix(assistant): the assistant's ongoing chat always has tools [A09]                                                      | [05](05-pairing-and-assistant-core.md)       |
| 115 | `44997869256` | 2026-12-01 | feat(assistant): the assistant is first in the Bots list and opens its ongoing chat [A10]                                | [05](05-pairing-and-assistant-core.md)       |
| 116 | `d8afdcb54b2` | 2026-12-01 | feat(assistant): give the assistant its own rules: what it is, not a coding agent, how it learns [A11]                   | [05](05-pairing-and-assistant-core.md)       |
| 117 | `7a1f7637cca` | 2026-12-01 | feat(assistant): Orca refuses the assistant workspaces, project workers, terminal input and coding-agent schedules [A12] | [05](05-pairing-and-assistant-core.md)       |
| 118 | `87aab1dfc9f` | 2026-12-01 | fix(assistant): the ongoing chat's orca calls aren't refused as an outside chat's [A09]                                  | [05](05-pairing-and-assistant-core.md)       |
| 119 | `7a0753e2281` | 2026-12-01 | feat(pairing): a paired computer you mark in the window counts as you [A03]                                              | [05](05-pairing-and-assistant-core.md)       |
| 120 | `237c098bf8f` | 2026-12-01 | fix(assistant): name marked computers in the owner-only refusal [A07]                                                    | [05](05-pairing-and-assistant-core.md)       |
| 121 | `13be16a91e0` | 2026-12-01 | docs(pairing): say a marked computer counts as you where the rule is switched on [A03]                                   | [05](05-pairing-and-assistant-core.md)       |
| 122 | `a2cdd2f4a04` | 2026-12-01 | refactor(bots): the CLI sends a bot chat's token on every call, in the request envelope [A07]                            | [05](05-pairing-and-assistant-core.md)       |
| 123 | `c5c054e667f` | 2026-12-01 | refactor(assistant): block reads of the assistant at the call checkpoint, from one table [A08]                           | [05](05-pairing-and-assistant-core.md)       |
| 124 | `cc26afcd08e` | 2026-12-01 | refactor(bots): move the bot's chat selector and agent swap out of bot-chat-session [A09]                                | [05](05-pairing-and-assistant-core.md)       |
| 125 | `d765fa8127c` | 2026-12-01 | refactor(assistant): pass a chat's kind when it is made [A09]                                                            | [05](05-pairing-and-assistant-core.md)       |
| 126 | `a76106ab014` | 2026-12-01 | test(pairing): pass the marked devices to the owner rule instead of mocking the store [A03]                              | [05](05-pairing-and-assistant-core.md)       |
| 127 | `09fb9d85647` | 2026-12-01 | test(assistant): pass the assistant to the settings guard instead of mocking the store [A07]                             | [05](05-pairing-and-assistant-core.md)       |
| 128 | `233d7ed4a60` | 2026-12-01 | test(assistant): pass the assistant to the home-launch check instead of mocking the store [A08]                          | [05](05-pairing-and-assistant-core.md)       |
| 129 | `036be21d41f` | 2026-12-01 | fix(assistant): place the last reads of the assistant at the checkpoint [A08]                                            | [05](05-pairing-and-assistant-core.md)       |
| 130 | `79fb433f776` | 2026-12-01 | feat(assistant): send Slack, GitHub and Linear conversations to an outside chat [A13]                                    | [05](05-pairing-and-assistant-core.md)       |
| 131 | `42d6e9a8c92` | 2026-12-01 | feat(assistant): run someone else's event in a new outside chat [A14]                                                    | [05](05-pairing-and-assistant-core.md)       |
| 132 | `ad40777e26a` | 2026-12-01 | feat(assistant): only you type into its chats of yours; bots' requests get an outside chat [A15]                         | [05](05-pairing-and-assistant-core.md)       |
| 133 | `0a97895c6eb` | 2026-12-01 | feat(assistant): an outside chat gets no memory, only today's calendar and its rules [A18]                               | [05](05-pairing-and-assistant-core.md)       |
| 134 | `0ef91fdaecb` | 2026-12-01 | feat(assistant): the ask store, the hold step and the asks list [A19]                                                    | [05](05-pairing-and-assistant-core.md)       |
| 135 | `7838a9dde0b` | 2026-12-01 | fix(assistant): list the asks channels with the fork's window channels [A19]                                             | [05](05-pairing-and-assistant-core.md)       |
| 136 | `88b7c6d6edb` | 2026-12-01 | feat(assistant): approve an ask in the window and Orca runs it once [A20]                                                | [05](05-pairing-and-assistant-core.md)       |
| 137 | `24a2fc723e1` | 2026-12-01 | feat(assistant): a call with the assistant's token acts only as the assistant [A21]                                      | [05](05-pairing-and-assistant-core.md)       |
| 138 | `5028566b085` | 2026-12-02 | feat(assistant): only Orca's tool servers, and its sending tool calls ask first [A22]                                    | [06](06-assistant-asks-safety.md)            |
| 139 | `a4da9ef7622` | 2026-12-02 | feat(assistant): sending email, invites, shares and doc comments ask first [A23]                                         | [06](06-assistant-asks-safety.md)            |
| 140 | `e39301fc3de` | 2026-12-02 | feat(assistant): Slack, Linear and GitHub sends and changes ask first [A24]                                              | [06](06-assistant-asks-safety.md)            |
| 141 | `e153ebe982b` | 2026-12-02 | feat(assistant): commands to change a bot's soul and give it a skill [A25]                                               | [06](06-assistant-asks-safety.md)            |
| 142 | `bae2b6a633b` | 2026-12-02 | feat(assistant): changing another bot, making a bot, or scheduling one asks first [A26]                                  | [06](06-assistant-asks-safety.md)            |
| 143 | `7d638a7b11b` | 2026-12-02 | feat(assistant): changing what a bot can reach asks first, its own included [A27]                                        | [06](06-assistant-asks-safety.md)            |
| 144 | `c2d38b7ba02` | 2026-12-02 | feat(assistant): deleting and project settings ask first [A28]                                                           | [06](06-assistant-asks-safety.md)            |
| 145 | `6289c1c18a1` | 2026-12-02 | feat(assistant): its browser actions on a payment page ask first [A29]                                                   | [06](06-assistant-asks-safety.md)            |
| 146 | `d3940aabc39` | 2026-12-02 | feat(assistant): a tokenless ask-first call tied to the assistant asks too [A30]                                         | [06](06-assistant-asks-safety.md)            |
| 147 | `08dc6c46213` | 2026-12-02 | feat(assistant): an outside chat acts through a reply form; replies and hand-offs ask [A31]                              | [06](06-assistant-asks-safety.md)            |
| 148 | `3fa00f3d5c8` | 2026-12-02 | feat(assistant): the activity list, with undo for changed files [A32]                                                    | [06](06-assistant-asks-safety.md)            |
| 149 | `d6e4f786f62` | 2026-12-02 | feat(assistant): always allow per kind, narrowed, never after outside text [A33]                                         | [06](06-assistant-asks-safety.md)            |
| 150 | `f1f9b0c497c` | 2026-12-02 | feat(assistant): the provider check [A34]                                                                                | [06](06-assistant-asks-safety.md)            |
| 151 | `fa73d0ae840` | 2026-12-02 | feat(assistant): another agent for the parts with no tools [A35]                                                         | [06](06-assistant-asks-safety.md)            |
| 152 | `66d1268fda0` | 2026-12-02 | feat(assistant): the assistant reads every bot's memory and chats [A36]                                                  | [07](07-assistant-review-routines.md)        |
| 153 | `a6a09b4aa7f` | 2026-12-02 | feat(assistant): search across chats comes on with it, and it may search [A37]                                           | [07](07-assistant-review-routines.md)        |
| 154 | `5eda9aa5733` | 2026-12-02 | feat(assistant): orca project bots shows each project's bots and instructions [A38]                                      | [07](07-assistant-review-routines.md)        |
| 155 | `a7c7fc81bb9` | 2026-12-02 | feat(assistant): USER.md, its profile of its owner, loaded with its memory [A39]                                         | [07](07-assistant-review-routines.md)        |
| 156 | `31409a2ada7` | 2026-12-02 | feat(assistant): quiet hours, a message level and daily caps [A40]                                                       | [07](07-assistant-review-routines.md)        |
| 157 | `c2b21d9ad02` | 2026-12-02 | feat(assistant): the review's queue of finished turns, with a marker per chat [A41]                                      | [07](07-assistant-review-routines.md)        |
| 158 | `dde72f006e1` | 2026-12-02 | feat(assistant): review excerpts, sorted into runs by whose words they are [A42]                                         | [07](07-assistant-review-routines.md)        |
| 159 | `31b8d6736f2` | 2026-12-02 | feat(assistant): the review's first stage: tool-free runs, the form and Orca's checks [A43]                              | [07](07-assistant-review-routines.md)        |
| 160 | `d70a5fcdc02` | 2026-12-02 | feat(assistant): review findings per bot, capped; a closed bot's apart [A44]                                             | [07](07-assistant-review-routines.md)        |
| 161 | `8544555a7f8` | 2026-12-02 | feat(assistant): the provider check's draft line [A45]                                                                   | [07](07-assistant-review-routines.md)        |
| 162 | `da5b98aec2e` | 2026-12-02 | feat(assistant): the review's second stage proposes changes to other bots [A46]                                          | [07](07-assistant-review-routines.md)        |
| 163 | `e303841ccd2` | 2026-12-02 | feat(assistant): briefs, summaries, inbox triage and meeting prep, gathered by Orca [A47]                                | [07](07-assistant-review-routines.md)        |
| 164 | `b56548de880` | 2026-12-02 | fix(assistant): the provider check's chats are Orca's own runs [A34]                                                     | [06](06-assistant-asks-safety.md)            |
| 165 | `ee87027833a` | 2026-12-02 | feat(assistant): the follow-up routine, a schedule with tools [A48]                                                      | [07](07-assistant-review-routines.md)        |
| 166 | `5f3bba7103a` | 2026-12-02 | fix(assistant): the follow-up switch's copy matches its catalog [A48]                                                    | [07](07-assistant-review-routines.md)        |
| 167 | `7358ee73f3c` | 2026-12-02 | feat(assistant): a new routine that runs the assistant is announced [A49]                                                | [07](07-assistant-review-routines.md)        |
| 168 | `d20ee0c4db9` | 2026-12-02 | feat(assistant): Learn this turns what you just did into a skill [A50]                                                   | [07](07-assistant-review-routines.md)        |
| 169 | `b83810f08c9` | 2026-12-02 | feat(assistant): skill use counts and a curator for unused skills [A51]                                                  | [07](07-assistant-review-routines.md)        |
| 170 | `cff14888460` | 2026-12-02 | feat(assistant): search across every bot's memory it may read [A52]                                                      | [07](07-assistant-review-routines.md)        |
| 171 | `8b3297e61ed` | 2026-12-01 | fix(mobile): clear the open portrait iPhone Duo's top edge on every screen                                               | [09](09-mobile-app.md)                       |
| 172 | `e91b44af5a9` | 2026-12-02 | test(e2e): rename the active card by its real branch, not a hardcoded 'main'                                             | [15](15-build-ci-packaging-ratchets.md)      |
| 173 | `eac0bec3c42` | 2026-12-02 | chore(cloud): override ws to ^8.23.1 for GHSA-37g9-w4hg-h9qr                                                             | [15](15-build-ci-packaging-ratchets.md)      |
| 174 | `916f3ebca83` | 2026-12-02 | test(mobile-bots): list the tabless chat in host bot chat items, as the merge did for the sidebar tree [B08]             | [02](02-bots-sidebar-chats.md)               |
| 175 | `cf4ad569a9c` | 2026-12-02 | chore(cloud): override ws to ^8.23.1 for GHSA-37g9-w4hg-h9qr                                                             | [15](15-build-ci-packaging-ratchets.md)      |
| 176 | `550dbf3e030` | 2026-12-02 | test(terminal): use a fixed status timestamp in agent-terminal-presence                                                  | [15](15-build-ci-packaging-ratchets.md)      |
| 177 | `219ff15845c` | 2026-12-02 | test(terminal): use a fixed status timestamp in agent-terminal-presence                                                  | [15](15-build-ci-packaging-ratchets.md)      |
| 178 | `7fee2e94ca2` | 2026-12-02 | Revert "fix(mobile): clear the open portrait iPhone Duo's top edge on every screen"                                      | [09](09-mobile-app.md)                       |
| 179 | `acfb76e83fc` | 2026-12-02 | fix(mobile): re-key browser-pointer-click-fallback golden after its hand edit                                            | [15](15-build-ci-packaging-ratchets.md)      |
| 180 | `670de24c092` | 2026-12-02 | chore(deps): move ws to 8.23.1/7.5.14 for GHSA-37g9-w4hg-h9qr                                                            | [15](15-build-ci-packaging-ratchets.md)      |
| 181 | `9c7e79ed1dd` | 2026-12-02 | chore(deps): move cross-spawn to 7.1.2 and scoped tar off 7.5.22                                                         | [15](15-build-ci-packaging-ratchets.md)      |
| 182 | `38a129ff717` | 2026-12-02 | fix(assistant): break the hold step's import cycles [A19]                                                                | [05](05-pairing-and-assistant-core.md)       |
| 183 | `e93f8f4dad1` | 2026-12-02 | fix(assistant): the Bots sidebar renders without the desktop bridge [A10]                                                | [05](05-pairing-and-assistant-core.md)       |
| 184 | `a04bcf68dc2` | 2026-12-02 | test(e2e): target the onboarding Skip confirmation, not the Bots card's Skip                                             | [15](15-build-ci-packaging-ratchets.md)      |
| 185 | `c8b8b48bf7c` | 2026-12-02 | fix(dock): keep a pressed Retry's continuation across StrictMode's mount replay                                          | [15](15-build-ci-packaging-ratchets.md)      |
| 186 | `d4eed927cd6` | 2026-12-02 | Move node-gyp and app-builder-lib to tar 8                                                                               | [15](15-build-ci-packaging-ratchets.md)      |
| 187 | `1f338ee8203` | 2026-12-02 | fix(assistant): a chat named only by claim never takes the always-allow path                                             | [06](06-assistant-asks-safety.md)            |
| 188 | `705d755c975` | 2026-12-02 | fix(assistant): hold every page action on a payment page, and any page Orca cannot read                                  | [06](06-assistant-asks-safety.md)            |
| 189 | `2c1de7a5352` | 2026-12-02 | fix(assistant): show the owner the whole call an ask will run                                                            | [06](06-assistant-asks-safety.md)            |
| 190 | `f30909283d6` | 2026-12-02 | fix(assistant): narrow "always allow" by person using the call's real recipients                                         | [06](06-assistant-asks-safety.md)            |
| 191 | `a0b6a53c056` | 2026-12-02 | fix(assistant): taint a chat that reads outside notes by `relativePath` too                                              | [06](06-assistant-asks-safety.md)            |
| 192 | `09033517262` | 2026-12-02 | fix(assistant): take an outside reply's mail target from Orca's delivery record                                          | [07](07-assistant-review-routines.md)        |
| 193 | `226bc617777` | 2026-12-02 | fix(assistant): hold relay tools that forward, pay out, charge or buy, and meta tools by what they run                   | [06](06-assistant-asks-safety.md)            |
| 194 | `e6834d2f48c` | 2026-12-02 | fix(assistant): a schedule naming another bot asks however the call names it                                             | [06](06-assistant-asks-safety.md)            |
| 195 | `f4af1bc17d2` | 2026-12-02 | fix(assistant): note relay tool asks in the assistant's chat and expire their approval                                   | [06](06-assistant-asks-safety.md)            |
| 196 | `4d707de62a8` | 2026-12-02 | fix(assistant): a bot command naming no bot acts on the calling chat's own                                               | [06](06-assistant-asks-safety.md)            |
| 197 | `49270802048` | 2026-12-02 | fix(assistant): ask before every file write into another bot's home                                                      | [06](06-assistant-asks-safety.md)            |
| 198 | `ed84cf5cb0c` | 2026-12-02 | fix(assistant): prove the owner's own mail and meetings by account, not domain or name                                   | [07](07-assistant-review-routines.md)        |
| 199 | `1621a800854` | 2026-12-02 | fix(assistant): only the owner answers, steers or sets goals in a chat with tools                                        | [06](06-assistant-asks-safety.md)            |
| 200 | `37eb8c4c856` | 2026-12-02 | fix(bots): memory search shares only what a bot's memory read shares                                                     | [04](04-bots-agent-config-memory-fencing.md) |
| 201 | `5822368db82` | 2026-12-02 | fix(bots): refuse an agent launch into another bot's home                                                                | [04](04-bots-agent-config-memory-fencing.md) |
| 202 | `ed83376aad9` | 2026-12-02 | fix(bots): check the path a terminal artifact command names, not only its workspace                                      | [04](04-bots-agent-config-memory-fencing.md) |
| 203 | `740d59e7d9f` | 2026-12-02 | fix(bots): an agent changes its bot's memory only while the bot shares it with its agents                                | [04](04-bots-agent-config-memory-fencing.md) |
| 204 | `8d0a943be7e` | 2026-12-02 | fix(bots): fence every Codex home's chat logs, Orca's own included                                                       | [04](04-bots-agent-config-memory-fencing.md) |
| 205 | `e08d8461929` | 2026-12-02 | fix(bots): keep a restricted bot's own chats on Claude Code when started or changed                                      | [04](04-bots-agent-config-memory-fencing.md) |
| 206 | `db03aa3846e` | 2026-12-02 | fix(bots): streaming calls pass the same central guards as unary calls                                                   | [04](04-bots-agent-config-memory-fencing.md) |
| 207 | `2c877b525a4` | 2026-12-02 | fix(assistant): an unreadable fork store fails the assistant, not Orca's start                                           | [06](06-assistant-asks-safety.md)            |
| 208 | `3c8b3d12180` | 2026-12-02 | fix(assistant): undo takes back only what its line changed                                                               | [07](07-assistant-review-routines.md)        |
| 209 | `3fa8e228098` | 2026-12-02 | fix(assistant): routines and the review count days in local time and survive a restart                                   | [07](07-assistant-review-routines.md)        |
| 210 | `a7ee98a5e57` | 2026-12-02 | fix(assistant): the assistant's tick runs only while bots are on and allowed                                             | [07](07-assistant-review-routines.md)        |
| 211 | `56b1ca6d6fd` | 2026-12-02 | fix(fork-store): retry failed saves, save at quit, and drop the assistant's stale records                                | [01](01-foundation-fork-store.md)            |
| 212 | `e9daf5ee9c8` | 2026-12-02 | fix(assistant): the review credits the owner only with the owner's own words                                             | [07](07-assistant-review-routines.md)        |
| 213 | `09be95310ec` | 2026-12-02 | test(assistant): let the review excerpt test build a reasoning row                                                       | [15](15-build-ci-packaging-ratchets.md)      |
| 214 | `66c43a8961d` | 2026-12-02 | fix(assistant): a review marker moves only as far as the review actually wrote                                           | [07](07-assistant-review-routines.md)        |
| 215 | `e24a15fdc87` | 2026-12-02 | fix(assistant): a closed bot's review run writes only its own findings                                                   | [07](07-assistant-review-routines.md)        |
| 216 | `a38b06acfa8` | 2026-12-02 | fix(assistant): bound the assistant's own runs, count stage 2, and retry failed routines                                 | [07](07-assistant-review-routines.md)        |
| 217 | `a01431f6021` | 2026-12-02 | fix(assistant): the skill curator counts every skill folder and survives a name clash                                    | [07](07-assistant-review-routines.md)        |
| 218 | `26780725b22` | 2026-12-02 | fix(bots): project rooms follow bot and project deletion                                                                 | [03](03-bots-callers-projects-handover.md)   |
| 219 | `cd31b4ea1e5` | 2026-12-02 | fix(bots): no reporting loop survives a leader change or a second loop                                                   | [03](03-bots-callers-projects-handover.md)   |
| 220 | `d2176ed2723` | 2026-12-02 | fix(bots): one Join request per chat and project, dropped after a week                                                   | [03](03-bots-callers-projects-handover.md)   |
| 221 | `78b34b6cb46` | 2026-12-02 | fix(bots): a model switch undoes every step it can, takes the Chat lock, and reports a live chat                         | [04](04-bots-agent-config-memory-fencing.md) |
| 222 | `ca6c41d0d62` | 2026-12-02 | fix(assistant): routine hours and limits show what is saved, never a blank or a guess                                    | [07](07-assistant-review-routines.md)        |
| 223 | `92edbb7de7a` | 2026-12-02 | fix(chat): a continued chat's divider names its agents on mobile and in chat lists                                       | [04](04-bots-agent-config-memory-fencing.md) |
| 224 | `5de9c58e4e1` | 2026-12-02 | fix(cli): reply and automation commands print a held answer instead of crashing                                          | [10](10-usage-artifacts-worker-chats.md)     |
| 225 | `1f527814c13` | 2026-12-02 | fix(bots): a refused Join approval gives the card back instead of showing Joined                                         | [03](03-bots-callers-projects-handover.md)   |
| 226 | `17286434d12` | 2026-12-02 | fix(assistant): the assistant's settings survive the web client's fallback API                                           | [07](07-assistant-review-routines.md)        |
| 227 | `d6f6af13291` | 2026-12-02 | fix(bots): project bot toggles send live bots, build on each other, and resync on failure                                | [03](03-bots-callers-projects-handover.md)   |
| 228 | `e4952c51e8c` | 2026-12-02 | fix(assistant): the window hears when an approved ask failed to run                                                      | [06](06-assistant-asks-safety.md)            |
| 229 | `eb9506121d0` | 2026-12-02 | fix(assistant): each ask card keeps its own busy state                                                                   | [06](06-assistant-asks-safety.md)            |
| 230 | `679315f33d9` | 2026-12-02 | fix(tooling): the fork commit-id check defaults to the upstream branch, not main                                         | [01](01-foundation-fork-store.md)            |
| 231 | `c6a74bf3957` | 2026-12-02 | fix(assistant): satisfy the changed-code gate on this branch's fixes                                                     | [06](06-assistant-asks-safety.md)            |
| 232 | `66f0452219c` | 2026-12-02 | feat(mobile): replace app icons and logo with Orca Pixel artwork                                                         | [15](15-build-ci-packaging-ratchets.md)      |
| 233 | `49dadfd993b` | 2026-12-02 | fix(bots): refuse every start in another bot's home, not only agent launch                                               | [04](04-bots-agent-config-memory-fencing.md) |
| 234 | `56eb72e0b38` | 2026-12-02 | fix(assistant): a meta tool whose effect can't be told asks first                                                        | [06](06-assistant-asks-safety.md)            |
| 235 | `0e559a1d00b` | 2026-12-02 | fix(assistant): a failed meeting prep is tried again inside its window                                                   | [07](07-assistant-review-routines.md)        |
| 236 | `494c6fc2e24` | 2026-12-02 | feat(branding): replace desktop and docs Orca marks with Orca Pixel artwork                                              | [15](15-build-ci-packaging-ratchets.md)      |
| 237 | `392522e101c` | 2026-12-02 | fix(assistant): file writes into another bot's home ask only where approval works                                        | [06](06-assistant-asks-safety.md)            |
| 238 | `1f72c58dc36` | 2026-12-02 | fix(assistant): only the assistant hears mail the owner sent themselves                                                  | [07](07-assistant-review-routines.md)        |
| 239 | `31ad3efccde` | 2026-12-02 | fix(assistant): every held page action rechecks its page at approval                                                     | [06](06-assistant-asks-safety.md)            |
| 240 | `9a3d539a079` | 2026-12-02 | fix(bots): judge a terminal path by where it resolves, not how it is spelled                                             | [04](04-bots-agent-config-memory-fencing.md) |
| 241 | `e1fe7e0053d` | 2026-12-02 | test(bots): call the guarded path resolver as the unary handler it is                                                    | [04](04-bots-agent-config-memory-fencing.md) |
| 242 | `031ff598c04` | 2026-12-02 | fix(assistant): know a read of the outside chats' notes however it is spelled                                            | [06](06-assistant-asks-safety.md)            |
| 243 | `5281ec57643` | 2026-12-02 | fix(bots): a restricted bot's chat runs only on Claude Code however it starts                                            | [04](04-bots-agent-config-memory-fencing.md) |
| 244 | `476af321a80` | 2026-12-02 | fix(branding): keep the dev tray whale visible and add the Orca Web favicon                                              | [15](15-build-ci-packaging-ratchets.md)      |
| 245 | `d404b81dc3b` | 2026-12-02 | fix(assistant): only the owner changes what the assistant's chat with tools does                                         | [06](06-assistant-asks-safety.md)            |
| 246 | `231d3b49a10` | 2026-12-02 | fix(assistant): a call that names a chat by session asks about that chat's bot                                           | [06](06-assistant-asks-safety.md)            |
| 247 | `23a330501d0` | 2026-12-02 | fix(assistant): the read guard sees who is calling, so the assistant reads its own chat                                  | [06](06-assistant-asks-safety.md)            |
| 248 | `5d7510473d9` | 2026-12-02 | fix(fork-store): save at quit even when the profile save fails, and back off retries                                     | [01](01-foundation-fork-store.md)            |
| 249 | `12f98b7639b` | 2026-12-02 | fix(assistant): the nightly prune drops approved tool calls never made again                                             | [07](07-assistant-review-routines.md)        |
| 250 | `b6004bf9f3f` | 2026-12-02 | fix(assistant): a chat reviewed again adds its lines only once                                                           | [07](07-assistant-review-routines.md)        |
| 251 | `0f085f52546` | 2026-12-02 | fix(assistant): a review's change ask says when its text was cut                                                         | [07](07-assistant-review-routines.md)        |
| 252 | `85df96eec11` | 2026-12-02 | fix(bots): a failed project bot toggle is not sent again by the next one                                                 | [03](03-bots-callers-projects-handover.md)   |
| 253 | `e408373dd04` | 2026-12-02 | fix(bots): a repo change moves project rooms only when the project list changes                                          | [03](03-bots-callers-projects-handover.md)   |
| 254 | `9fa012ebeac` | 2026-12-02 | fix(assistant): every ask card control stays inside the card in a narrow panel                                           | [06](06-assistant-asks-safety.md)            |
| 255 | `b27b8cc334c` | 2026-12-02 | fix(bots): a refused Join shows the host's reason once, and a gone request stays closed                                  | [03](03-bots-callers-projects-handover.md)   |
| 256 | `970bf477885` | 2026-12-02 | fix(assistant): satisfy the changed-code gate on the review fixes                                                        | [07](07-assistant-review-routines.md)        |
| 257 | `8d2363b8725` | 2026-12-02 | Use blue for default Orca icon backgrounds                                                                               | [15](15-build-ci-packaging-ratchets.md)      |
| 258 | `9f643731dfa` | 2026-12-02 | fix(bots): the bot-home start guard reuses the start's own workspace                                                     | [04](04-bots-agent-config-memory-fencing.md) |
| 259 | `5d7816d203e` | 2026-12-03 | Fix node-gyp Makefile regeneration with patched pnpm paths                                                               | [15](15-build-ci-packaging-ratchets.md)      |
| 260 | `bff026dadf7` | 2026-12-03 | feat: add chat conditions, Willy default, model switch, bot handoff, Finish archive, theme parity, and project label     | [08](08-desktop-chat-ux.md)                  |
| 261 | `02ca82f5860` | 2026-12-03 | fix(mobile): keep react-native out of the theme module so postinstall bundles build                                      | [15](15-build-ci-packaging-ratchets.md)      |
| 262 | `48d43fd9984` | 2026-12-03 | fix(fork-bots): pass the gate on the chat actions commit                                                                 | [08](08-desktop-chat-ux.md)                  |
| 263 | `0f5d1295f19` | 2026-12-01 | fix(usage): clarify Antigravity usage checking is off by default (#54351)                                                | [10](10-usage-artifacts-worker-chats.md)     |
| 264 | `ae306c9ff0c` | 2026-12-01 | feat(antigravity): enable usage tracking by default (#54408)                                                             | [10](10-usage-artifacts-worker-chats.md)     |
| 265 | `b9ad9cdd578` | 2026-12-02 | fix(antigravity): guard usage polling on stored credentials and hidden status item (#54524)                              | [10](10-usage-artifacts-worker-chats.md)     |
| 266 | `adeb26c56e8` | 2026-12-02 | fix(mobile): automatically render all desktop usage providers in Home Usage tab (#54977)                                 | [10](10-usage-artifacts-worker-chats.md)     |
| 267 | `c64464fa39e` | 2026-12-02 | feat(antigravity): add Usage menu switcher and quiet session restarts (#55247)                                           | [10](10-usage-artifacts-worker-chats.md)     |
| 268 | `2752edff6be` | 2026-12-03 | fix(mobile): keep the chat header clear of the screen corner in the status-bar strip                                     | [09](09-mobile-app.md)                       |
| 269 | `32a8e77a205` | 2026-12-03 | fix(fork-bots): show Resolve only when a chat stopped or failed, and let it ask for a fix                                | [08](08-desktop-chat-ux.md)                  |
| 270 | `c30a237fcd2` | 2026-12-03 | feat(fork-bots): put chat actions first and make Switch provider and Handoff work from the phone                         | [08](08-desktop-chat-ux.md)                  |
| 271 | `3f6e7bc363a` | 2026-12-03 | feat(fork-bots): show the chat provider's usage after the project under the composer                                     | [10](10-usage-artifacts-worker-chats.md)     |
| 272 | `42c2a9701d6` | 2026-12-03 | feat(fork-bots): give worker chats no composer                                                                           | [10](10-usage-artifacts-worker-chats.md)     |
| 273 | `d02a18cf980` | 2026-12-03 | feat(sidebar): give Bots the stronger header and a heavier rule over Projects                                            | [08](08-desktop-chat-ux.md)                  |
| 274 | `6f5f94822ae` | 2026-12-03 | feat(fork-assistant): label Willy "Assistant" in bot lists and set it apart with a rule                                  | [08](08-desktop-chat-ux.md)                  |
| 275 | `56e0c0a48a6` | 2026-12-03 | feat(fork-assistant): open Willy's settings with a Personal assistant block                                              | [08](08-desktop-chat-ux.md)                  |
| 276 | `3dfee2d5564` | 2026-12-03 | feat(sidebar): show bot status on the right and mark unread threads with a green dot                                     | [08](08-desktop-chat-ux.md)                  |
| 277 | `862cd201fd4` | 2026-12-03 | feat(mobile): divide Bots from Projects and fold every project from one Projects header                                  | [09](09-mobile-app.md)                       |
| 278 | `a390a81d871` | 2026-12-03 | feat(mobile): open Willy's settings with a Personal assistant block                                                      | [09](09-mobile-app.md)                       |
| 279 | `81050bf0eaf` | 2026-12-03 | feat(mobile): give every thread row its own status, Finish, unread dot and unread count                                  | [09](09-mobile-app.md)                       |
| 280 | `cd33f5c11a0` | 2026-12-03 | feat(mobile): match the workspace drawer's agent rows to the lists                                                       | [09](09-mobile-app.md)                       |
| 281 | `6f5d0a90d27` | 2026-12-03 | feat(mobile): lead thread long-press sheets with the chat's actions; hand off only to bots                               | [09](09-mobile-app.md)                       |
| 282 | `1e890f7554f` | 2026-12-03 | test(mobile): mock the condition badge icons in the bot chat rows test                                                   | [09](09-mobile-app.md)                       |
| 283 | `123d491d1ac` | 2026-12-03 | fix(fork-bots): sign the in-place model switch with its payload fingerprint                                              | [08](08-desktop-chat-ux.md)                  |
| 284 | `e113d6a58b7` | 2026-12-03 | fix(fork-bots): show Done on a quiet bot with no chat to read from                                                       | [08](08-desktop-chat-ux.md)                  |
| 285 | `f5a1d0afcf0` | 2026-12-03 | fix(mobile): list each provider's live models in Switch provider                                                         | [09](09-mobile-app.md)                       |
| 286 | `8ed5376be29` | 2026-12-03 | fix(fork-bots): mark Willy as the Assistant in the Handoff pickers                                                       | [08](08-desktop-chat-ux.md)                  |
| 287 | `49853cf45da` | 2026-12-03 | fix(mobile): explain the assistant's chat refusal instead of showing its code                                            | [09](09-mobile-app.md)                       |
| 288 | `e5286cd69e5` | 2026-12-03 | fix(mobile): word chat-action errors with the caller's translator                                                        | [09](09-mobile-app.md)                       |
| 289 | `1b3b2cb178a` | 2026-12-03 | fix(mobile): draw the chevron on Switch provider and Handoff instead of its name                                         | [09](09-mobile-app.md)                       |
| 290 | `d79d3e67554` | 2026-12-03 | fix(fork-bots): open the desktop Switch provider dialog on the chat's current model                                      | [08](08-desktop-chat-ux.md)                  |
| 291 | `eb55751e3b2` | 2026-12-03 | fix(mobile): retry an empty Switch provider or Handoff list                                                              | [09](09-mobile-app.md)                       |
| 292 | `8fe5c6341f7` | 2026-12-03 | fix(mobile): mark the Bots header with an icon instead of growing ListGroup                                              | [15](15-build-ci-packaging-ratchets.md)      |
| 293 | `600b9672a4c` | 2026-12-03 | fix(mobile): normalize libsodium's node_modules path for Windows Android builds                                          | [15](15-build-ci-packaging-ratchets.md)      |
| 294 | `6c67a100a41` | 2026-12-03 | feat(mobile): add the TestFlight build profile and an overridable iOS bundle id                                          | [15](15-build-ci-packaging-ratchets.md)      |
| 295 | `20e40545ec0` | 2026-12-04 | chore(mobile): name the App Store Connect app for TestFlight submits                                                     | [15](15-build-ci-packaging-ratchets.md)      |
| 296 | `25dff57c807` | 2026-12-04 | feat(artifacts): let a paired phone list the desktop's artifacts                                                         | [10](10-usage-artifacts-worker-chats.md)     |
| 297 | `98c59287ac2` | 2026-12-04 | feat(mobile): move Usage into Settings                                                                                   | [10](10-usage-artifacts-worker-chats.md)     |
| 298 | `2334704ca10` | 2026-12-04 | feat(mobile): open on a Claude-style menu instead of Home's tabs                                                         | [09](09-mobile-app.md)                       |
| 299 | `5947defbca1` | 2026-12-04 | feat(mobile): start a chat from the menu's New chat                                                                      | [09](09-mobile-app.md)                       |
| 300 | `e5f6778eab5` | 2026-12-04 | feat(mobile): open the menu from a chat's top left                                                                       | [09](09-mobile-app.md)                       |
| 301 | `441d22c3550` | 2026-12-04 | refactor(mobile): name Home's pages for what they are now                                                                | [09](09-mobile-app.md)                       |
| 302 | `37081a07d32` | 2026-12-04 | refactor(mobile): move Home's computer actions into their own hook                                                       | [09](09-mobile-app.md)                       |
| 303 | `708e2ee09b3` | 2026-12-04 | feat(mobile): draw the menu as the Claude app does                                                                       | [09](09-mobile-app.md)                       |
| 304 | `787c0dd03fb` | 2026-12-04 | feat(mobile): draw New chat's choices as the Claude app's composer menu does                                             | [09](09-mobile-app.md)                       |
| 305 | `f85d0cde98d` | 2026-12-04 | feat(mobile): slide the menu over the chat as a drawer                                                                   | [09](09-mobile-app.md)                       |
| 306 | `bd69405c8c3` | 2026-12-05 | feat(fork-bots): give the assistant Orca's blue mark as its picture                                                      | [08](08-desktop-chat-ux.md)                  |
| 307 | `a39c6c99c96` | 2026-12-05 | fix(fork-bots): tie the assistant's default picture to the picture it replaces                                           | [08](08-desktop-chat-ux.md)                  |
| 308 | `1bb2a174505` | 2026-12-05 | fix(artifacts): send a phone only the artifact fields it lists                                                           | [10](10-usage-artifacts-worker-chats.md)     |
| 309 | `8d0dfa03f0f` | 2026-12-05 | fix(mobile): make the Artifacts page honest about each computer                                                          | [10](10-usage-artifacts-worker-chats.md)     |
| 310 | `b9e2ea904f3` | 2026-12-05 | fix(mobile): count a bot worker's wait once in Needs me                                                                  | [09](09-mobile-app.md)                       |
| 311 | `af45c5c71d1` | 2026-12-05 | fix(mobile): steady New chat's choices                                                                                   | [09](09-mobile-app.md)                       |
| 312 | `29e79389220` | 2026-12-05 | fix(mobile): make the menu drawer a proper modal and keep Home's data live                                               | [09](09-mobile-app.md)                       |
| 313 | `c5ffc78b01b` | 2026-12-05 | fix(mobile): settle a chat before its menu opens, and keep Back on older apps                                            | [09](09-mobile-app.md)                       |
| 314 | `8d656a22125` | 2026-12-05 | fix(mobile): polish the menu's lists, search and labels                                                                  | [09](09-mobile-app.md)                       |
| 315 | `a10b5053660` | 2026-12-05 | fix(mobile): give Home's pages real empty states and swipe-back                                                          | [09](09-mobile-app.md)                       |
| 316 | `bfb8ffa8672` | 2026-12-05 | feat(mobile): lay Home out in two panes on an open foldable or wide screen                                               | [09](09-mobile-app.md)                       |
| 317 | `9a2e0f0a978` | 2026-12-05 | fix(mobile): keep the menu drawer clear of side insets and the fold                                                      | [09](09-mobile-app.md)                       |
| 318 | `63b62c5073b` | 2026-12-05 | feat(mobile): lay the menu out as Apple and Claude do on the iPhone Duo                                                  | [09](09-mobile-app.md)                       |
| 319 | `8322182ab96` | 2026-12-05 | feat(fork-bots): show a chat's status as its icon alone                                                                  | [08](08-desktop-chat-ux.md)                  |
| 320 | `1e32417f938` | 2026-12-05 | feat(fork-bots): move Finish off chat rows and call it Finalize Chat                                                     | [08](08-desktop-chat-ux.md)                  |
| 321 | `0a0a1bc2fc9` | 2026-12-05 | feat(bots): keep the assistant frozen at the top of the bots list                                                        | [08](08-desktop-chat-ux.md)                  |
| 322 | `39f6c5740f9` | 2026-12-05 | chore(fork-bots): drop the Finish pill's tooltip string                                                                  | [08](08-desktop-chat-ux.md)                  |
| 323 | `8f3c467dde1` | 2026-12-05 | feat(orchestration): a person can read a worker's chat but not type into it                                              | [10](10-usage-artifacts-worker-chats.md)     |
| 324 | `fd25a633b1a` | 2026-12-05 | fix(bots): keep a bot's background runs out of every chat list                                                           | [08](08-desktop-chat-ux.md)                  |
| 325 | `f12d5f76b9f` | 2026-12-05 | fix(orchestration): tighten the worker chat rule and really hide background runs                                         | [10](10-usage-artifacts-worker-chats.md)     |
| 326 | `0fc50c6241a` | 2026-12-05 | fix(desktop): reach Finalize from workspace cards; keep the frozen assistant usable                                      | [08](08-desktop-chat-ux.md)                  |
| 327 | `454ec83e134` | 2026-12-05 | fix(mobile): drawer, Back, New chat and Finalize fixes from the review                                                   | [09](09-mobile-app.md)                       |
| 328 | `7b9c47ab12c` | 2026-12-05 | fix: classify the phone's artifact list and settle two tests for Finalize Chat                                           | [10](10-usage-artifacts-worker-chats.md)     |
| 329 | `b366be2ab3d` | 2026-12-05 | fix(mobile): Duo side-column buttons for chats and Home pages                                                            | [09](09-mobile-app.md)                       |
| 330 | `fb9433b91ad` | 2026-12-05 | feat: link a worker chat's note to the chat that started it                                                              | [10](10-usage-artifacts-worker-chats.md)     |
| 331 | `786e9dad920` | 2026-12-05 | feat(mobile): workspace chat list with Main, beside chats on wide screens                                                | [09](09-mobile-app.md)                       |
| 332 | `a038db99b92` | 2026-12-05 | feat(mobile): Home lists main chats only; bot rows start a new chat                                                      | [09](09-mobile-app.md)                       |
| 333 | `ead92ecf08d` | 2026-12-05 | fix: Finalize Chat as an Orca message; Switch provider tabs, faster                                                      | [08](08-desktop-chat-ux.md)                  |
| 334 | `ed6567022f0` | 2026-12-05 | feat: list claude.ai pages chats published on the Artifacts page                                                         | [10](10-usage-artifacts-worker-chats.md)     |
| 335 | `4586b42da2a` | 2026-12-05 | feat: DeepSeek balance in usage                                                                                          | [10](10-usage-artifacts-worker-chats.md)     |
| 336 | `745e3993286` | 2026-12-05 | feat(mobile): computer settings on the phone                                                                             | [09](09-mobile-app.md)                       |
| 337 | `0a46cc106ae` | 2026-12-05 | fix: read chat-published artifacts in the SQLite reader worker                                                           | [10](10-usage-artifacts-worker-chats.md)     |
| 338 | `9313da986b7` | 2026-12-06 | fix(mobile): top-bar buttons in the Duo side column on every screen                                                      | [09](09-mobile-app.md)                       |
| 339 | `c08076c3163` | 2026-12-06 | fix(mobile): new bot chats land reliably; workspace pane beside chats                                                    | [09](09-mobile-app.md)                       |
| 340 | `d9ca4d61c70` | 2026-12-06 | feat(mobile): collapse or expand all project groups                                                                      | [09](09-mobile-app.md)                       |
| 341 | `def910903f2` | 2026-12-06 | feat: a bot entry always starts a new chat; bot options on long-press                                                    | [02](02-bots-sidebar-chats.md)               |
| 342 | `db9efe7bf23` | 2026-12-06 | feat(mobile): provider icons and model search in Switch provider                                                         | [09](09-mobile-app.md)                       |
| 343 | `1581bca6a9f` | 2026-12-06 | feat(mobile): open a computer settings from its page and row                                                             | [09](09-mobile-app.md)                       |
| 344 | `bd1734a1fc8` | 2026-12-06 | feat: change the assistant own settings from the owner phone                                                             | [08](08-desktop-chat-ux.md)                  |
| 345 | `03536431957` | 2026-12-06 | fix: a main chat stays working while its workers run; Recents status                                                     | [08](08-desktop-chat-ux.md)                  |
| 346 | `943aa88e3a6` | 2026-12-06 | build(mobile-web): fit the page bundle and clear the PR lint gates                                                       | [15](15-build-ci-packaging-ratchets.md)      |
| 347 | `c615ac4f0e7` | 2026-12-06 | fix(mobile): side-column buttons press their newest action                                                               | [09](09-mobile-app.md)                       |
| 348 | `5c656efcfb0` | 2026-12-06 | fix(mobile): page bars find their focus on the web shell's own stack                                                     | [09](09-mobile-app.md)                       |
| 349 | `e2f7d99fb1e` | 2026-12-06 | feat: Get status in a chat's model menu, phone and desktop                                                               | [08](08-desktop-chat-ux.md)                  |
| 350 | `633637ad771` | 2026-12-06 | fix: Get status sends only its own text and reports refusals                                                             | [08](08-desktop-chat-ux.md)                  |
| 351 | `c1c5a7fae75` | 2026-12-06 | feat(sidebar): a clearer, denser project tree                                                                            | [08](08-desktop-chat-ux.md)                  |
| 352 | `93a688289b7` | 2026-12-06 | feat(mobile): drop the Home title bar when its buttons are in the side column                                            | [09](09-mobile-app.md)                       |
| 353 | `3f9a7b6d5d4` | 2026-12-06 | feat: suggest the next message in a chat's empty composer                                                                | [08](08-desktop-chat-ux.md)                  |
| 354 | `996a5eab244` | 2026-12-06 | fix(mobile): keep the Home menu top inset when it has no title bar                                                       | [09](09-mobile-app.md)                       |
| 355 | `a50034dafc0` | 2026-12-06 | fix(sidebar): tree spacing and toggle follow the sidebar tokens and gaps                                                 | [08](08-desktop-chat-ux.md)                  |
| 356 | `b33338dfd35` | 2026-12-06 | fix(sidebar): children toggle colours come from a ghost-sidebar button variant                                           | [08](08-desktop-chat-ux.md)                  |
| 357 | `643ced5a836` | 2026-12-06 | fix: suggested replies own the composer, run tool-free and stay off drafts                                               | [08](08-desktop-chat-ux.md)                  |
| 358 | `64fc8962adc` | 2026-12-06 | fix: keep the server bundle ASCII and fit the phone web budget                                                           | [15](15-build-ci-packaging-ratchets.md)      |
| 359 | `8799c8161fa` | 2026-12-06 | feat(mobile): main-menu button first on every screen; side-column order and claim stack                                  | [09](09-mobile-app.md)                       |
| 360 | `15aa96cc701` | 2026-12-06 | feat(mobile): Home menu without the title row; Tasks moves into the main menu                                            | [09](09-mobile-app.md)                       |
| 361 | `ed3b8f7c098` | 2026-12-06 | feat(mobile): bots panel from chats                                                                                      | [09](09-mobile-app.md)                       |
| 362 | `00ab7501601` | 2026-12-06 | feat(mobile): Projects header with collapse-all and new; bot chats leave Projects                                        | [09](09-mobile-app.md)                       |
| 363 | `e9ffcc51437` | 2026-12-06 | feat(mobile): Source control, Files and Checks open inside the chat sidebar; drop the right dock                         | [09](09-mobile-app.md)                       |
| 364 | `b66098a5f5a` | 2026-12-06 | feat: chat and bot options on long-press and desktop row menus everywhere                                                | [08](08-desktop-chat-ux.md)                  |
| 365 | `25e5bb76341` | 2026-12-06 | feat: working indicators animate; chat status always visible                                                             | [08](08-desktop-chat-ux.md)                  |
| 366 | `6cf66411866` | 2026-12-06 | fix(assistant): Willy starts worker chats in its home; fenced commands; new chats open                                   | [10](10-usage-artifacts-worker-chats.md)     |
| 367 | `4edcfec3fc8` | 2026-12-06 | feat: provider switch keeps the chat; copy, edit and retry on messages                                                   | [08](08-desktop-chat-ux.md)                  |
| 368 | `194f96e74a4` | 2026-12-06 | feat: Compact / Normal / Comfortable density on desktop and mobile                                                       | [08](08-desktop-chat-ux.md)                  |
| 369 | `8d718f8278e` | 2026-12-06 | fix(mobile): alerts show immediately while the app is open                                                               | [09](09-mobile-app.md)                       |
| 370 | `8e03bc84d6f` | 2026-12-06 | fix(mobile): empty top bars collapse to a gap; raise the phone web budget                                                | [09](09-mobile-app.md)                       |
| 371 | `a7e8ecb216d` | 2026-12-06 | fix: keep Edit and Retry inside React Compiler's rules                                                                   | [08](08-desktop-chat-ux.md)                  |
| 372 | `8956ba1f300` | 2026-12-06 | fix: row menus load the Switch and Handoff dialogs on pick                                                               | [08](08-desktop-chat-ux.md)                  |
| 373 | `408e92013ad` | 2026-12-12 | fix: resolve 54 confirmed bugs from full-codebase audit                                                                  | [11](11-audit-and-security-fixes.md)         |
| 374 | `0f42e26b049` | 2026-12-13 | Bundle the FAS-03 avatar for Willy                                                                                       | [12](12-mascots-avatars.md)                  |
| 375 | `bef3dcff6a4` | 2026-12-13 | feat: answer Needs you items from Chat and Items in one click                                                            | [13](13-needs-you-cards.md)                  |
| 376 | `7804c64f925` | 2026-12-13 | fix: Needs you cards answer the question they show, once, on every surface                                               | [13](13-needs-you-cards.md)                  |
| 377 | `d0f7aac79d9` | 2026-12-13 | Replace the selectable mascots with 15 fuzzy sea creatures                                                               | [12](12-mascots-avatars.md)                  |
| 378 | `648cf7a9f1d` | 2026-12-13 | fix: phone Needs you cards answer bare moves in Items and other bots' items in group rooms                               | [13](13-needs-you-cards.md)                  |
| 379 | `9d48fef984f` | 2026-12-13 | build: raise the phone web eager bundle cap by 12 KiB for Needs you cards                                                | [13](13-needs-you-cards.md)                  |
| 380 | `31097d1ea13` | 2026-12-13 | Draw mascot Slack icons on the host and default each mascot to its own swatch                                            | [12](12-mascots-avatars.md)                  |
| 381 | `bd0d7b597b5` | 2026-12-13 | fix(mobile): name a current mascot in the quiet-answers test                                                             | [12](12-mascots-avatars.md)                  |
| 382 | `976f0d47c9d` | 2026-12-13 | fix(source-control): send forge credentials only to allowed API base URLs (R7a, R7b, R7c)                                | [11](11-audit-and-security-fixes.md)         |
| 383 | `9b159ad661e` | 2026-12-13 | fix(browser): stage file transfers only in owned, non-symlink directories                                                | [11](11-audit-and-security-fixes.md)         |
| 384 | `38676a950de` | 2026-12-13 | fix(fork-bots): canonical bot-home containment for assistant read guards                                                 | [11](11-audit-and-security-fixes.md)         |
| 385 | `bdfd3c616fe` | 2026-12-13 | fix(claude): restart a kept agent when its bot plugin switches change                                                    | [04](04-bots-agent-config-memory-fencing.md) |
| 386 | `ddebda54d5f` | 2026-12-13 | fix(ai-vault-search): close the writer connection on failed open and retirement                                          | [11](11-audit-and-security-fixes.md)         |
| 387 | `27c4c939410` | 2026-12-13 | fix(ai-vault): quote cmd resume lines so cmd cannot reparse them                                                         | [11](11-audit-and-security-fixes.md)         |
| 388 | `621b07f107f` | 2026-12-13 | fix(agent-hooks): reject non-origin-form hook URLs and never hang a request                                              | [11](11-audit-and-security-fixes.md)         |
| 389 | `dc330817650` | 2026-12-13 | fix(git): ignore symlinks under symlinked worktree ancestors                                                             | [11](11-audit-and-security-fixes.md)         |
| 390 | `cb914667971` | 2026-12-13 | fix(remote-runtime): ignore pipe errors from fast-exiting VM recipes                                                     | [11](11-audit-and-security-fixes.md)         |
| 391 | `c28c7369522` | 2026-12-13 | fix(mobile): rebuild the iOS audio engine after a media services reset                                                   | [15](15-build-ci-packaging-ratchets.md)      |
| 392 | `48a1eb4eaf3` | 2026-12-13 | test: make pre-sync test gates deterministic                                                                             | [15](15-build-ci-packaging-ratchets.md)      |
| 393 | `50ddd4a950e` | 2026-12-13 | ci: ignore two verified relay test fixtures in Gitleaks history                                                          | [15](15-build-ci-packaging-ratchets.md)      |
| 394 | `5d11484d724` | 2026-12-13 | fix(mobile): draw list bot pictures from the newest listed record                                                        | [12](12-mascots-avatars.md)                  |
| 395 | `449edb0ab6c` | 2026-12-13 | feat(bots): add Fuzzy Orca (Willy) as selectable mascot F16                                                              | [12](12-mascots-avatars.md)                  |
| 396 | `c8370feaa2f` | 2026-12-13 | feat(assistant): make F16 Willy's default picture                                                                        | [12](12-mascots-avatars.md)                  |
| 397 | `7cb164c5c17` | 2026-12-13 | fix(assistant): keep owner pictures and damaged homes out of Willy's F16 move                                            | [12](12-mascots-avatars.md)                  |
| 398 | `96fb783d39d` | 2026-12-13 | fix(mobile): draw list pictures from the row's own host and fresh reads                                                  | [12](12-mascots-avatars.md)                  |
| 399 | `311c1d713de` | 2026-12-13 | fix(mobile): show eight mascots a row in a tablet drawer, with concentric rings                                          | [12](12-mascots-avatars.md)                  |
| 400 | `cec118f8070` | 2026-12-13 | test(bots): scan Slack icon alphas in a loop, not a spread                                                               | [12](12-mascots-avatars.md)                  |
| 401 | `c4f11fd705c` | 2026-12-13 | test(mobile): name the fields the newest-listed test sets                                                                | [12](12-mascots-avatars.md)                  |
| 402 | `4aad99d233f` | 2026-12-13 | fix(mobile): read a relayed chat's bot picture from its server's list                                                    | [12](12-mascots-avatars.md)                  |
| 403 | `29a686ea7dd` | 2026-12-13 | fix(mobile): redraw the phone's bot rows from an edit made in a WebView page                                             | [12](12-mascots-avatars.md)                  |
| 404 | `af224dde013` | 2026-12-13 | fix(bots): show mascots to phone apps built before them as tile uploads                                                  | [12](12-mascots-avatars.md)                  |
| 405 | `fa695b47d40` | 2026-12-13 | Reject bot offers on agents without memory fencing                                                                       | [14](14-willy-owner-authority.md)            |
| 406 | `17c643c361f` | 2026-12-13 | Grant Willy shared bot operations in verified owner turns                                                                | [14](14-willy-owner-authority.md)            |
| 407 | `a0a1feb4ce0` | 2026-12-13 | Keep bot offers compatible with restricted memory                                                                        | [14](14-willy-owner-authority.md)            |
| 408 | `5c9345c399a` | 2026-12-13 | Keep mobile bot form agents typed                                                                                        | [14](14-willy-owner-authority.md)            |
| 409 | `1b366b313c7` | 2026-12-13 | Tighten Willy owner-chat authorization and approvals                                                                     | [14](14-willy-owner-authority.md)            |
| 410 | `886b3fad459` | 2026-12-13 | Bind Willy owner permissions to isolated provider inputs                                                                 | [14](14-willy-owner-authority.md)            |
| 411 | `69bb0a50cd0` | 2026-12-13 | Verify Willy owner turns on native Antigravity                                                                           | [14](14-willy-owner-authority.md)            |
| 412 | `b9c8f803322` | 2026-12-13 | Verify agent-bound Willy bot offers in owner chat                                                                        | [14](14-willy-owner-authority.md)            |
| 413 | `223b48c0bf4` | 2026-12-13 | Authenticate the bot offer fixture in the merged RPC test                                                                | [14](14-willy-owner-authority.md)            |

## A.2 Merge commits

35 merges, all covered by [17](17-merges-and-upstream-sync.md) (with conflict-resolution inspection).

| #   | SHA           | Date       | Subject                                                                                                             | Section                              |
| --- | ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | `6ff8c322748` | 2026-12-01 | Merge upstream stablyai/orca main (e3dcf67900e) into the bots-first fork                                            | [17](17-merges-and-upstream-sync.md) |
| 2   | `c7a0f66399e` | 2026-12-02 | Merge Bots mobile test fix into Assistant                                                                           | [17](17-merges-and-upstream-sync.md) |
| 3   | `9900fa2ba01` | 2026-12-02 | Carry forward the cloud dependency fix before daemon protocol 66                                                    | [17](17-merges-and-upstream-sync.md) |
| 4   | `0455d97b13b` | 2026-12-02 | Carry forward protocol 66 and the cloud audit fix                                                                   | [17](17-merges-and-upstream-sync.md) |
| 5   | `3fd1ad428f1` | 2026-12-02 | Carry forward upstream launcher changes and baseline fixes before protocol 67                                       | [17](17-merges-and-upstream-sync.md) |
| 6   | `0bce8e05ffc` | 2026-12-02 | Carry the verified upstream sync stages into the final baseline                                                     | [17](17-merges-and-upstream-sync.md) |
| 7   | `d294a897f7f` | 2026-12-02 | Merge the updated upstream baseline into the feature branch                                                         | [17](17-merges-and-upstream-sync.md) |
| 8   | `05970b5f1f1` | 2026-12-02 | Merge the updated upstream baseline into the feature branch                                                         | [17](17-merges-and-upstream-sync.md) |
| 9   | `66c9473ef4c` | 2026-12-02 | Merge the validated baseline revisions through Bots                                                                 | [17](17-merges-and-upstream-sync.md) |
| 10  | `f50dabe0773` | 2026-12-02 | Merge pull request #5 from loadxf/sync/upstream-01-launchers                                                        | [17](17-merges-and-upstream-sync.md) |
| 11  | `aa8ef414363` | 2026-12-02 | Merge pull request #6 from loadxf/sync/upstream-02-protocol-66                                                      | [17](17-merges-and-upstream-sync.md) |
| 12  | `40ba32097ae` | 2026-12-02 | Merge pull request #7 from loadxf/sync/upstream-03-launchers                                                        | [17](17-merges-and-upstream-sync.md) |
| 13  | `07707c4fb4b` | 2026-12-02 | Merge pull request #8 from loadxf/sync/upstream-04-protocol-67                                                      | [17](17-merges-and-upstream-sync.md) |
| 14  | `30b8de5c29c` | 2026-12-02 | Merge pull request #1 from loadxf/sync/upstream-2026-12-01                                                          | [17](17-merges-and-upstream-sync.md) |
| 15  | `f8174facfff` | 2026-12-02 | Merge pull request #2 from loadxf/loadxf/iphone-duo-top-edge                                                        | [17](17-merges-and-upstream-sync.md) |
| 16  | `37e548305cc` | 2026-12-02 | Merge pull request #3 from loadxf/loadxf/bots-first-build                                                           | [17](17-merges-and-upstream-sync.md) |
| 17  | `af3c976fa9c` | 2026-12-02 | Merge pull request #4 from loadxf/loadxf/assistant-build                                                            | [17](17-merges-and-upstream-sync.md) |
| 18  | `40fbd44fdd1` | 2026-12-02 | Merge pull request #9 from loadxf/loadxf/fix-rpc-golden-checksum                                                    | [17](17-merges-and-upstream-sync.md) |
| 19  | `3e632465f06` | 2026-12-02 | Merge pull request #11 from loadxf/loadxf/fix-worker-dock-focus                                                     | [17](17-merges-and-upstream-sync.md) |
| 20  | `7c273788145` | 2026-12-02 | Merge pull request #10 from loadxf/loadxf/fix-ws-advisory                                                           | [17](17-merges-and-upstream-sync.md) |
| 21  | `86d2af777a7` | 2026-12-03 | Merge pull request #13 from loadxf/loadxf/full-codebase-bug-scan                                                    | [17](17-merges-and-upstream-sync.md) |
| 22  | `5ff10ac52c0` | 2026-12-03 | Merge branch 'main' into loadxf/orca-pixel-branding                                                                 | [17](17-merges-and-upstream-sync.md) |
| 23  | `a782da97fc0` | 2026-12-03 | Merge pull request #14 from loadxf/loadxf/orca-pixel-branding                                                       | [17](17-merges-and-upstream-sync.md) |
| 24  | `7441d113778` | 2026-12-03 | Merge pull request #12 from loadxf/loadxf/fix-tar-native-tooling                                                    | [17](17-merges-and-upstream-sync.md) |
| 25  | `92c4ac398aa` | 2026-12-03 | Merge pull request #15 from loadxf/loadxf/chat-list-ux-fixes                                                        | [17](17-merges-and-upstream-sync.md) |
| 26  | `26d7b496230` | 2026-12-04 | Merge pull request #16 from loadxf/loadxf/testflight-asc-app-id                                                     | [17](17-merges-and-upstream-sync.md) |
| 27  | `c276ac1312c` | 2026-12-05 | Merge pull request #17 from loadxf/loadxf/claude-style-menu                                                         | [17](17-merges-and-upstream-sync.md) |
| 28  | `c41b747f882` | 2026-12-05 | Merge pull request #18 from loadxf/loadxf/mobile-fixes-dec05                                                        | [17](17-merges-and-upstream-sync.md) |
| 29  | `1de96968592` | 2026-12-06 | Merge pull request #19 from loadxf/loadxf/mobile-audit-dec06                                                        | [17](17-merges-and-upstream-sync.md) |
| 30  | `82debdf5f45` | 2026-12-06 | Merge pull request #20 from loadxf/loadxf/mobile-round-dec06b                                                       | [17](17-merges-and-upstream-sync.md) |
| 31  | `cb55d001a81` | 2026-12-13 | Merge loadxf/fuzzy-sea-creature-avatars (31097d1ea13): Willy FAS-03 avatar and fuzzy sea creature mascots           | [17](17-merges-and-upstream-sync.md) |
| 32  | `2b8a795787c` | 2026-12-13 | Merge loadxf/needs-me-cards (9d48fef984f): clickable Needs you cards in Chat and Items                              | [17](17-merges-and-upstream-sync.md) |
| 33  | `c2348adc283` | 2026-12-13 | Merge loadxf/recents-avatars-willy-f16 (item 61): Recents/avatar fixes and F16 Willy mascot                         | [17](17-merges-and-upstream-sync.md) |
| 34  | `80b58afa958` | 2026-12-13 | Merge loadxf/native-avatar-compatibility-61 (item 61): show mascots to phone apps built before them as tile uploads | [17](17-merges-and-upstream-sync.md) |
| 35  | `2581f86fa68` | 2026-12-13 | Merge Willy owner chat parity with bot memory fencing                                                               | [17](17-merges-and-upstream-sync.md) |
