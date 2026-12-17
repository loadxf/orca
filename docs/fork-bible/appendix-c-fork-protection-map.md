> Source: branch `sync/upstream-20261213`, tip `e1e64860c9b` at snapshot 2026-12-15 10:18:54 UTC, path `docs/upstream-sync/2026-12-13/fork-protection-map.md`. Copied verbatim below; this file exists only on that branch, not on `main`.

# Fork protection map: 2026-12-13 upstream sync

What the `loadxf/orca` fork changed since it last took upstream, and which of those changes an upstream commit must not silently overwrite. Used to tier the rows in the [ledger](./ledger.md).

## Inputs

- **Fork base (B)**: `50ddd4a950e2516a76b99b25eb8606c8afd1350b`: `refs/remotes/origin/main` and the start of `sync/upstream-20261213`; `git ls-remote origin refs/heads/main` returned the same SHA at about 2026-12-13T18:44Z
- **Local tag**: `sync-base-20261213` -> `50ddd4a950e2516a76b99b25eb8606c8afd1350b` (lightweight, created by this run after checking it did not exist; local only, not on origin)
- **Upstream target (T)**: `907a322ad9fcc19a4285a400a42d41da48e79b4c`, read from `refs/remotes/upstream/main` after the fetch finished at 2026-12-13T18:46:58Z; not fetched again
- **T commit**: committed 2026-12-13T10:43:46-08:00 by GitHub, author daikaginza, `fix(editor): classify out-of-line C++ member definitions as function symbols (#67320)`; GPG-signed with key `B5690EEEBB952194`, which is not in the local keyring, so the signature was not verified
- **T ref provenance**: reflog of `refs/remotes/upstream/main`: fast-forward `da064d281f57..907a322ad9fc` by `fetch --no-tags --no-auto-gc --no-auto-maintenance --no-write-fetch-head upstream main`; the earlier value `da064d281f5` came from a 2026-12-03 `fetch --filter=blob:none https://github.com/stablyai/orca.git main` and is not the target
- **Merge-base(B, T)**: `e3dcf67900ec1f57245eb7513ad6ac5839ffb3c2` (2026-12-01T15:29:58Z, `perf(mobile-browser): reuse TextDecoder in screencast protocol (#54111)`), the upstream parent of fork merge `6ff8c322748`
- **Range**: `git rev-list --reverse --first-parent B..T`: 5302 commits, all single-parent (0 merges); `git rev-list --count B..T` is also 5302; T is not an ancestor of B, so the target is not yet contained
- **Fork side**: `T..B`: 425 commits (393 non-merge, 32 merge)
- **upstream remote**: fetch URL `https://github.com/stablyai/orca.git`, push URL `DISABLED` (`git remote get-url --push upstream`), default refspec `+refs/heads/*:refs/remotes/upstream/*`; added by this run
- **rerere**: `rerere.enabled=true` in the repository config (`B:/orca/.git/config`, local scope), because `extensions.worktreeConfig` is not enabled and enabling it would change other worktrees; no other setting changed. It applies to every worktree of the repository.

- Net: `git diff -M --name-status` merge-base..B. Historical: `git log -M --name-status` of the 393 non-merge fork commits; merges are excluded because their first-parent diffs carry synced upstream changes.
- `Provenance` `net only (merge resolution)` marks a path changed in the net diff that no non-merge fork commit touched (its change came in a merge resolution).
- Item IDs per path come from the subjects of the non-merge fork commits that touched it.

## Fork footprint

- Net diff merge-base..fork: 1821 paths: 674 added, 967 modified, 165 deleted, 15 renamed.
- Historical (non-merge fork commits): 1851 paths; 20 of them are touched historically but unchanged or absent in the net diff.
- Fork commits since the merge-base: 425 (393 non-merge, 32 merge).

## Item IDs from fork commit subjects

Parser: the one in `config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs`: an ID is `[A-Z][0-9]{1,2}[a-z]?` in brackets, and a valid subject ends with exactly one of them. Counted over the 393 non-merge fork commits by trailing ID.

| Item ID | Commits |
| ------- | ------- |
| A01     | 1       |
| A02     | 1       |
| A03     | 4       |
| A04     | 1       |
| A05     | 2       |
| A06     | 1       |
| A07     | 4       |
| A08     | 4       |
| A09     | 5       |
| A10     | 2       |
| A11     | 1       |
| A12     | 1       |
| A13     | 1       |
| A14     | 1       |
| A15     | 1       |
| A18     | 1       |
| A19     | 3       |
| A20     | 1       |
| A21     | 1       |
| A22     | 1       |
| A23     | 1       |
| A24     | 1       |
| A25     | 1       |
| A26     | 1       |
| A27     | 1       |
| A28     | 1       |
| A29     | 1       |
| A30     | 1       |
| A31     | 1       |
| A32     | 1       |
| A33     | 1       |
| A34     | 2       |
| A35     | 1       |
| A36     | 1       |
| A37     | 1       |
| A38     | 1       |
| A39     | 1       |
| A40     | 1       |
| A41     | 1       |
| A42     | 1       |
| A43     | 1       |
| A44     | 1       |
| A45     | 1       |
| A46     | 1       |
| A47     | 1       |
| A48     | 2       |
| A49     | 1       |
| A50     | 1       |
| A51     | 1       |
| A52     | 1       |
| B01     | 1       |
| B02     | 2       |
| B03     | 2       |
| B04     | 1       |
| B05     | 1       |
| B06     | 1       |
| B07     | 1       |
| B08     | 2       |
| B09     | 1       |
| B10     | 1       |
| B11     | 3       |
| B12     | 1       |
| B13     | 1       |
| B14     | 4       |
| B15     | 3       |
| B16     | 3       |
| B17     | 1       |
| B18     | 1       |
| B19     | 2       |
| B20     | 3       |
| B21     | 1       |
| B22     | 1       |
| B23     | 1       |
| B24     | 1       |
| B25     | 1       |
| B26     | 3       |
| B27     | 1       |
| B28     | 2       |
| B29     | 4       |
| B30     | 2       |
| B31     | 1       |
| B32     | 2       |
| B33     | 1       |
| B34     | 1       |
| B35     | 1       |
| B36     | 2       |
| B37     | 1       |
| B38     | 1       |
| B39     | 2       |
| B40     | 4       |
| B41     | 5       |
| B42     | 3       |
| B43     | 3       |
| B44     | 3       |
| B45     | 1       |
| B46     | 2       |
| B47     | 1       |
| B48     | 3       |
| B49     | 1       |
| B50     | 2       |
| F01     | 1       |
| F02     | 1       |
| F03     | 4       |
| P1      | 1       |
| P3      | 2       |
| P4      | 1       |
| R1d     | 1       |

Shape anomalies among non-merge commits (221), by the same rules as the checker:

```text
sha | subject | problem
50ddd4a950e2516a76b99b25eb8606c8afd1350b | ci: ignore two verified relay test fixtures in Gitleaks history | no item id
48a1eb4eaf303cb34023627ab945abe27aefa6a8 | test: make pre-sync test gates deterministic | no item id
c28c7369522130c6d7959e6f649e86522e90acbc | fix(mobile): rebuild the iOS audio engine after a media services reset | no item id
cb91466797167a84de61d5d19f00b5087c5d0042 | fix(remote-runtime): ignore pipe errors from fast-exiting VM recipes | no item id
dc33081765065703f89889e6160725c758aa2fba | fix(git): ignore symlinks under symlinked worktree ancestors | no item id
621b07f107f246c8a9103b0ae84806bcb9724f76 | fix(agent-hooks): reject non-origin-form hook URLs and never hang a request | no item id
27c4c9394108d0bd6064145d52ee5e083b6f334b | fix(ai-vault): quote cmd resume lines so cmd cannot reparse them | no item id
ddebda54d5f75de617cb93395d4775b4ac4d969a | fix(ai-vault-search): close the writer connection on failed open and retirement | no item id
bdfd3c616fe677b57a703a5780f74dc9ee49d074 | fix(claude): restart a kept agent when its bot plugin switches change | no item id
38676a950de7b60cb7c4dc9290d8d06d2c165dcd | fix(fork-bots): canonical bot-home containment for assistant read guards | no item id
9b159ad661efad20e0353b51f833ac9bebc57ba6 | fix(browser): stage file transfers only in owned, non-symlink directories | no item id
976f0d47c9d8e16172fe8262119789ffd4407dee | fix(source-control): send forge credentials only to allowed API base URLs (R7a, R7b, R7c) | no item id
bd0d7b597b54b4eee250f843af5bba107f77dc31 | fix(mobile): name a current mascot in the quiet-answers test | no item id
31097d1ea1373cdcbcfd8d8e6e68bac0d7382e23 | Draw mascot Slack icons on the host and default each mascot to its own swatch | no item id
9d48fef984f8e0056db3f4a860c99dd18fe4eb41 | build: raise the phone web eager bundle cap by 12 KiB for Needs you cards | no item id
648cf7a9f1dec57ecb16ac6d2ed46e666615374e | fix: phone Needs you cards answer bare moves in Items and other bots' items in group rooms | no item id
d0f7aac79d97dd76e951e55e813ff0018ce2b2ba | Replace the selectable mascots with 15 fuzzy sea creatures | no item id
7804c64f925982593e6d6e6a57088ef47ef69d7f | fix: Needs you cards answer the question they show, once, on every surface | no item id
bef3dcff6a4e5c1cdd5caad644554c5d42523a34 | feat: answer Needs you items from Chat and Items in one click | no item id
0f42e26b049fb3c6d3b1f9337fbb9cef0f74dbe5 | Bundle the FAS-03 avatar for Willy | no item id
408e92013ad9947dbe192aafaa4c827782a64bb3 | fix: resolve 54 confirmed bugs from full-codebase audit | no item id
8956ba1f300bd516037cf13dbd096133abf570ef | fix: row menus load the Switch and Handoff dialogs on pick | no item id
a7e8ecb216dc38d95ef17c71867160e1ebfcbd18 | fix: keep Edit and Retry inside React Compiler's rules | no item id
8e03bc84d6f545fcec234f580a0954235afb572c | fix(mobile): empty top bars collapse to a gap; raise the phone web budget | no item id
8d718f8278ef772651c6e5e9748fc15b523a6dbf | fix(mobile): alerts show immediately while the app is open | no item id
194f96e74a4f9731bd7b6e42f9c46ac1fed56ee1 | feat: Compact / Normal / Comfortable density on desktop and mobile | no item id
4edcfec3fc82b350c7e93035d1487b33e9408586 | feat: provider switch keeps the chat; copy, edit and retry on messages | no item id
6cf66411866d39479912b5df92ee305b82c326d4 | fix(assistant): Willy starts worker chats in its home; fenced commands; new chats open | no item id
25e5bb7634194b89bf7b04448505f01945504886 | feat: working indicators animate; chat status always visible | no item id
b66098a5f5ab2d82f8268d2da9ce821cb47452d1 | feat: chat and bot options on long-press and desktop row menus everywhere | no item id
e9ffcc514372b677d4129bde7b534d9b92db09cc | feat(mobile): Source control, Files and Checks open inside the chat sidebar; drop the right dock | no item id
00ab750160123e4a059e1a027514db936f5d3d90 | feat(mobile): Projects header with collapse-all and new; bot chats leave Projects | no item id
ed3b8f7c0984a801d2196b413595af486b26e8dc | feat(mobile): bots panel from chats | no item id
15aa96cc701796869aa57fd2e8c9f97bff0d8cc6 | feat(mobile): Home menu without the title row; Tasks moves into the main menu | no item id
8799c8161fa48cf3c9c705c7a214d2fc0f0dee46 | feat(mobile): main-menu button first on every screen; side-column order and claim stack | no item id
64fc8962adcea3bbd8579c13ad7bf54470eed5f6 | fix: keep the server bundle ASCII and fit the phone web budget | no item id
643ced5a836f3ab3445240e0395a7c8aac1be110 | fix: suggested replies own the composer, run tool-free and stay off drafts | no item id
b33338dfd357f5d7322dd9084e74b3de9df4ee74 | fix(sidebar): children toggle colours come from a ghost-sidebar button variant | no item id
a50034dafc054eba2558575d1a7e3a6148231f23 | fix(sidebar): tree spacing and toggle follow the sidebar tokens and gaps | no item id
996a5eab24428d1b3d59235dfd364957d2bac671 | fix(mobile): keep the Home menu top inset when it has no title bar | no item id
3f9a7b6d5d415461ba1cab52b761b38f0bc4a743 | feat: suggest the next message in a chat's empty composer | no item id
93a688289b70cdca16455de3fd866644c83a9236 | feat(mobile): drop the Home title bar when its buttons are in the side column | no item id
c1c5a7fae757a104f641fdfbffcf2704fd4f4006 | feat(sidebar): a clearer, denser project tree | no item id
633637ad77177b7e3493ff7ebde60e39d3db809a | fix: Get status sends only its own text and reports refusals | no item id
e2f7d99fb1e841c405506cbec69e62e0932468cb | feat: Get status in a chat's model menu, phone and desktop | no item id
5c656efcfb0b1357b5d8b96909551cb97368bd12 | fix(mobile): page bars find their focus on the web shell's own stack | no item id
c615ac4f0e7960273272a14837edcdf22ac092ae | fix(mobile): side-column buttons press their newest action | no item id
943aa88e3a6c1d3db1ac5259dd2461c4c16334a0 | build(mobile-web): fit the page bundle and clear the PR lint gates | no item id
035364319576fce5d60faec224640328a779042e | fix: a main chat stays working while its workers run; Recents status | no item id
bd1734a1fc8298cfde693c0a6435c4da352b7b03 | feat: change the assistant own settings from the owner phone | no item id
1581bca6a9ffbc7a9fde8e47dd463a430e9afcf2 | feat(mobile): open a computer settings from its page and row | no item id
db9efe7bf236ff5396c5c4e35a7478a9778e459f | feat(mobile): provider icons and model search in Switch provider | no item id
def910903f2ce3471e0bdd58a3f517ce1637c531 | feat: a bot entry always starts a new chat; bot options on long-press | no item id
d9ca4d61c704589919a7a188dc3d2bd326e9ce7c | feat(mobile): collapse or expand all project groups | no item id
c08076c316312ee8b835bd2152adc638146acbdb | fix(mobile): new bot chats land reliably; workspace pane beside chats | no item id
9313da986b79256d0a0e626d67a0eddff301a86c | fix(mobile): top-bar buttons in the Duo side column on every screen | no item id
0a46cc106ae22aa2571afdbba6c028128db50242 | fix: read chat-published artifacts in the SQLite reader worker | no item id
745e399328617fc45b1304df657445b50e959e18 | feat(mobile): computer settings on the phone | no item id
4586b42da2a428b5db6fbaeec55f135bf75ab103 | feat: DeepSeek balance in usage | no item id
ed6567022f076489414cb2cbc090ad9a4f5b2de0 | feat: list claude.ai pages chats published on the Artifacts page | no item id
ead92ecf08d5f251195c6108a631dda03048014b | fix: Finalize Chat as an Orca message; Switch provider tabs, faster | no item id
a038db99b9221c5ca0386196661cd77143631c35 | feat(mobile): Home lists main chats only; bot rows start a new chat | no item id
786e9dad920a96fb5aaca99d86dd3ff9fef07623 | feat(mobile): workspace chat list with Main, beside chats on wide screens | no item id
fb9433b91ad234773e00c2490be6331c3e800f02 | feat: link a worker chat's note to the chat that started it | no item id
b366be2ab3d5a79f77b59815d7e0c995ec3ef47d | fix(mobile): Duo side-column buttons for chats and Home pages | no item id
7b9c47ab12c566e67f62b1d2eb88fd0730cc09cd | fix: classify the phone's artifact list and settle two tests for Finalize Chat | no item id
454ec83e134fac4396f9aa97a5db9aa715927718 | fix(mobile): drawer, Back, New chat and Finalize fixes from the review | no item id
0fc50c6241a8ffc0de1822a974ec1a21b64589e2 | fix(desktop): reach Finalize from workspace cards; keep the frozen assistant usable | no item id
f12d5f76b9f46540b03633eadd6d527b0c0b6a37 | fix(orchestration): tighten the worker chat rule and really hide background runs | no item id
fd25a633b1a49156fb364d352b4061a98b940b46 | fix(bots): keep a bot's background runs out of every chat list | no item id
8f3c467dde1672aefa48d3a9429882ce4e62bbbe | feat(orchestration): a person can read a worker's chat but not type into it | no item id
39f6c5740f97ed872f19b97ea2cf56abdcb6fe87 | chore(fork-bots): drop the Finish pill's tooltip string | no item id
0a0a1bc2fc95889d9992250d3b10c620e67547fb | feat(bots): keep the assistant frozen at the top of the bots list | no item id
1e32417f93891647a5729985c69776e43b8c7318 | feat(fork-bots): move Finish off chat rows and call it Finalize Chat | no item id
8322182ab96c83f543b9cfe11aeabc6865d26709 | feat(fork-bots): show a chat's status as its icon alone | no item id
63b62c5073b2167b34c4bb036940c5ba83f58fa4 | feat(mobile): lay the menu out as Apple and Claude do on the iPhone Duo | no item id
9a2e0f0a97850b2bc03d4c9ea2a7b19b12559c2e | fix(mobile): keep the menu drawer clear of side insets and the fold | no item id
bfb8ffa86720abda05af54301569f947f0b97f43 | feat(mobile): lay Home out in two panes on an open foldable or wide screen | no item id
a10b50536609f77f995fad666822e9874dc41aaf | fix(mobile): give Home's pages real empty states and swipe-back | no item id
8d656a2212572bb77b8a9384057e6a50ab26a1dc | fix(mobile): polish the menu's lists, search and labels | no item id
c5ffc78b01beb7919cbd2fa71e6c18e5aa6bf514 | fix(mobile): settle a chat before its menu opens, and keep Back on older apps | no item id
29e79389220e8efa4ef2e7bade5712dc9ff819f6 | fix(mobile): make the menu drawer a proper modal and keep Home's data live | no item id
af45c5c71d13ea8d85c1adf3c165c727d0f0fb3b | fix(mobile): steady New chat's choices | no item id
b9e2ea904f388121ee97496ac436150c9cd1c2e6 | fix(mobile): count a bot worker's wait once in Needs me | no item id
8d0dfa03f0fda3f053b8ec58d69b1d824640df1c | fix(mobile): make the Artifacts page honest about each computer | no item id
1bb2a174505aded5950e65f47e0ed2096fa1fbc3 | fix(artifacts): send a phone only the artifact fields it lists | no item id
a39c6c99c9637631f3bc413eadb497633955918a | fix(fork-bots): tie the assistant's default picture to the picture it replaces | no item id
bd69405c8c3f6a194a9884aad934cf52466d3288 | feat(fork-bots): give the assistant Orca's blue mark as its picture | no item id
f85d0cde98d898f4cdcb722d30ffdd98f6432768 | feat(mobile): slide the menu over the chat as a drawer | no item id
787c0dd03fbfca49095f8c359f27a59cfcff307c | feat(mobile): draw New chat's choices as the Claude app's composer menu does | no item id
708e2ee09b3ce1d0298a8510b467d7e7c7b08db7 | feat(mobile): draw the menu as the Claude app does | no item id
37081a07d3296eba40913fa9f6a0974d403da728 | refactor(mobile): move Home's computer actions into their own hook | no item id
441d22c3550334de3d2ce9e278a3651388c5d280 | refactor(mobile): name Home's pages for what they are now | no item id
e5f6778eab57223e3a8c14bbc1e5cff35ebbaf77 | feat(mobile): open the menu from a chat's top left | no item id
5947defbca14f3efb4654c27ed768b8da80e20a8 | feat(mobile): start a chat from the menu's New chat | no item id
2334704ca1062a2554d05f02a8d00f80397f523d | feat(mobile): open on a Claude-style menu instead of Home's tabs | no item id
98c59287ac27028c526b1d6be833fc5f032f6960 | feat(mobile): move Usage into Settings | no item id
25dff57c807f5af584fe06202bb85f2bf9400b9c | feat(artifacts): let a paired phone list the desktop's artifacts | no item id
20e40545ec02e930318a5898a71cdffbe0292df0 | chore(mobile): name the App Store Connect app for TestFlight submits | no item id
6c67a100a4157f17d6560921ac859ae9bdc0146e | feat(mobile): add the TestFlight build profile and an overridable iOS bundle id | no item id
600b9672a4cd6a34bdf4f81ba922d1ef164e8d99 | fix(mobile): normalize libsodium's node_modules path for Windows Android builds | no item id
8fe5c6341f7e2281010784cbc26995f30c2e1e91 | fix(mobile): mark the Bots header with an icon instead of growing ListGroup | no item id
eb55751e3b262d72cafe1e1362a98741fde3590b | fix(mobile): retry an empty Switch provider or Handoff list | no item id
d79d3e675543a2c2e6eee6c8491ec765b7b2fcb5 | fix(fork-bots): open the desktop Switch provider dialog on the chat's current model | no item id
1b3b2cb178a2c109767b5019cdbbc57f6fc5cd37 | fix(mobile): draw the chevron on Switch provider and Handoff instead of its name | no item id
e5286cd69e58c0b019a26398a8c58ddb943d01ab | fix(mobile): word chat-action errors with the caller's translator | no item id
49853cf45dadd9424b67f7572cb51ae74bdb67ea | fix(mobile): explain the assistant's chat refusal instead of showing its code | no item id
8ed5376be299b6213b6a5369e68c0033e708f023 | fix(fork-bots): mark Willy as the Assistant in the Handoff pickers | no item id
f5a1d0afcf091becc7ed4bd2bf733a82a3629e53 | fix(mobile): list each provider's live models in Switch provider | no item id
e113d6a58b755ae110e79c0739a9af594a2d6007 | fix(fork-bots): show Done on a quiet bot with no chat to read from | no item id
123d491d1ac77f7318b8f6b5964dece9891e33ae | fix(fork-bots): sign the in-place model switch with its payload fingerprint | no item id
1e890f7554f5216a1c0161bcf4666ef2b18f8080 | test(mobile): mock the condition badge icons in the bot chat rows test | no item id
6f5d0a90d27db336b176116656a6383b9ef76dad | feat(mobile): lead thread long-press sheets with the chat's actions; hand off only to bots | no item id
cd33f5c11a043f420347880416b092554b8a9bfa | feat(mobile): match the workspace drawer's agent rows to the lists | no item id
81050bf0eaf224ae9572f5a865e5e9e3e9070d71 | feat(mobile): give every thread row its own status, Finish, unread dot and unread count | no item id
a390a81d87106a420a30e43e0b878237c21967fd | feat(mobile): open Willy's settings with a Personal assistant block | no item id
862cd201fd4de5d732deea44bdff5dd9a2a6e5b0 | feat(mobile): divide Bots from Projects and fold every project from one Projects header | no item id
3dfee2d5564b7dc702359fb51b6aa872aa72dc93 | feat(sidebar): show bot status on the right and mark unread threads with a green dot | no item id
56e0c0a48a6919ae1cb00d0e4331ef5d6b408dbd | feat(fork-assistant): open Willy's settings with a Personal assistant block | no item id
6f5f94822aebb316c091a0461758c5e5ae3becd0 | feat(fork-assistant): label Willy "Assistant" in bot lists and set it apart with a rule | no item id
d02a18cf9802d1fd417fb1fc4535092674d9dbec | feat(sidebar): give Bots the stronger header and a heavier rule over Projects | no item id
42c2a9701d60e4ba7b1ee4cd08ecdee998189e0d | feat(fork-bots): give worker chats no composer | no item id
3f6e7bc363ad2d292eaaf8996c9e60fcf1300aa3 | feat(fork-bots): show the chat provider's usage after the project under the composer | no item id
c30a237fcd267fbbc8202d38d57dedfd5501e1f0 | feat(fork-bots): put chat actions first and make Switch provider and Handoff work from the phone | no item id
32a8e77a2054355e9f58777edc44ecef7b755da3 | fix(fork-bots): show Resolve only when a chat stopped or failed, and let it ask for a fix | no item id
2752edff6be5379f4febb3f989d9c5801704274f | fix(mobile): keep the chat header clear of the screen corner in the status-bar strip | no item id
c64464fa39e3f3e94a34c64b6b6d26e8837fd2ef | feat(antigravity): add Usage menu switcher and quiet session restarts (#55247) | no item id
adeb26c56e812fbe5e724c75e190fb7ac9fbbc51 | fix(mobile): automatically render all desktop usage providers in Home Usage tab (#54977) | no item id
b9ad9cdd5788f7db42b64be3227c4bc647663552 | fix(antigravity): guard usage polling on stored credentials and hidden status item (#54524) | no item id
ae306c9ff0cd369a81a8b8a85e5729ac6c610db0 | feat(antigravity): enable usage tracking by default (#54408) | no item id
0f5d1295f19497c8a356c354598b5bc3c1a6dd3b | fix(usage): clarify Antigravity usage checking is off by default (#54351) | no item id
48d43fd9984d9b36139952c1e0f07151edd755b1 | fix(fork-bots): pass the gate on the chat actions commit | no item id
02ca82f5860cc44a4a8026db841ae09d5257ee0c | fix(mobile): keep react-native out of the theme module so postinstall bundles build | no item id
bff026dadf7e12f8c3fff3eed3d04e3d5da7a02f | feat: add chat conditions, Willy default, model switch, bot handoff, Finish archive, theme parity, and project label | no item id
5d7816d203ee3cf4d16d6f2600bb53ee90238a04 | Fix node-gyp Makefile regeneration with patched pnpm paths | no item id
9f643731dfa13af53182c406b708d23257782e60 | fix(bots): the bot-home start guard reuses the start's own workspace | no item id
8d2363b8725d8595d678c03a87c30784eb177e48 | Use blue for default Orca icon backgrounds | no item id
970bf4778852c526f93856da2b1c018bdaea5012 | fix(assistant): satisfy the changed-code gate on the review fixes | no item id
b27b8cc334cc736e8cadd39cc71f422cfc1268e3 | fix(bots): a refused Join shows the host's reason once, and a gone request stays closed | no item id
9fa012ebeac7e1f9e9492dd239d4ee93b210dc69 | fix(assistant): every ask card control stays inside the card in a narrow panel | no item id
e408373dd04576bf7f045c710681e8c4e3199941 | fix(bots): a repo change moves project rooms only when the project list changes | no item id
85df96eec11699db3e6122c647acba26e903a52b | fix(bots): a failed project bot toggle is not sent again by the next one | no item id
0f085f525461fea3c202ffcde2df850b8b3e4d6f | fix(assistant): a review's change ask says when its text was cut | no item id
b6004bf9f3f9bd5972b6f7a9f347d43fbc188843 | fix(assistant): a chat reviewed again adds its lines only once | no item id
12f98b7639b6c0867ad6a323e86c6b4184eddf97 | fix(assistant): the nightly prune drops approved tool calls never made again | no item id
5d7510473d9a0796e5a219e2bec7d302121b09be | fix(fork-store): save at quit even when the profile save fails, and back off retries | no item id
23a330501d09632eb3cfe6c9560743be1acb47a1 | fix(assistant): the read guard sees who is calling, so the assistant reads its own chat | no item id
231d3b49a10f39bc4c9a5e22a39498fa53e53c19 | fix(assistant): a call that names a chat by session asks about that chat's bot | no item id
d404b81dc3b4d10ba0e392bacdec151c284a45a4 | fix(assistant): only the owner changes what the assistant's chat with tools does | no item id
476af321a80df7268912e8af96ff77416956287f | fix(branding): keep the dev tray whale visible and add the Orca Web favicon | no item id
5281ec57643fb03251d4eb68a31378ef2ddcd801 | fix(bots): a restricted bot's chat runs only on Claude Code however it starts | no item id
031ff598c0462706ad81b0d80644b417ef040f35 | fix(assistant): know a read of the outside chats' notes however it is spelled | no item id
e1fe7e0053db2172f0f360e93812358948888e0b | test(bots): call the guarded path resolver as the unary handler it is | no item id
9a3d539a079fc3cb2227e6f625ee069a763a1f35 | fix(bots): judge a terminal path by where it resolves, not how it is spelled | no item id
31ad3efccde6b74f0ca17dfcc00c435891c0d594 | fix(assistant): every held page action rechecks its page at approval | no item id
1f72c58dc36b8d7ed89b21137713c07da391fdd4 | fix(assistant): only the assistant hears mail the owner sent themselves | no item id
392522e101cc7f0090f0713573cac696495875ea | fix(assistant): file writes into another bot's home ask only where approval works | no item id
494c6fc2e243bd6799cd590d9330a1c6a5f21761 | feat(branding): replace desktop and docs Orca marks with Orca Pixel artwork | no item id
0e559a1d00b775eeadd1ab19e351b08e63583431 | fix(assistant): a failed meeting prep is tried again inside its window | no item id
56eb72e0b388418a29a2baf398300cabd67d2df6 | fix(assistant): a meta tool whose effect can't be told asks first | no item id
49dadfd993b360e06662e15f8d6af03a1c0df1a1 | fix(bots): refuse every start in another bot's home, not only agent launch | no item id
66f0452219c8fda33e465abab91d4a40a95288a7 | feat(mobile): replace app icons and logo with Orca Pixel artwork | no item id
c6a74bf3957d41eb36fc6790010ebb2d3d6e99d2 | fix(assistant): satisfy the changed-code gate on this branch's fixes | no item id
679315f33d9250ff00c124bcf6add76b10031f3d | fix(tooling): the fork commit-id check defaults to the upstream branch, not main | no item id
eb9506121d0a29ec4557e321a9a28456509ec966 | fix(assistant): each ask card keeps its own busy state | no item id
e4952c51e8c6c9857a764e089d6b806cb2ca5da7 | fix(assistant): the window hears when an approved ask failed to run | no item id
d6f6af13291c2957618f52e2d045f5cbd2a9175b | fix(bots): project bot toggles send live bots, build on each other, and resync on failure | no item id
17286434d1265f7e0e7879a389650e44f3020e18 | fix(assistant): the assistant's settings survive the web client's fallback API | no item id
1f527814c1358f7ead5bed3058f264eef7fd1b8f | fix(bots): a refused Join approval gives the card back instead of showing Joined | no item id
5de9c58e4e11438fa058de62e6b14fb1c48069ca | fix(cli): reply and automation commands print a held answer instead of crashing | no item id
92edbb7de7ac4d20e027ac8bf6dde01f99b462e3 | fix(chat): a continued chat's divider names its agents on mobile and in chat lists | no item id
ca6c41d0d62d7cf175477fd6c13fe7fd24140532 | fix(assistant): routine hours and limits show what is saved, never a blank or a guess | no item id
78b34b6cb4634c9e07589ceb6253c97982da95dc | fix(bots): a model switch undoes every step it can, takes the Chat lock, and reports a live chat | no item id
d2176ed2723d72e5dfeb07763f271708315a5e95 | fix(bots): one Join request per chat and project, dropped after a week | no item id
cd31b4ea1e542c039bc9012ddd3fc64136d74cea | fix(bots): no reporting loop survives a leader change or a second loop | no item id
26780725b22bb885e9380108c5b81e6580d9ba6d | fix(bots): project rooms follow bot and project deletion | no item id
a01431f6021746670c04213bd30031c11c83784b | fix(assistant): the skill curator counts every skill folder and survives a name clash | no item id
a38b06acfa80345f336a5b6a1ce3adfb473f166c | fix(assistant): bound the assistant's own runs, count stage 2, and retry failed routines | no item id
e24a15fdc874e64b72b5a018bae74501c75b54e6 | fix(assistant): a closed bot's review run writes only its own findings | no item id
66c43a8961db9ff06e4df57732bcaaa5f5701f68 | fix(assistant): a review marker moves only as far as the review actually wrote | no item id
09be95310ec037d44059d5ca933108df10d91e1d | test(assistant): let the review excerpt test build a reasoning row | no item id
e9daf5ee9c8f2ea4ddd3fa9ee37fdcc543713417 | fix(assistant): the review credits the owner only with the owner's own words | no item id
56b1ca6d6fd4fce0c82afa286f37a7a09edf3ccf | fix(fork-store): retry failed saves, save at quit, and drop the assistant's stale records | no item id
a7ee98a5e576b75ecfce5dabbfa985b9ed5e5eaa | fix(assistant): the assistant's tick runs only while bots are on and allowed | no item id
3fa8e228098ed4fd364cb70c1a3dfda89cdb99af | fix(assistant): routines and the review count days in local time and survive a restart | no item id
3c8b3d121800f05ea428de1ec338e5a2df7f543a | fix(assistant): undo takes back only what its line changed | no item id
2c877b525a4968c2977dbab4131a0f0a3ccacb6f | fix(assistant): an unreadable fork store fails the assistant, not Orca's start | no item id
db03aa3846e11852cf833386899e7d27ade2475c | fix(bots): streaming calls pass the same central guards as unary calls | no item id
e08d8461929165a37ba671c8404b660cda26751d | fix(bots): keep a restricted bot's own chats on Claude Code when started or changed | no item id
8d0a943be7ef711ebdf217b8ec22b50a59e244dc | fix(bots): fence every Codex home's chat logs, Orca's own included | no item id
740d59e7d9fbd292a3e6953068dcc66c82599070 | fix(bots): an agent changes its bot's memory only while the bot shares it with its agents | no item id
ed83376aad9dfd55db0b9cb291c4c96a26d5b653 | fix(bots): check the path a terminal artifact command names, not only its workspace | no item id
5822368db829eb5bde39487276205dd393c0eed0 | fix(bots): refuse an agent launch into another bot's home | no item id
37eb8c4c856aa98f399906b9623f1ed00ca11bfc | fix(bots): memory search shares only what a bot's memory read shares | no item id
1621a800854b8d3dad93070f5bcfe03563c55057 | fix(assistant): only the owner answers, steers or sets goals in a chat with tools | no item id
ed84cf5cb0c681144a8a11e8f3aae05151aef454 | fix(assistant): prove the owner's own mail and meetings by account, not domain or name | no item id
49270802048172571525b05bc39a00fbd0f5e69e | fix(assistant): ask before every file write into another bot's home | no item id
4d707de62a84247a7310d8085d76e84d8f968c46 | fix(assistant): a bot command naming no bot acts on the calling chat's own | no item id
f4af1bc17d24ed7c74850fb8dd5a507dbd9698bb | fix(assistant): note relay tool asks in the assistant's chat and expire their approval | no item id
e6834d2f48c9ef0b67d76501f29540c084e0b925 | fix(assistant): a schedule naming another bot asks however the call names it | no item id
226bc617777780cfaf63676d2122072ec9ce5c1a | fix(assistant): hold relay tools that forward, pay out, charge or buy, and meta tools by what they run | no item id
090335172620279efa3da4120e5e78d3f7ce0d77 | fix(assistant): take an outside reply's mail target from Orca's delivery record | no item id
a0b6a53c056f7670f3e92888b1db8429e2623b55 | fix(assistant): taint a chat that reads outside notes by `relativePath` too | no item id
f30909283d694daf8103f4d8bda0cbe4154c16cf | fix(assistant): narrow "always allow" by person using the call's real recipients | no item id
2c1de7a5352ad615c4565e8406b7157b88b8ab85 | fix(assistant): show the owner the whole call an ask will run | no item id
705d755c975bf6aa85d163c2acbd1472504c89c8 | fix(assistant): hold every page action on a payment page, and any page Orca cannot read | no item id
1f338ee82032140f565b532c4bc267f5513f9459 | fix(assistant): a chat named only by claim never takes the always-allow path | no item id
d4eed927cd61ec772edd1cb82947c6fa91b8bd87 | Move node-gyp and app-builder-lib to tar 8 | no item id
c8b8b48bf7c8e9c7486aa5cc8d5e8f7b5d2131fa | fix(dock): keep a pressed Retry's continuation across StrictMode's mount replay | no item id
a04bcf68dc2fd8fd35a3451b6248f9fa9f8239c6 | test(e2e): target the onboarding Skip confirmation, not the Bots card's Skip | no item id
9c7e79ed1dd452ffb98d5dc3d0096eea732c7b4a | chore(deps): move cross-spawn to 7.1.2 and scoped tar off 7.5.22 | no item id
670de24c092a0bc3cee238f22488005bd110f046 | chore(deps): move ws to 8.23.1/7.5.14 for GHSA-37g9-w4hg-h9qr | no item id
acfb76e83fc9d5af6d09a94ea7f818382621c48c | fix(mobile): re-key browser-pointer-click-fallback golden after its hand edit | no item id
7fee2e94ca289ef1bc24ca723ca388ec1cf43d12 | Revert "fix(mobile): clear the open portrait iPhone Duo's top edge on every screen" | no item id
219ff15845c902751c72cb432bba52292f11690e | test(terminal): use a fixed status timestamp in agent-terminal-presence | no item id
550dbf3e0306871b09823f0d7441e2a39243f265 | test(terminal): use a fixed status timestamp in agent-terminal-presence | no item id
cf4ad569a9cfa594a1645999a8bdd20a9e465431 | chore(cloud): override ws to ^8.23.1 for GHSA-37g9-w4hg-h9qr | no item id
eac0bec3c42520c3f3e4dfbdd2ee0e14d7323d2a | chore(cloud): override ws to ^8.23.1 for GHSA-37g9-w4hg-h9qr | no item id
e91b44af5a948563cd633a2715b099afeb832c71 | test(e2e): rename the active card by its real branch, not a hardcoded 'main' | no item id
8b3297e61ed9f38e6038e5199b9b506b0aa4adf0 | fix(mobile): clear the open portrait iPhone Duo's top edge on every screen | no item id
3aadd51b0b3a4c856fe4cd368c121bae3abfaca5 | fix(mobile): clear the open portrait iPhone Duo's top edge on every screen | no item id
```

## Protected areas

| Area                  | Rule (path regex)                                                                                                                                                                                                                                                                                                                          | Why it is protected                                                                                                                                                                                                                                                           | Reach                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| fork-module           | `(^\|/)fork-[^/]*`                                                                                                                                                                                                                                                                                                                         | Fork-only modules: `src/main/fork-*` (assistant, bots, computer, pairing, store), `src/shared/fork-bots`, `src/cli/fork-bots`, `mobile/src/fork-bots`, renderer `fork-*` components and `src/renderer/src/i18n/fork-en.json`.                                                 | desktop main, CLI, mobile, renderer              |
| i18n-catalog          | `^(src/renderer/src/i18n/\|mobile/src/i18n/\|src/main/i18n/\|config/scripts/locale-catalog/locale-ko-key-overrides\\.json$)`                                                                                                                                                                                                               | The fork adds and rewords strings in desktop and phone locale catalogs and runtime-required lists; upstream edits the same JSON files constantly.                                                                                                                             | desktop and mobile UI                            |
| reserved-docs         | `^docs/(bots-only\|custom-ade\|upstream-sync)(/\|$)`                                                                                                                                                                                                                                                                                       | Fork planning docs. `docs/bots-only` exists on disk in `B:/orca` but is git-ignored (`.gitignore` `docs/**`); `docs/custom-ade` is absent; neither is in any history. `docs/upstream-sync` holds these sync docs. Reserved so no upstream path there is taken without review. | docs only                                        |
| mobile-release-config | `^mobile/(app\\.json\|app\\.config\\.js\|eas\\.json\|package\\.json\|pnpm-lock\\.yaml)$`                                                                                                                                                                                                                                                   | Fork EAS project, owner, bundle identifier override, icon/splash colours and TestFlight build config (`mobile/app.json`, `app.config.js`, fork-added `eas.json`, `package.json`).                                                                                             | iOS/Android builds, TestFlight                   |
| push-gateway          | `^(src/main/runtime/push/\|cloud/apps/push/\|mobile/src/notifications/)`                                                                                                                                                                                                                                                                   | Fork phones use the upstream push gateway (no own gateway is deployed); changes to gateway client, push provider or registration can break fork iOS delivery.                                                                                                                 | mobile, remote hosts                             |
| branding              | `^(resources/(icon[^/]*\|logo[^/]*\|build/icon[^/]*\|app-icons/\|tray/\|icon-source/)\|mobile/assets/(icon\|splash-icon\|adaptive-icon[^/]*\|favicon\|notification-icon)\\.png$\|docs/site/public/docs/(favicon\\.ico\|logo\\.svg)$\|docs/site/src/components/layout/Docs(Header\|Footer)\\.tsx$\|docs/site/src/lib/docs-og-image\\.tsx$)` | Fork icons, logos, tray images and docs-site branding.                                                                                                                                                                                                                        | macOS/Windows/Linux packaging, mobile, docs site |
| bot-assets            | `^(src/shared/bot-mascots/\|mobile/assets/bot-mascots/\|resources/bot-slack-icons/\|resources/bot-avatars/)`                                                                                                                                                                                                                               | Fork mascots (15 fuzzy sea creatures), Slack bot icons and bot avatars.                                                                                                                                                                                                       | desktop, mobile, Slack                           |
| bots                  | `(^\|/)bots?(/\|-)`                                                                                                                                                                                                                                                                                                                        | Bot features the fork built on top of upstream bots code (`src/main/bots`, `src/shared/bots`, `mobile/src/bots`, renderer `bots` components).                                                                                                                                 | desktop, mobile, remote hosts                    |

Reserved paths: `docs/bots-only/` (exists, ignored), `docs/custom-ade/` (absent), `docs/upstream-sync/` (this sync). Upstream never touched them in the inventory range.
`.gitleaksignore` is fork-added; it falls under the auth/security rule and the fork-added rule.

## Mandatory RED rules

- ci-workflow: `^\.github/workflows/`
- release-update-publish-config: `^(config/electron-builder[^/]*|config/dev-app-update\.yml|config/scripts/release/|config/scripts/desktop-distribution/|mobile/eas\.json|Casks/|\.github/release[^/]*)`
- pnpm-lock: `(^|/)pnpm-lock\.yaml$`
- native-module: `^(native/|config/scripts/native-build/|mobile/(modules|packages)/[^/]+/(ios|android)/)|(^|/)binding\.gyp$|\.node$`
- ratchet-baseline: `^config/[^/]*(baseline[^/]*\.txt|ratchet[^/]*\.json)$`
- auth-security: `(?i)(^|[/_.-])(auth|oauth|authn|authz|security|crypto|credentials?|secrets?|passwords?|keychain|(?:auth|access|refresh|api|bearer|session|pairing|device|hook|relay|push|github|gitlab|oauth)[-_]?tokens?|signing|codesign|entitlements?|csp|gitleaks|e2ee|encrypt\w*|permissions?|sandbox)([/_.-]|$)`
- package/app version: a changed `"version"`, `"buildNumber"`, `"versionCode"` or `"runtimeVersion"` line in any `package.json` or `app.json`.
- daemon/relay protocol version: a changed line naming a protocol version or revision (`protocol_version`, `PROTOCOL_V<n>`, `MIN_PROTOCOL`, `RELAY_PROTOCOL`) in a daemon, relay, orcad, remote-runtime, terminal-host, rpc-contract, mobile transport or process-host path.
- The auth/security rule matches path segments, so it over-reports (permission UI notices, for example); it is kept broad on purpose and the review step can narrow it.

## Upstream tests the fork changed

Test files that exist at the merge-base and that the fork modified, renamed or deleted. Rationale is taken from the fork commit subjects that touched each file.

```text
path | fork_status | item_ids | fork_commits (short sha + subject) | upstream_touches
mobile/src/bots/MobileBotChatRows.test.tsx | M | no-id | b66098a5f5a feat: chat and bot options on long-press and desktop row menus everywhere; 7b9c47ab12c fix: classify the phone's artifact list and settle two tests for Finalize Chat; 1e890f7554f test(mobile): mock the condition badge icons in the bot chat rows test | RED 1
mobile/src/bots/host-bot-chat-items.test.ts | M | B08 | 916f3ebca83 test(mobile-bots): list the tabless chat in host bot chat items, as the merge did for the sidebar tree [B08] | RED 4
mobile/src/bots/phone-bot-outfit.test.ts -> mobile/src/bots/phone-bot-legacy-mascot.test.ts | R059 | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
mobile/src/bots/sharing/bot-share-review-avatar.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
mobile/src/home/tabs/home-usage-cards.test.ts | D | no-id | 441d22c3550 refactor(mobile): name Home's pages for what they are now; adeb26c56e8 fix(mobile): automatically render all desktop usage providers in Home Usage tab (#54977) | RED 2
mobile/src/session/native-chat/transcript/turn-state/use-mobile-native-chat-quiet-answers.test.tsx | M | no-id | bd0d7b597b5 fix(mobile): name a current mascot in the quiet-answers test | RED 1
mobile/src/transport/connection/client-context.held-retry.test.tsx | M | no-id | 8d718f8278e fix(mobile): alerts show immediately while the app is open | RED 1
mobile/src/transport/rpc/rpc-staged-reply-read.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | none
src/main/ai-vault/scanners/kiro/session-scanner-kiro-v3.test.ts | M | no-id | 27c4c939410 fix(ai-vault): quote cmd resume lines so cmd cannot reparse them | YELLOW 1
src/main/antigravity/native-macos-credentials.test.ts | M | no-id | b9ad9cdd578 fix(antigravity): guard usage polling on stored credentials and hidden status item (#54524) | RED 3
src/main/azure-devops/client.test.ts | M | no-id | 976f0d47c9d fix(source-control): send forge credentials only to allowed API base URLs (R7a, R7b, R7c) | YELLOW 1
src/main/bots/bot-controller-avatar-revision.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures; 0f42e26b049 Bundle the FAS-03 avatar for Willy | none
src/main/bots/bot-mail-chat.performance.test.ts | M | - | - | RED 2
src/main/bots/bot-slack-icon-shown.performance.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/main/bots/bot-slack-icon-shown.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/main/bots/sharing/bot-package-archive.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/main/bots/sharing/bot-share-create-look.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/main/browser/network/tunnels/browser-network-tunnel-destination-policy.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 2
src/main/connector-cloud/bot-avatar-sync.performance.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/main/connector-cloud/bot-avatar-sync.test.ts | M | no-id | 31097d1ea13 Draw mascot Slack icons on the host and default each mascot to its own swatch; d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
src/main/filesystem/atomic-file-publication.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | none
src/main/git/worktrees/content-paths/worktree-symlink-detection.test.ts | M | no-id | dc330817650 fix(git): ignore symlinks under symlinked worktree ancestors | none
src/main/gitea/pull-request-creation.test.ts | M | no-id | 976f0d47c9d fix(source-control): send forge credentials only to allowed API base URLs (R7a, R7b, R7c); 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 7
src/main/host-oauth/host-oauth-refresh.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 2
src/main/ipc/worktrees/linked-paths/worktree-symlinks.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | none
src/main/persistence/applying-settings/terminal-settings-migrations.test.ts | M | no-id | ae306c9ff0c feat(antigravity): enable usage tracking by default (#54408) | RED 4
src/main/persistence/profile-state/writer/profile-state-writer-worker.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 2
src/main/rate-limits/providers/antigravity/antigravity-usage-fetcher.test.ts | M | no-id | b9ad9cdd578 fix(antigravity): guard usage polling on stored credentials and hidden status item (#54524) | RED 4, YELLOW 1
src/main/rate-limits/service/service-activation-refresh.test.ts | M | no-id | ae306c9ff0c feat(antigravity): enable usage tracking by default (#54408) | RED 6
src/main/rate-limits/service/service-antigravity-lane.test.ts | M | no-id | ae306c9ff0c feat(antigravity): enable usage tracking by default (#54408) | RED 3
src/main/rate-limits/service/service-disabled-provider-usage.test.ts | M | no-id | b9ad9cdd578 fix(antigravity): guard usage polling on stored credentials and hidden status item (#54524); ae306c9ff0c feat(antigravity): enable usage tracking by default (#54408) | RED 4
src/main/runtime/mobile-desktop-relay/relayed-phone-frames.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 2, YELLOW 2
src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.test.ts | M | B19 | bb68a5ffe95 test(bots): address two status-note asks to the receiving chat [B19] | RED 1, YELLOW 2
src/main/runtime/rpc/server/runtime-rpc-staged-replies.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 2
src/main/startup/shell-environment/login-shell-environment.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit | RED 1
src/renderer/src/components/bots/BotGroupRemoteAsk.test.tsx | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/bots/BotGroupTurn.outfit.test.tsx | D | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/bots/BotPictureCarousel.test.tsx | D | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/bots/BotPicturePicker.retired-mascot.test.tsx | D | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
src/renderer/src/components/bots/avatar-generation-requests.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
src/renderer/src/components/bots/bot-mascot-look.test.ts | D | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/bots/bot-new-chat-search-options.test.ts | D | B19 | 1d5c94cbb90 feat(bots): requests from other bots open a new chat; "New Home Chat" removed [B19] | RED 1
src/renderer/src/components/bots/bot-outfit-art.test.ts | D | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/bots/items/BotItemCommentCard.test.tsx | M | no-id | 7804c64f925 fix: Needs you cards answer the question they show, once, on every surface | RED 1, YELLOW 2
src/renderer/src/components/bots/use-bot-slack-icons.performance.test.ts | D | no-id | 31097d1ea13 Draw mascot Slack icons on the host and default each mascot to its own swatch; d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/bots/use-bot-slack-icons.test.ts | D | no-id | 31097d1ea13 Draw mascot Slack icons on the host and default each mascot to its own swatch; d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
src/renderer/src/components/bots/use-new-bot-picture.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/native-chat/session/structured/read/structured-agent-session-read-transport-asks.test.ts | M | no-id | 3f9a7b6d5d4 feat: suggest the next message in a chat's empty composer | none
src/renderer/src/components/native-chat/subagents/use-structured-native-chat-subagents.performance.test.tsx | M | no-id | 03536431957 fix: a main chat stays working while its workers run; Recents status | none
src/renderer/src/components/settings/bots/use-bot-picture-setting.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-agent-row-menu.test.tsx | M | no-id | 8956ba1f300 fix: row menus load the Switch and Handoff dialogs on pick | RED 1, YELLOW 1
src/renderer/src/components/status-bar/composition/status-bar-provider-visibility.test.ts | M | no-id | 408e92013ad fix: resolve 54 confirmed bugs from full-codebase audit; ae306c9ff0c feat(antigravity): enable usage tracking by default (#54408) | RED 4
src/renderer/src/components/terminal-pane/provider-notices/agent-presence/agent-terminal-presence.test.ts | M | no-id | 219ff15845c test(terminal): use a fixed status timestamp in agent-terminal-presence; 550dbf3e030 test(terminal): use a fixed status timestamp in agent-terminal-presence | none
src/renderer/src/lib/provider-accounts/antigravity-account-switch-sessions.test.ts | M | no-id | c64464fa39e feat(antigravity): add Usage menu switcher and quiet session restarts (#55247) | RED 2
src/shared/bots/bot-avatar-outfit-art.test.ts | D | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/shared/bots/bot-item-ask-advice.test.ts | M | no-id | 7804c64f925 fix: Needs you cards answer the question they show, once, on every surface; bef3dcff6a4 feat: answer Needs you items from Chat and Items in one click | YELLOW 1
src/shared/bots/bot-package.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | none
src/shared/bots/bot-retired-agent-migration.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | RED 1
src/shared/bots/bot-sidebar-older-chats-claims.test.ts | M | B08 | 246baf5fdf9 feat(bots): list a bot's chats by most recent, capped, with "Show older" [B08] | RED 2
src/shared/bots/bot-sidebar-tree.test.ts | M | - | - | RED 3
src/shared/bots/bot-stored-outfit.test.ts | M | no-id | d0f7aac79d9 Replace the selectable mascots with 15 fuzzy sea creatures | YELLOW 1
tests/e2e/golden-journeys/golden-fresh-profile-terminal.spec.ts | M | no-id | a04bcf68dc2 test(e2e): target the onboarding Skip confirmation, not the Bots card's Skip | RED 1, YELLOW 1
tests/e2e/workspaces/sidebar/card-title-rename.spec.ts | M | no-id | e91b44af5a9 test(e2e): rename the active card by its real branch, not a hardcoded 'main' | YELLOW 1
tests/tools/benchmarks/startup-time-bench.mjs | M | P3 | 062c03e2913 fix(bench): start each startup bench launch without the home's AppData\Local [P3] | none
```

## Traceability

- Platforms: `native/` (Rust terminal host, Windows native addons) and `mobile/modules|packages/*/ios|android` are mandatory RED; fork icon changes cover macOS `.icns`, Windows `.ico` and Linux `.png`. The inventory did not build or run anything per platform.
- Remote hosts: fork edits in `src/main/runtime`, `src/main/daemon`, `src/shared/remote-runtime` and `cloud/apps/relay*` are tracked hunk by hunk; protocol-version changes in those areas are mandatory RED.
- Mobile: fork edits under `mobile/` (bots, session, home, i18n, assets, EAS config) are tracked the same way; push-gateway and mobile release config are protected areas.
- Folder workspaces: no fork module is specific to git worktrees versus folder workspaces as far as paths show; this was not checked semantically.
- Test overrides: upstream test files the fork modified or deleted are listed above; an upstream change to one is RED when it overlaps a fork hunk or the fork deleted the file.

## Fork-touched paths

Every path in the net diff, then the historical-only paths. `Upstream` counts upstream commits in the inventory range that touch the path, by tier.

```text
path | net_status | provenance | item_ids | areas | fork_hunks | upstream_touches
.gitleaksignore | A | net + historical | no-id | - | - | none
cloud/apps/relay-ingress/src/proxy-upgrade-disconnect.test.ts | A | net + historical | no-id | - | - | none
cloud/apps/relay-ingress/src/proxy.ts | M | net + historical | no-id | - | 5 | RED 1
cloud/apps/relay/src/connections/host-session-registry-basis-failure.test.ts | A | net + historical | no-id | - | - | none
cloud/apps/relay/src/connections/host-session-registry.ts | M | net + historical | no-id | - | 2 | RED 1
cloud/apps/relay/src/relay-server-upgrade-url.test.ts | A | net + historical | no-id | - | - | none
cloud/apps/relay/src/relay-server.ts | M | net + historical | no-id | - | 3 | RED 1
cloud/packages/connector-contract/src/slack-bot-messages.ts | M | net + historical | no-id | - | 1 | none
cloud/pnpm-lock.yaml | M | net + historical | no-id | - | 8 | RED 4
cloud/pnpm-workspace.yaml | M | net + historical | no-id | - | 1 | RED 2
config/audit-tools/pnpm-lock.yaml | M | net + historical | no-id | - | 3 | RED 2
config/electron-builder.config.cjs | M | net + historical | no-id | - | 3 | RED 29
config/main-blocking-helper-baseline.txt | M | net + historical | no-id, A04 | - | 10 | RED 122
config/main-blocking-sqlite-baseline.txt | M | net + historical | no-id | - | 1 | RED 12
config/main-sync-fs-baseline.txt | M | net + historical | no-id | - | 5 | RED 60
config/patches/node-gyp@12.4.0.patch | A | net + historical | no-id | - | - | none
config/patches/ws@8.23.1.patch | R100 | net + historical; renamed from config/patches/ws@8.22.0.patch | no-id | - | - | RED 2
config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs | M | net + historical | no-id | - | 2 | RED 1, YELLOW 1
config/scripts/build/mobile-web-app/mobile-web-app-chunk-grouping.mjs | M | net + historical | no-id | - | 1 | RED 1
config/scripts/build/mobile-web-app/mobile-web-app-page-styles.mjs | M | net + historical | no-id | - | 1 | RED 1
config/scripts/build/mobile-web-app/mobile-web-page-routes.mjs | M | net + historical | no-id | - | 4 | RED 4
config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs | M | net + historical | no-id | - | 8 | RED 4, YELLOW 3
config/scripts/diagnostics/runtime-watchers/watcher-backend-parity.mjs | A | net + historical | R1d | - | - | none
config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs | A | net + historical | no-id, F02 | fork-module | - | none
config/scripts/locale-catalog/locale-ko-key-overrides.json | M | net + historical | no-id | i18n-catalog | 3 | RED 7, YELLOW 8
config/scripts/localization/catalog-validation/fork-english-catalog.mjs | A | net + historical | F01 | fork-module | - | none
config/scripts/localization/catalog-validation/localization-surfaces.mjs | M | net + historical | F01 | - | 1 | RED 5, YELLOW 3
config/scripts/localization/catalog-validation/verify-localization-catalog.mjs | M | net + historical | F01 | - | 4 | RED 1
config/scripts/localization/source-extraction/verify-localization-extraction.mjs | M | net + historical | F01 | - | 2 | RED 1
config/scripts/orcad-distribution/server-artifact/pack-orcad-server-artifact.mjs | M | net + historical | no-id | - | 2 | RED 4
config/scripts/orcad-distribution/server-bundle/build-orcad.mjs | M | net + historical | no-id | - | 1 | RED 4
config/scripts/workflow/source-routing/pr-package-test-paths.mjs | M | net + historical | no-id | - | 1 | RED 5, YELLOW 11
docs/site/content/docs/agents/antigravity-accounts.mdx | M | net + historical | no-id | - | 1 | RED 2, YELLOW 1
docs/site/content/docs/agents/supported.mdx | M | net + historical | no-id | - | 1 | RED 5, YELLOW 2
docs/site/content/docs/agents/usage-tracking.mdx | M | net + historical | no-id | - | 2 | RED 3, YELLOW 2
docs/site/pnpm-lock.yaml | M | net + historical | no-id | - | 21 | RED 4
docs/site/pnpm-workspace.yaml | M | net + historical | no-id | - | 1 | RED 4
docs/site/public/docs/favicon.ico | M | net + historical | no-id | branding | binary | none
docs/site/public/docs/logo.svg | M | net + historical | no-id | branding | 1 | none
docs/site/src/components/layout/DocsFooter.tsx | M | net + historical | no-id | branding | 1 | RED 2
docs/site/src/components/layout/DocsHeader.tsx | M | net + historical | no-id | branding | 1 | RED 2
docs/site/src/lib/docs-og-image.tsx | M | net + historical | no-id | branding | 2 | RED 1
mobile/README.md | M | net + historical | no-id | - | 1 | RED 2
mobile/app.config.js | M | net + historical | no-id | mobile-release-config | 1 | none
mobile/app.json | M | net + historical | no-id | mobile-release-config | 4 | RED 6
mobile/app/_layout.tsx | M | net + historical | no-id | - | 6 | RED 2, YELLOW 1
mobile/app/_layout.web.tsx | M | net + historical | no-id | - | 2 | RED 1
mobile/app/computer-plugins.tsx | A | net + historical | no-id | - | - | none
mobile/app/computer-projects.tsx | A | net + historical | no-id | - | - | none
mobile/app/computer-settings.tsx | A | net + historical | no-id | - | - | none
mobile/app/h/[hostId]/pr/[worktreeId].tsx | M | net + historical | no-id | - | 1 | none
mobile/app/h/[hostId]/session/[worktreeId].tsx | M | net + historical | no-id | - | 3 | RED 2
mobile/app/h/_layout.tsx | M | net + historical | no-id | - | 12 | RED 1
mobile/app/menu.tsx | A | net + historical | no-id | - | - | none
mobile/app/usage.tsx | A | net + historical | no-id | - | - | none
mobile/assets/adaptive-icon-monochrome.png | A | net + historical | no-id | branding | - | none
mobile/assets/adaptive-icon.png | M | net + historical | no-id | branding | binary | none
mobile/assets/bot-mascots/A1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/B1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/D1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/E1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F01-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F01.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F02-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F02.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F03-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F03.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F04-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F04.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F05-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F05.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F06-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F06.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F07-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F07.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F08-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F08.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F09-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F09.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F10-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F10.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F11-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F11.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F12-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F12.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F13-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F13.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F14-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F14.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F15-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/F15.webp | A | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/G1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/H1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/H2.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/I1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/J1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/K2.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/L2.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/M1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/N1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/O1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/P3.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/Q1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/R3.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/S2.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/bot-mascots/T1.webp | D | net + historical | no-id | bot-assets, bots | - | none
mobile/assets/favicon.png | M | net + historical | no-id | branding | binary | none
mobile/assets/icon.png | M | net + historical | no-id | branding | binary | none
mobile/assets/notification-icon.png | M | net + historical | no-id | branding | binary | none
mobile/assets/splash-icon.png | M | net + historical | no-id | branding | binary | none
mobile/eas.json | A | net + historical | no-id | mobile-release-config | - | none
mobile/modules/orca-reserved-regions/ios/OrcaReservedRegionsModule.swift | M | net + historical | no-id | - | 4 | none
mobile/modules/orca-window-controls-inset/ios/OrcaWindowControlsInsetSubscriber.swift | M | net + historical | no-id | - | 3 | none
mobile/package.json | M | net + historical | no-id | mobile-release-config | 1 | RED 7
mobile/packages/expo-two-way-audio/ios/AudioEngine.swift | M | net + historical | no-id | - | 6 | RED 1
mobile/patches/react-native-libsodium@1.7.0.patch | M | net + historical | no-id | - | 1 | none
mobile/pnpm-lock.yaml | M | net + historical | no-id | mobile-release-config | 27 | RED 9
mobile/rpc-foundation/goldens/browser-pointer-click-fallback.json | M | net + historical | no-id | - | 15 | none
mobile/src/accounts/MobileAccountsScreen.tsx | M | net + historical | no-id | - | 13 | RED 1
mobile/src/accounts/MobileManagedAccountSection.tsx | A | net + historical | no-id | - | - | none
mobile/src/accounts/ProviderUsageWindows.tsx | M | net + historical | no-id | - | 8 | RED 2
mobile/src/accounts/accounts-snapshot-stream.ts | M | net + historical | no-id | - | 2 | RED 2
mobile/src/accounts/accounts-snapshot.ts | M | net + historical | no-id | - | 4 | RED 6, YELLOW 1
mobile/src/accounts/antigravity-account-section.tsx | M | net + historical | no-id | - | 5 | RED 3
mobile/src/accounts/provider-account-sections.tsx | M | net + historical | no-id | - | 5 | RED 3
mobile/src/accounts/usage/UsageBalanceLine.tsx | A | net + historical | no-id | - | - | none
mobile/src/accounts/usage/usage-balance.ts | A | net + historical | no-id | - | - | none
mobile/src/accounts/usage/usage-selectors.ts | M | net + historical | no-id | - | 3 | RED 2
mobile/src/accounts/usage/usage-window-rows.ts | A | net + historical | no-id | - | - | RED 2
mobile/src/accounts/use-account-rename.tsx | A | net + historical | no-id | - | - | none
mobile/src/agents/MobileAgentListRows.tsx | M | net + historical | no-id, B13 | - | 18 | RED 3
mobile/src/agents/agent-list-model.ts | M | net + historical | no-id | - | 3 | RED 1, YELLOW 1
mobile/src/agents/agent-list-preferences.ts | M | net + historical | no-id | - | 8 | none
mobile/src/agents/agent-list-rows.ts | M | net + historical | no-id | - | 8 | RED 1
mobile/src/agents/agent-row-chat-condition.ts | A | net + historical | no-id | - | - | none
mobile/src/agents/presentation/ThreadLeadingMark.tsx | A | net + historical | no-id | - | - | none
mobile/src/agents/use-agent-list-row-actions.tsx | M | net + historical | no-id | - | 16 | RED 1
mobile/src/app-update/app-store-update-source.ts | M | net + historical | no-id | - | 4 | none
mobile/src/app-update/app-update-runtime.ts | M | net + historical | no-id | - | 2 | none
mobile/src/automations/MobileAutomationsScreen.tsx | M | net + historical | no-id | - | 2 | none
mobile/src/bots/BotSearchMatches.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/MobileBotAvatar.tsx | M | net + historical | no-id | bots | 5 | none
mobile/src/bots/MobileBotChatRows.test.tsx | M | net + historical | no-id | bots | 4 | RED 1
mobile/src/bots/MobileBotChatRows.tsx | M | net + historical | no-id | bots | 14 | RED 3
mobile/src/bots/MobileBotGroupItems.tsx | M | net + historical | no-id | bots | 3 | RED 6
mobile/src/bots/MobileBotGroupRoom.tsx | M | net + historical | no-id | bots | 4 | RED 9, YELLOW 1
mobile/src/bots/MobileBotGroupRoomPosts.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/MobileBotGroupTurns.tsx | M | net + historical | no-id | bots | 5 | RED 8, YELLOW 2
mobile/src/bots/MobileBotHomeRow.tsx | M | net + historical | no-id | bots | 26 | RED 6
mobile/src/bots/MobileBotIdentityPage.tsx | M | net + historical | no-id | bots | 19 | none
mobile/src/bots/MobileBotOptionsSheet.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/MobileBotPanel.tsx | M | net + historical | no-id | bots | 2 | RED 4, YELLOW 1
mobile/src/bots/MobileBotSettingsRoot.tsx | M | net + historical | no-id | bots | 12 | none
mobile/src/bots/MobileBotSettingsTab.tsx | M | net + historical | no-id | bots | 8 | RED 1
mobile/src/bots/MobileBotWorkerRow.tsx | M | net + historical | no-id | bots | 4 | RED 3, YELLOW 1
mobile/src/bots/MobileBotsSectionHeader.tsx | M | net + historical | no-id | bots | 10 | RED 1
mobile/src/bots/MobileNewBotSheet.tsx | M | net + historical | no-id | bots | 2 | YELLOW 1
mobile/src/bots/assistant-settings/MobileAssistantAlwaysAllowPage.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/MobileAssistantLimitsPage.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/MobileAssistantNumberPage.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/MobileAssistantPowersPage.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/MobileAssistantRoutinesPage.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/assistant-settings-copy.ts | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/assistant-settings-operations.ts | A | net + historical | no-id | bots | - | none
mobile/src/bots/assistant-settings/use-mobile-assistant-settings.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/bot-item-open.ts | M | net + historical | no-id | bots | 2 | RED 1
mobile/src/bots/fork-settings/MobileForkBotMemorySharingPage.tsx | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/MobileForkBotProjectsPages.tsx | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/MobileForkBotSwitchPages.tsx | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/MobileForkSavedTextPage.tsx | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/fork-bot-settings-operations.ts | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/use-fork-bot-agent-settings.tsx | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/use-fork-bot-settings.ts | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/fork-settings/use-fork-local-projects.ts | A | net + historical | no-id | fork-module, bots | - | none
mobile/src/bots/host-bot-chat-items.test.ts | M | net + historical | B08 | bots | 5 | RED 4
mobile/src/bots/host-bot-entries.ts | M | net + historical | no-id | bots | 4 | RED 10, YELLOW 2
mobile/src/bots/host-bot-listing.ts | M | net + historical | no-id | bots | 1 | RED 2
mobile/src/bots/host-bot-row-facts.ts | M | net + historical | no-id | bots | 6 | RED 7
mobile/src/bots/host-bot-sections.ts | M | net + historical | no-id | bots | 4 | RED 2
mobile/src/bots/host-bot-worker-lines.ts | M | net + historical | no-id | bots | 1 | RED 1
mobile/src/bots/host-bots-operations.ts | M | net + historical | no-id | bots | 2 | RED 1, YELLOW 2
mobile/src/bots/host-bots-read.ts | M | net + historical | no-id | bots | 6 | RED 2
mobile/src/bots/items/MobileBotItemAskCard.tsx | M | net + historical | no-id | bots | 9 | RED 2
mobile/src/bots/items/MobileBotItemNeedsYouCard.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/items/MobileBotItemPage.tsx | M | net + historical | no-id | bots | 8 | RED 4, YELLOW 4
mobile/src/bots/items/MobileBotItemsTab.tsx | M | net + historical | no-id | bots | 5 | RED 4, YELLOW 1
mobile/src/bots/items/bot-item-fallback-replies.ts | A | net + historical | no-id | bots | - | none
mobile/src/bots/mobile-bot-mascot-assets.ts | M | net + historical | no-id | bots | 3 | none
mobile/src/bots/mobile-bot-outfit-assets.ts | D | net + historical | no-id | bots | - | none
mobile/src/bots/mobile-bot-row-condition.test.ts | A | net + historical | no-id | bots | - | none
mobile/src/bots/mobile-bot-row-condition.ts | A | net + historical | no-id | bots | - | none
mobile/src/bots/phone-bot-legacy-mascot.test.ts | R059 | net + historical; renamed from mobile/src/bots/phone-bot-outfit.test.ts | no-id | bots | 2 | RED 1
mobile/src/bots/sharing/MobileBotShareCreate.tsx | M | net + historical | no-id | bots | 2 | none
mobile/src/bots/sharing/bot-share-receive-operations.ts | M | net + historical | no-id | bots | 1 | none
mobile/src/bots/sharing/bot-share-review-avatar.test.ts | M | net + historical | no-id | bots | 2 | RED 1
mobile/src/bots/sharing/bot-share-review-avatar.ts | M | net + historical | no-id | bots | 3 | RED 1
mobile/src/bots/soul-memory/MobileBotSoulAndMemory.tsx | M | net + historical | no-id | bots | 4 | none
mobile/src/bots/soul-memory/MobileBotSoulEditPage.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/use-bot-mute-notifications.tsx | A | net + historical | no-id | bots | - | none
mobile/src/bots/use-bot-soul-memory-skills.tsx | M | net + historical | no-id | bots | 3 | none
mobile/src/bots/use-host-bots.ts | M | net + historical | no-id | bots | 1 | RED 2, YELLOW 1
mobile/src/bots/use-mobile-bot-group-dictation.tsx | M | net + historical | no-id | bots | 2 | RED 2
mobile/src/bots/use-mobile-bots-list-parts.tsx | M | net + historical | no-id | bots | 3 | RED 6
mobile/src/bots/use-open-bot-home.ts | M | net + historical | no-id | bots | 4 | RED 3
mobile/src/bots/use-start-bot-chat.ts | A | net + historical | no-id | bots | - | none
mobile/src/components/bottom-drawer/BottomDrawer.tsx | M | net + historical | no-id | - | 1 | RED 1
mobile/src/components/bottom-drawer/bottom-drawer-modal-host.tsx | M | net + historical | no-id | - | 4 | none
mobile/src/components/bottom-drawer/mounted-bottom-drawer.tsx | M | net + historical | no-id | - | 6 | none
mobile/src/components/controls/MobileSegmentedControl.tsx | M | net + historical | no-id | - | 6 | RED 1
mobile/src/components/feedback/LoadingSpinner.tsx | M | net + historical | no-id | - | 4 | none
mobile/src/components/icons/OrcaLogo.tsx | M | net + historical | no-id | - | 4 | none
mobile/src/components/list/FoldAllButton.tsx | A | net + historical | no-id | - | - | none
mobile/src/components/list/ListGroup.tsx | M | net + historical | no-id | - | 11 | RED 2, YELLOW 1
mobile/src/components/list/ListRow.tsx | M | net + historical | no-id | - | 4 | RED 1, YELLOW 1
mobile/src/components/list/SectionIconButton.tsx | A | net + historical | no-id | - | - | none
mobile/src/components/list/long-press-accessibility.ts | A | net + historical | no-id | - | - | none
mobile/src/components/list/section-header-styles.ts | M | net + historical | no-id | - | 4 | RED 1
mobile/src/components/motion/use-working-motion.web.ts | M | net + historical | no-id | - | 7 | none
mobile/src/components/nav-bar/BottomSearchBar.tsx | M | net + historical | no-id | - | 9 | RED 2, YELLOW 1
mobile/src/components/nav-bar/NavBar.tsx | M | net + historical | no-id | - | 15 | RED 3, YELLOW 2
mobile/src/components/nav-bar/NavBarButton.tsx | M | net + historical | no-id | - | 12 | RED 3
mobile/src/components/nav-bar/PageTitle.tsx | M | net + historical | no-id | - | 5 | RED 1
mobile/src/components/nav-bar/PullDownMenu.tsx | M | net + historical | no-id | - | 5 | RED 2
mobile/src/components/nav-bar/SheetHeader.tsx | M | net + historical | no-id | - | 8 | RED 1
mobile/src/components/nav-bar/nav-bar-rail-context.ts | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/nav-bar-rail-order.ts | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/nav-bar-rail-page.tsx | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/nav-bar-rail.tsx | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/page-bar-rail-claims.test.ts | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/page-bar-rail-claims.ts | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/page-leave-guards.ts | A | net + historical | no-id | - | - | none
mobile/src/components/nav-bar/pull-down-menu-placement.ts | M | net + historical | no-id | - | 6 | RED 1
mobile/src/dictation/mobile-dictation-leave-hold.ts | M | net + historical | no-id | - | 3 | none
mobile/src/files/explorer/MobileFileExplorerPanel.tsx | M | net + historical | no-id | - | 6 | RED 3
mobile/src/files/preview/use-mobile-file-preview-back.ts | M | net + historical | no-id | - | 7 | none
mobile/src/files/session-documents/use-mobile-session-markdown-actions.ts | M | net + historical | no-id | - | 8 | RED 1, YELLOW 1
mobile/src/fork-bots/MobileChatConditionBadge.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/MobileChatProjectFooter.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/MobileChatSessionActionsSheet.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/MobileForkChatActionBodies.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/MobileSwitchProviderBody.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/MobileUnreadCountBubble.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/MobileWorkerChatNote.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/fork-chat-menu-actions.ts | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/fork-chat-status-prompt.ts | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/mobile-fork-chat-actions.ts | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/mobile-fork-chat-context.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/mobile-switch-providers.ts | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/use-chat-options-sheet.tsx | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/use-mobile-chat-usage-summary.ts | A | net + historical | no-id | fork-module | - | none
mobile/src/fork-bots/workspace-row-chat-session.ts | A | net + historical | no-id | fork-module | - | none
mobile/src/home/MobileHomeActiveAgents.tsx | D | net + historical | no-id | - | - | RED 1
mobile/src/home/MobileHomeBots.tsx | D | net + historical | no-id | - | - | RED 2
mobile/src/home/MobileHomeEmptyState.tsx | M | net + historical | no-id | - | 2 | none
mobile/src/home/MobileHomeHostList.tsx | M | net + historical | no-id | - | 2 | RED 1
mobile/src/home/MobileHomeScreen.tsx | M | net + historical | no-id | - | 46 | RED 6
mobile/src/home/MobileHomeSectionHeading.tsx | M | net + historical | no-id | - | 2 | RED 1
mobile/src/home/MobileHomeTasksSection.tsx | D | net + historical | no-id | - | - | none
mobile/src/home/bots/MobileHomeBotRow.tsx | M | net + historical | no-id | bots | 9 | RED 2
mobile/src/home/bots/MobileHomeFrozenAssistant.tsx | A | net + historical | no-id | bots | - | none
mobile/src/home/bots/bot-chat-workspaces.ts | A | net + historical | no-id | bots | - | none
mobile/src/home/bots/home-bot-row-views.ts | M | net + historical | no-id | bots | 8 | RED 3, YELLOW 1
mobile/src/home/bots/home-bot-rows.ts | M | net + historical | no-id | bots | 2 | RED 3
mobile/src/home/bots/use-home-bot-open.ts | A | net + historical | no-id | bots | - | none
mobile/src/home/bots/use-home-bot-options.tsx | A | net + historical | no-id | bots | - | none
mobile/src/home/bots/use-start-home-bot-chat.ts | A | net + historical | no-id | bots | - | none
mobile/src/home/home-list-styles.ts | M | net + historical | no-id | - | 5 | RED 1
mobile/src/home/home-motion.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeChatsPage.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeComputersPage.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenu.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenuBar.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenuPage.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenuPageContent.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenuRail.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenuRows.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeMenuSearchResults.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeNeedsMePage.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileHomeRecentChats.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileMenuBotsPanel.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/MobileMenuDrawer.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/artifacts/MobileHomeArtifactsPage.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/artifacts/MobileHomeChatArtifactsGroup.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/artifacts/mobile-artifacts-read.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/home-menu-bridge.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/home-panes.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/last-chat-store.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/menu-drawer-panel.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/menu-list-styles.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/needs-me.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/recent-chats.test.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/recent-chats.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/use-home-menu-search.ts | A | net + historical | no-id | - | - | none
mobile/src/home/menu/use-home-tasks-open.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/menu/use-menu-drawer-option-sheets.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/new-chat/MobileNewChatPanel.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/new-chat/use-new-chat.ts | A | net + historical | no-id | - | - | none
mobile/src/home/pages/MobileHomeAutomationRows.tsx | R100 | net + historical; renamed from mobile/src/home/tabs/MobileHomeAutomationRows.tsx | no-id | - | - | RED 1
mobile/src/home/pages/MobileHomeBotsBottomBar.tsx | R095 | net + historical; renamed from mobile/src/home/tabs/MobileHomeBotsBottomBar.tsx | no-id | - | 3 | none
mobile/src/home/pages/MobileHomeBotsPage.tsx | R050 | net + historical; renamed from mobile/src/home/tabs/MobileHomeBotsTab.tsx | no-id | - | 33 | RED 5
mobile/src/home/pages/MobileHomeBotsUpdateRows.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/pages/MobileHomeFab.tsx | R090 | net + historical; renamed from mobile/src/home/tabs/MobileHomeFab.tsx | no-id | - | 3 | none
mobile/src/home/pages/MobileHomePageComputer.tsx | R082 | net + historical; renamed from mobile/src/home/tabs/MobileHomeTabComputer.tsx | no-id | - | 5 | RED 1
mobile/src/home/pages/MobileHomePageEmpty.tsx | R077 | net + historical; renamed from mobile/src/home/tabs/MobileHomeTabEmpty.tsx | no-id | - | 2 | none
mobile/src/home/pages/MobileHomePageHeader.tsx | R067 | net + historical; renamed from mobile/src/home/tabs/MobileHomeTabHeader.tsx | no-id | - | 15 | RED 4
mobile/src/home/pages/MobileHomeProjectsBottomBar.tsx | R089 | net + historical; renamed from mobile/src/home/tabs/MobileHomeAgentsBottomBar.tsx | no-id | - | 8 | none
mobile/src/home/pages/MobileHomeProjectsPage.tsx | R065 | net + historical; renamed from mobile/src/home/tabs/MobileHomeAgentsTab.tsx | no-id | - | 26 | RED 3
mobile/src/home/pages/MobileHomeScheduledPage.tsx | R091 | net + historical; renamed from mobile/src/home/tabs/MobileHomeAutomationsTab.tsx | no-id | - | 10 | RED 4
mobile/src/home/pages/MobileHomeUsageMeter.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/pages/MobileHomeUsageView.tsx | R069 | net + historical; renamed from mobile/src/home/tabs/MobileHomeUsageTab.tsx | no-id | - | 28 | RED 6
mobile/src/home/pages/home-bots-notice.ts | A | net + historical | no-id | - | - | none
mobile/src/home/pages/home-usage-cards.test.ts | A | net + historical | no-id | - | - | none
mobile/src/home/pages/home-usage-cards.ts | R066 | net + historical; renamed from mobile/src/home/tabs/home-usage-cards.ts | no-id | - | 16 | RED 1
mobile/src/home/pages/mobile-home-usage-styles.ts | R070 | net + historical; renamed from mobile/src/home/tabs/mobile-home-usage-styles.ts | no-id | - | 3 | RED 1
mobile/src/home/pages/use-project-list-collapsed.ts | A | net + historical | no-id | - | - | none
mobile/src/home/tabs/MobileHomeFeedTab.tsx | D | net + historical | no-id | - | - | RED 2
mobile/src/home/tabs/MobileHomeTabBar.tsx | D | net + historical | no-id | - | - | RED 2
mobile/src/home/tabs/home-tab-icons.tsx | D | net + historical | no-id | - | - | none
mobile/src/home/tabs/home-tabs.ts | D | net + historical | no-id | - | - | none
mobile/src/home/tabs/home-usage-cards.test.ts | D | net + historical | no-id | - | - | RED 2
mobile/src/home/usage/MobileUsageScreen.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/usage/home-usage-facts.ts | A | net + historical | no-id | - | - | none
mobile/src/home/use-home-host-actions.tsx | A | net + historical | no-id | - | - | none
mobile/src/home/use-mobile-home-data.ts | M | net + historical | no-id | - | 7 | RED 4
mobile/src/home/use-mobile-home-host-connections.ts | M | net + historical | no-id | - | 5 | YELLOW 1
mobile/src/host-list-action-sheet-actions.ts | M | net + historical | no-id | - | 4 | none
mobile/src/host-screen/host-screen-header.tsx | M | net + historical | no-id | - | 11 | RED 2
mobile/src/host-screen/host-screen-overlays.tsx | M | net + historical | no-id | - | 8 | RED 1
mobile/src/host-screen/host-screen-secondary-styles.ts | M | net + historical | no-id | - | 1 | none
mobile/src/host-screen/use-computer-settings-grant.ts | A | net + historical | no-id | - | - | none
mobile/src/host-screen/use-computer-settings-grant.web.ts | A | net + historical | no-id | - | - | none
mobile/src/host-screen/use-host-screen-controller.ts | M | net + historical | no-id | - | 3 | RED 6, YELLOW 3
mobile/src/host-screen/use-host-screen-state.ts | M | net + historical | no-id | - | 2 | none
mobile/src/host-screen/view-settings/use-host-view-settings.ts | M | net + historical | no-id | - | 2 | RED 4
mobile/src/host-screen/workspace-actions/use-host-worktree-actions.ts | M | net + historical | no-id | - | 2 | RED 3
mobile/src/host-screen/workspace-actions/use-workspace-notification-mutes.ts | M | net + historical | no-id | - | 8 | none
mobile/src/host-screen/workspace-actions/use-workspace-row-menu-actions.ts | M | net + historical | no-id | - | 7 | none
mobile/src/host-screen/workspace-list/host-projects-section.ts | A | net + historical | no-id | - | - | none
mobile/src/host-screen/workspace-list/host-section-header.tsx | M | net + historical | no-id | - | 5 | none
mobile/src/host-screen/workspace-list/host-workspace-list.tsx | M | net + historical | no-id | - | 12 | RED 5
mobile/src/host-screen/workspace-list/use-host-bot-new-chat.ts | A | net + historical | no-id | - | - | none
mobile/src/host-screen/workspace-list/use-host-bot-options.tsx | A | net + historical | no-id | - | - | none
mobile/src/host-screen/workspace-list/use-host-fold-all.ts | A | net + historical | no-id | - | - | none
mobile/src/host-screen/workspace-list/use-host-list-sections.ts | M | net + historical | no-id | - | 3 | RED 1, YELLOW 3
mobile/src/i18n/en-runtime-required.json | M | net + historical | no-id | i18n-catalog | 4 | RED 21, YELLOW 25
mobile/src/i18n/locales/de.json | M | net + historical | no-id | i18n-catalog | 10 | RED 30, YELLOW 47
mobile/src/i18n/locales/en.json | M | net + historical | no-id | i18n-catalog | 28 | RED 67, YELLOW 78
mobile/src/i18n/locales/es.json | M | net + historical | no-id | i18n-catalog | 10 | RED 30, YELLOW 44
mobile/src/i18n/locales/fr.json | M | net + historical | no-id | i18n-catalog | 10 | RED 31, YELLOW 44
mobile/src/i18n/locales/ja.json | M | net + historical | no-id | i18n-catalog | 10 | RED 33, YELLOW 48
mobile/src/i18n/locales/ko.json | M | net + historical | no-id | i18n-catalog | 10 | RED 30, YELLOW 52
mobile/src/i18n/locales/pt.json | M | net + historical | no-id | i18n-catalog | 10 | RED 30, YELLOW 44
mobile/src/i18n/locales/ru.json | M | net + historical | no-id | i18n-catalog | 10 | RED 31, YELLOW 45
mobile/src/i18n/locales/tr.json | M | net + historical | no-id | i18n-catalog | 10 | RED 31, YELLOW 45
mobile/src/i18n/locales/zh-Hant.json | M | net + historical | no-id | i18n-catalog | 10 | RED 38, YELLOW 57
mobile/src/i18n/locales/zh.json | M | net + historical | no-id | i18n-catalog | 10 | RED 31, YELLOW 44
mobile/src/layout/host-sidebar-reveal.ts | D | net + historical | no-id | - | - | none
mobile/src/layout/side-rail.tsx | M | net + historical | no-id | - | 10 | YELLOW 1
mobile/src/layout/top-chrome-space.ts | M | net + historical | no-id | - | 3 | none
mobile/src/layout/use-top-chrome-space.ts | M | net + historical | no-id | - | 5 | none
mobile/src/mobile-web-shell/MobileWebShellScreen.tsx | M | net + historical | no-id | - | 9 | RED 5, YELLOW 1
mobile/src/mobile-web-shell/bridge/bridge-rpc-client.ts | M | net + historical | no-id | - | 5 | RED 3
mobile/src/mobile-web-shell/bridge/client-state/bridge-client-header-rail.ts | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/bridge/client-state/bridge-client-inbound-frames.ts | M | net + historical | no-id | - | 3 | RED 1
mobile/src/mobile-web-shell/bridge/client-state/bridge-client-notifications.ts | M | net + historical | no-id | - | 3 | RED 1
mobile/src/mobile-web-shell/bridge/client-state/bridge-rpc-client-contract.ts | M | net + historical | no-id | - | 2 | RED 2
mobile/src/mobile-web-shell/bridge/native-capabilities/bridge-header-rail.ts | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/bridge/native-capabilities/bridge-page-bar-rail.ts | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/bridge/page-geometry/bridge-page-geometry.ts | M | net + historical | no-id | - | 2 | none
mobile/src/mobile-web-shell/bridge/page-lifecycle/bridge-app-resumed.ts | M | net + historical | no-id | - | 2 | none
mobile/src/mobile-web-shell/bridge/protocol/bridge-envelope.ts | M | net + historical | no-id | - | 2 | RED 4, YELLOW 1
mobile/src/mobile-web-shell/bridge/protocol/bridge-frame-fields.ts | M | net + historical | no-id | - | 2 | RED 2
mobile/src/mobile-web-shell/bridge/protocol/bridge-notify-envelope.ts | M | net + historical | no-id | - | 2 | RED 1
mobile/src/mobile-web-shell/bridge/protocol/bridge-notify-grants.ts | M | net + historical | no-id | - | 2 | RED 1
mobile/src/mobile-web-shell/header-rail/MobilePageBarRail.tsx | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/header-rail/page-bar-rail-icons.ts | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/header-rail/use-shell-header-rail.tsx | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/host-bridge/bridge-host-contract.ts | M | net + historical | no-id | - | 3 | RED 2
mobile/src/mobile-web-shell/host-bridge/bridge-host-rail-claims.ts | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/host-bridge/bridge-host.ts | M | net + historical | no-id | - | 7 | RED 3
mobile/src/mobile-web-shell/host-bridge/bridge-page-readers.ts | M | net + historical | no-id | - | 4 | RED 2
mobile/src/mobile-web-shell/host-streams/bridge-host-notify.ts | M | net + historical | no-id | - | 2 | RED 1
mobile/src/mobile-web-shell/native-capabilities/use-shell-native-verbs.ts | A | net + historical | no-id | - | - | none
mobile/src/mobile-web-shell/page-document/bridge-latest-callbacks.ts | M | net + historical | no-id | - | 1 | RED 1
mobile/src/mobile-web-shell/page-document/use-mobile-web-shell-bridge.ts | M | net + historical | no-id | - | 4 | RED 2
mobile/src/mobile-web-shell/page-geometry/page-fold-division.ts | M | net + historical | no-id | - | 2 | none
mobile/src/mobile-web-shell/page-storage/page-storage-keys.ts | M | net + historical | no-id | - | 3 | RED 3, YELLOW 2
mobile/src/mobile-web-shell/routing/native-stack-return.ts | M | net + historical | no-id | - | 2 | none
mobile/src/mobile-web-shell/routing/page-route-policy.ts | M | net + historical | no-id | - | 2 | none
mobile/src/navigation/use-screen-focused.ts | A | net + historical | no-id | - | - | none
mobile/src/notifications/foreground-delivery/live-socket-alert.ts | A | net + historical | no-id | push-gateway | - | none
mobile/src/notifications/foreground-delivery/push-receive.ts | M | net + historical | no-id | push-gateway | 8 | RED 1
mobile/src/notifications/mobile-notifications.ts | M | net + historical | no-id | push-gateway | 13 | none
mobile/src/onboarding/NotificationOnboardingPreview.tsx | M | net + historical | no-id | - | 3 | YELLOW 2
mobile/src/session/MobileSessionActiveContent.tsx | M | net + historical | no-id | - | 2 | RED 3, YELLOW 1
mobile/src/session/MobileSessionContentRow.tsx | M | net + historical | no-id | - | 4 | RED 4
mobile/src/session/MobileSessionHeader.tsx | M | net + historical | no-id | - | 23 | RED 6
mobile/src/session/MobileSessionHeaderMoreMenu.tsx | M | net + historical | no-id | - | 6 | RED 3, YELLOW 1
mobile/src/session/MobileSessionHeaderRail.tsx | A | net + historical | no-id | - | - | none
mobile/src/session/MobileSessionSurface.tsx | M | net + historical | no-id | - | 4 | RED 5
mobile/src/session/MobileSessionTextSizeSheet.tsx | M | net + historical | no-id | - | 3 | RED 1
mobile/src/session/SessionDockColumn.tsx | D | net + historical | no-id | - | - | RED 2
mobile/src/session/dock-close-as-back.ts | A | net + historical | no-id | - | - | none
mobile/src/session/lazy-session-panel-content.ts | A | net + historical | no-id | - | - | none
mobile/src/session/mobile-session-item-target.ts | M | net + historical | no-id | - | 2 | none
mobile/src/session/native-chat/MobileNativeChatChainedOverlay.tsx | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/MobileNativeChatView.tsx | M | net + historical | no-id | - | 4 | RED 5, YELLOW 7
mobile/src/session/native-chat/MobileSessionBotIdentity.tsx | M | net + historical | no-id | - | 4 | RED 1
mobile/src/session/native-chat/agent-session/mobile-structured-agent-session-contract.ts | M | net + historical | no-id | - | 1 | RED 3
mobile/src/session/native-chat/agent-session/mobile-structured-subscribe-asks.ts | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/agent-session/use-mobile-structured-agent-session.ts | M | net + historical | no-id | - | 3 | RED 9, YELLOW 1
mobile/src/session/native-chat/agent-session/use-mobile-structured-agent-state.ts | M | net + historical | no-id | - | 5 | RED 2
mobile/src/session/native-chat/agent-session/use-mobile-structured-read-error.ts | M | net + historical | no-id | - | 3 | none
mobile/src/session/native-chat/composer/MobileNativeChatComposer.tsx | M | net + historical | no-id | - | 5 | RED 3, YELLOW 2
mobile/src/session/native-chat/composer/MobileNativeChatDraftComposer.tsx | M | net + historical | no-id | - | 3 | none
mobile/src/session/native-chat/composer/commands/use-mobile-native-chat-orca-commands.tsx | M | net + historical | no-id | - | 3 | none
mobile/src/session/native-chat/composer/delivery/mobile-native-chat-in-flight-sends.ts | M | net + historical | no-id | - | 1 | none
mobile/src/session/native-chat/composer/drafts/mobile-native-chat-draft-store.ts | M | net + historical | no-id | - | 4 | RED 1
mobile/src/session/native-chat/composer/drafts/use-mobile-native-chat-drafts.ts | M | net + historical | no-id | - | 2 | none
mobile/src/session/native-chat/composer/field/MobileNativeChatComposerModeRow.tsx | M | net + historical | no-id | - | 5 | none
mobile/src/session/native-chat/composer/suggested-replies/MobileSuggestedReplyHint.tsx | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/composer/suggested-replies/mobile-suggested-reply-store.ts | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/composer/suggested-replies/use-mobile-suggested-reply-prefill.ts | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/input/session-options/MobileNativeChatSessionOptionPickers.tsx | M | net + historical | no-id | - | 17 | none
mobile/src/session/native-chat/input/session-options/mobile-native-chat-session-option-home-row.tsx | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/input/session-options/use-mobile-native-chat-picker-presentation.ts | M | net + historical | no-id | - | 3 | none
mobile/src/session/native-chat/mobile-native-chat-controller-contract.ts | M | net + historical | no-id | - | 1 | RED 5, YELLOW 1
mobile/src/session/native-chat/slack-mirror/MobileSlackMirrorItem.tsx | M | net + historical | no-id | - | 4 | none
mobile/src/session/native-chat/status/use-mobile-unresolved-failure-rows.ts | M | net + historical | no-id | - | 2 | none
mobile/src/session/native-chat/transcript/MobileNativeChatBotRowNotes.tsx | M | net + historical | no-id | - | 4 | RED 1
mobile/src/session/native-chat/transcript/bot-cards/MobileBotCreateOfferCard.tsx | M | net + historical | no-id | bots | 3 | RED 4, YELLOW 1
mobile/src/session/native-chat/transcript/bot-cards/mobile-native-chat-bot-cards.tsx | M | net + historical | B26 | bots | 1 | RED 2
mobile/src/session/native-chat/transcript/message-actions/MobileNativeChatResponseActions.tsx | M | net + historical | no-id | - | 5 | RED 2
mobile/src/session/native-chat/transcript/message-actions/MobileNativeChatRewindButton.tsx | M | net + historical | no-id | - | 8 | RED 3
mobile/src/session/native-chat/transcript/message-actions/use-mobile-native-chat-chain.ts | A | net + historical | no-id | - | - | none
mobile/src/session/native-chat/transcript/messages/MobileNativeChatBotItemNoteRow.tsx | M | net + historical | no-id | - | 3 | RED 3, YELLOW 2
mobile/src/session/native-chat/transcript/messages/MobileNativeChatMessage.tsx | M | net + historical | no-id | - | 3 | RED 6, YELLOW 5
mobile/src/session/native-chat/transcript/messages/MobileNativeChatMessageMeta.tsx | M | net + historical | no-id | - | 5 | RED 5
mobile/src/session/native-chat/transcript/messages/mobile-native-chat-message-styles.ts | M | net + historical | no-id | - | 5 | RED 6, YELLOW 1
mobile/src/session/native-chat/transcript/turn-state/mobile-native-chat-quiet-turns.ts | M | net + historical | no-id | - | 3 | none
mobile/src/session/native-chat/transcript/turn-state/use-mobile-native-chat-quiet-answers.test.tsx | M | net + historical | no-id | - | 1 | RED 1
mobile/src/session/native-chat/transcript/turn-state/use-mobile-native-chat-turn-disclosure.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 4
mobile/src/session/native-chat/use-mobile-native-chat-controller.ts | M | net + historical | no-id | - | 1 | RED 2
mobile/src/session/session-panel-host.ts | M | net + historical | no-id | - | 2 | RED 1
mobile/src/session/session-tab-count.ts | A | net + historical | no-id | - | - | none
mobile/src/session/tabs/MobileSessionOtherWorkspaces.tsx | D | net + historical | no-id | - | - | RED 3
mobile/src/session/tabs/MobileSessionSidebar.tsx | M | net + historical | no-id | - | 19 | RED 3
mobile/src/session/tabs/MobileSessionSidebarPlaces.tsx | M | net + historical | no-id | - | 6 | RED 4
mobile/src/session/tabs/MobileSessionSidebarRow.tsx | M | net + historical | no-id | - | 16 | RED 2
mobile/src/session/tabs/MobileSessionSidebarStage.tsx | M | net + historical | no-id | - | 9 | RED 1
mobile/src/session/tabs/MobileSessionSidebarTabs.tsx | M | net + historical | no-id | - | 24 | RED 3
mobile/src/session/tabs/MobileSessionTabsButton.tsx | M | net + historical | no-id | - | 8 | RED 3, YELLOW 1
mobile/src/session/tabs/mobile-session-last-tabs.ts | M | net + historical | no-id | - | 4 | none
mobile/src/session/tabs/mobile-session-other-workspaces.ts | D | net + historical | no-id | - | - | none
mobile/src/session/tabs/mobile-session-tab-rows.ts | M | net + historical | no-id | - | 2 | RED 4
mobile/src/session/tabs/mobile-session-tabs-sheet-sections.ts | M | net + historical | no-id | - | 1 | none
mobile/src/session/tabs/mobile-session-tabs.ts | M | net + historical | no-id | - | 3 | YELLOW 1
mobile/src/session/tabs/mobile-worker-auto-close.ts | M | net + historical | no-id | - | 7 | RED 2
mobile/src/session/tabs/use-mobile-session-sidebar.ts | M | net + historical | no-id | - | 7 | RED 3
mobile/src/session/tabs/use-mobile-session-tab-summaries.ts | M | net + historical | no-id | - | 6 | RED 3
mobile/src/session/tabs/use-notification-pane-navigation.ts | M | net + historical | no-id | - | 10 | RED 3
mobile/src/session/use-menu-drawer-grant.ts | A | net + historical | no-id | - | - | none
mobile/src/session/use-menu-drawer-grant.web.ts | A | net + historical | no-id | - | - | none
mobile/src/session/use-mobile-dock-resize.ts | D | net + historical | no-id | - | - | none
mobile/src/session/use-mobile-session-bot.tsx | M | net + historical | no-id | - | 2 | RED 3, YELLOW 1
mobile/src/session/use-mobile-session-controller.ts | M | net + historical | no-id | - | 2 | RED 3
mobile/src/session/use-mobile-session-foundation.ts | M | net + historical | no-id | - | 6 | RED 1
mobile/src/session/use-mobile-session-item-link.ts | M | net + historical | no-id | - | 8 | none
mobile/src/session/use-mobile-session-panel-route-actions.tsx | M | net + historical | no-id | - | 6 | RED 1
mobile/src/session/use-mobile-structured-session-opening.ts | M | net + historical | no-id | - | 11 | RED 1
mobile/src/session/use-session-header-rail.ts | A | net + historical | no-id | - | - | none
mobile/src/session/use-session-header-rail.web.ts | A | net + historical | no-id | - | - | none
mobile/src/settings/SettingsReadPending.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/appearance-settings-screen.tsx | M | net + historical | no-id | - | 2 | none
mobile/src/settings/computer/ComputerBotsSection.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerChatSection.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerNotFound.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerPluginApproval.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerPluginsScreen.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerProjectBotsPage.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerProjectSubPages.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerProjectsScreen.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/ComputerSettingsScreen.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/SettingsComputersSection.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/computer-chat-settings-operations.ts | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/computer-settings-operations.ts | A | net + historical | no-id | - | - | none
mobile/src/settings/computer/use-computer-settings.ts | A | net + historical | no-id | - | - | none
mobile/src/settings/mobile-density-control.tsx | A | net + historical | no-id | - | - | none
mobile/src/settings/mobile-settings-menu-items.ts | M | net + historical | no-id | - | 3 | none
mobile/src/settings/native-chat-settings-screen.tsx | M | net + historical | no-id | - | 4 | RED 1
mobile/src/settings/settings-menu-screen.tsx | M | net + historical | no-id | - | 2 | RED 2
mobile/src/settings/use-settings-host-read.ts | A | net + historical | no-id | - | - | none
mobile/src/source-control/MobileSourceControlPanel.tsx | M | net + historical | no-id | - | 1 | RED 1
mobile/src/source-control/panel/MobileSourceControlHeader.tsx | M | net + historical | no-id | - | 4 | none
mobile/src/source-control/review/pull-request/pr-tab-screen-frame.tsx | M | net + historical | no-id | - | 4 | none
mobile/src/storage/preferences.ts | M | net + historical | no-id | - | 1 | none
mobile/src/terminal/session/inventory/mobile-terminal-records.ts | M | net + historical | no-id | - | 5 | RED 1
mobile/src/test-support/rpc-recording/adapters/sessions/session-notes-mount-adapters.ts | M | net + historical | no-id | - | 1 | YELLOW 1
mobile/src/theme/mobile-density-scale.ts | A | net + historical | no-id | - | - | none
mobile/src/theme/mobile-density.ts | A | net + historical | no-id | - | - | none
mobile/src/theme/mobile-theme.ts | M | net + historical | no-id | - | 6 | RED 5, YELLOW 2
mobile/src/theme/themed-styles.ts | M | net + historical | no-id | - | 8 | none
mobile/src/transport/connection/client-context.held-retry.test.tsx | M | net + historical | no-id | - | 1 | RED 1
mobile/src/transport/connection/host-entry-opener.ts | M | net + historical | no-id | - | 5 | RED 1, YELLOW 1
mobile/src/transport/relay/mobile-relay-rpc-session.test.ts | A | net + historical | no-id | - | - | none
mobile/src/transport/relay/mobile-relay-rpc-session.ts | M | net + historical | no-id | - | 16 | RED 5
mobile/src/transport/rpc/rpc-staged-reply-read.test.ts | M | net + historical | no-id | - | 1 | none
mobile/src/transport/rpc/rpc-staged-reply-read.ts | M | net + historical | no-id | - | 1 | RED 1
mobile/src/worktree/agent-lineage/presentation/WorktreeAgentChildDisclosure.tsx | M | net + historical | no-id | - | 14 | none
mobile/src/worktree/agent-lineage/presentation/WorktreeAgentList.tsx | M | net + historical | no-id | - | 8 | none
mobile/src/worktree/agent-lineage/presentation/WorktreeAgentRow.tsx | M | net + historical | no-id | - | 24 | none
mobile/src/worktree/agent-lineage/presentation/WorktreeAgentSummary.tsx | M | net + historical | no-id | - | 10 | none
mobile/src/worktree/catalog/home-worktree-info.ts | M | net + historical | no-id | - | 5 | RED 3
mobile/src/worktree/row-presentation/WorktreeListRow.tsx | M | net + historical | no-id | - | 20 | RED 2
mobile/src/worktree/row-presentation/worktree-list-row-styles.ts | M | net + historical | no-id | - | 5 | none
mobile/src/worktree/workspace-list/workspace-list-types.ts | M | net + historical | no-id | - | 2 | RED 3, YELLOW 1
mobile/web-entry/index.tsx | M | net + historical | no-id | - | 2 | RED 1
mobile/web-entry/web-overrides.json | M | net + historical | no-id | - | 1 | RED 2, YELLOW 1
native/orca-terminal-host/src/session.rs | M | net + historical | no-id | - | 3 | RED 6
package.json | M | net + historical | no-id, P3, P1, F02 | - | 5 | RED 38, YELLOW 1
pnpm-lock.yaml | M | net + historical | no-id | - | 30 | RED 50
pnpm-workspace.yaml | M | net + historical | no-id | - | 3 | RED 12
resources/app-icons/orca-blue.png | M | net + historical | no-id | branding | binary | none
resources/app-icons/orca-watercolor-mac.png | M | net + historical | no-id | branding | binary | none
resources/app-icons/orca-watercolor.png | M | net + historical | no-id | branding | binary | none
resources/bot-avatars/willy-fas-03.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F01-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F01.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F02-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F02.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F03-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F03.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F04-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F04.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F05-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F05.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F06-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F06.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F07-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F07.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F08-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F08.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F09-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F09.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F10-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F10.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F11-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F11.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F12-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F12.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F13-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F13.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F14-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F14.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F15-rim.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/bot-slack-icons/F15.png | A | net + historical | no-id | bot-assets, bots | - | none
resources/build/icon.icns | M | net + historical | no-id | branding | binary | none
resources/build/icon.ico | M | net + historical | no-id | branding | binary | none
resources/build/icon.png | M | net + historical | no-id | branding | binary | none
resources/icon-dev-mac.png | M | net + historical | no-id | branding | binary | none
resources/icon-dev.png | M | net + historical | no-id | branding | binary | none
resources/icon-source/icon.icon/Assets/logo.svg | M | net + historical | no-id | branding | 1 | none
resources/icon-source/icon.icon/icon.json | M | net + historical | no-id | branding | 2 | none
resources/icon.png | M | net + historical | no-id | branding | binary | none
resources/logo-16.svg | A | net + historical | no-id | branding | - | none
resources/logo.svg | M | net + historical | no-id | branding | 1 | none
resources/tray/orca-menu-barTemplate.png | M | net + historical | no-id | branding | binary | none
resources/tray/orca-menu-barTemplate@2x.png | M | net + historical | no-id | branding | binary | none
src/cli/automations/automation-bot-create.ts | M | net + historical | no-id | - | 2 | RED 3, YELLOW 3
src/cli/automations/automations.ts | M | net + historical | no-id | - | 2 | RED 2, YELLOW 2
src/cli/bots/bot-handler-groups.ts | M | net + historical | A52, A25, B46, B25 | bots | 1 | RED 2, YELLOW 2
src/cli/bots/bot-reply.ts | M | net + historical | no-id | bots | 6 | RED 2, YELLOW 1
src/cli/dispatch/handler-group-manifest.ts | M | net + historical | A38 | - | 1 | RED 2, YELLOW 3
src/cli/fork-bots/bot-file-spec.ts | A | net + historical | A52, A38, A25, B46, B25 | fork-module, bots | - | none
src/cli/fork-bots/bot-file.ts | A | net + historical | B25 | fork-module, bots | - | none
src/cli/fork-bots/bot-memory-read.ts | A | net + historical | A52, B46 | fork-module, bots | - | none
src/cli/fork-bots/bot-propose.ts | A | net + historical | A25 | fork-module, bots | - | none
src/cli/fork-bots/project-bots.ts | A | net + historical | A38 | fork-module | - | none
src/cli/output/command-result-output.ts | M | net + historical | no-id, A19 | - | 2 | none
src/cli/runtime/client.ts | M | net + historical | A07, B16 | - | 2 | RED 3, YELLOW 3
src/cli/runtime/connection/transport.ts | M | net + historical | A07 | - | 1 | none
src/cli/runtime/fork-caller-token-params.ts | A | net + historical | A07, B40, B16 | fork-module | - | none
src/cli/specs/bot-items.ts | M | net + historical | no-id | bots | 1 | RED 5, YELLOW 2
src/cli/specs/bot.ts | M | net + historical | B25, B19 | - | 3 | RED 5, YELLOW 4
src/cli/specs/orchestration.ts | M | net + historical | B19 | - | 1 | RED 3, YELLOW 6
src/cli/specs/pair.ts | M | net + historical | A01 | - | 1 | RED 1, YELLOW 1
src/cli/specs/project.ts | M | net + historical | A38 | - | 2 | none
src/cli/webhooks/webhooks.ts | M | net + historical | no-id | - | 2 | RED 1
src/main/agent-hooks/server/server-lifecycle.test.ts | A | net + historical | no-id | - | - | none
src/main/agent-hooks/server/server-lifecycle.ts | M | net + historical | no-id | - | 6 | RED 5, YELLOW 2
src/main/agent-hooks/server/server-transport-rules.ts | M | net + historical | no-id | - | 3 | none
src/main/ai-vault-search/storage/session-search-store.ts | M | net + historical | no-id | - | 4 | RED 2, YELLOW 2
src/main/ai-vault-search/worker/session-search-worker-entry.ts | M | net + historical | no-id | - | 25 | RED 2
src/main/ai-vault-search/worker/session-search-worker-reader-open.test.ts | A | net + historical | no-id | - | - | none
src/main/ai-vault-search/worker/session-search-worker-reader.ts | A | net + historical | no-id | - | - | none
src/main/ai-vault-search/worker/session-search-worker-writer-open.test.ts | A | net + historical | no-id | - | - | none
src/main/ai-vault-search/worker/session-search-worker-writer.ts | A | net + historical | no-id | - | - | none
src/main/ai-vault/scanners/kiro/session-scanner-kiro-v3.test.ts | M | net + historical | no-id | - | 1 | YELLOW 1
src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.test.ts | A | net + historical | no-id | - | - | none
src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.ts | M | net + historical | no-id | - | 3 | RED 2
src/main/antigravity/agy-credential-presence.ts | M | net + historical | no-id | - | 11 | RED 8
src/main/antigravity/native-account-launch-restore.ts | A | net + historical | no-id | - | - | RED 4
src/main/antigravity/native-account-login-view.ts | M | net + historical | no-id | - | 2 | RED 7
src/main/antigravity/native-account-service.ts | M | net + historical | no-id | - | 6 | RED 13, YELLOW 1
src/main/antigravity/native-account-store.ts | M | net + historical | no-id | - | 4 | RED 6, YELLOW 2
src/main/antigravity/native-account-usage-reading.ts | A | net + historical | no-id | - | - | RED 8
src/main/antigravity/native-account-usage-schema.ts | A | net + historical | no-id | - | - | RED 5
src/main/antigravity/native-macos-credentials.test.ts | M | net + historical | no-id | - | 2 | RED 3
src/main/antigravity/native-macos-credentials.ts | M | net + historical | no-id | - | 3 | RED 6
src/main/artifacts/chat-artifacts/chat-artifact-publish-result.test.ts | A | net + historical | no-id | - | - | none
src/main/artifacts/chat-artifacts/chat-artifact-publish-result.ts | A | net + historical | no-id | - | - | none
src/main/artifacts/chat-artifacts/chat-published-artifact-index.ts | A | net + historical | no-id | - | - | none
src/main/automations/bot-automation-launch.ts | M | net + historical | A40, A14 | bots | 3 | RED 4
src/main/azure-devops/azure-devops-api-request.test.ts | A | net + historical | no-id | - | - | none
src/main/azure-devops/azure-devops-api-request.ts | M | net + historical | no-id | - | 6 | RED 1, YELLOW 1
src/main/azure-devops/client.test.ts | M | net + historical | no-id | - | 1 | YELLOW 1
src/main/azure-devops/client.ts | M | net + historical | no-id | - | 5 | YELLOW 4
src/main/azure-devops/pull-request-creation.ts | M | net + historical | no-id | - | 7 | RED 1, YELLOW 1
src/main/azure-devops/repository-ref.ts | M | net + historical | no-id | - | 3 | YELLOW 1
src/main/bitbucket/bitbucket-auth-config.ts | M | net + historical | no-id | - | 5 | none
src/main/bitbucket/bitbucket-base-url-security.test.ts | A | net + historical | no-id | - | - | none
src/main/bitbucket/branch-pull-request-selection.ts | A | net + historical | no-id | - | - | none
src/main/bitbucket/client.test.ts | A | net + historical | no-id | - | - | none
src/main/bitbucket/client.ts | M | net + historical | no-id | - | 9 | RED 2
src/main/bitbucket/credential-connection.ts | M | net + historical | no-id | - | 3 | none
src/main/bitbucket/pull-request-creation.ts | M | net + historical | no-id | - | 5 | YELLOW 1
src/main/bitbucket/resolve-auth.ts | M | net + historical | no-id | - | 2 | none
src/main/bitbucket/user-request.ts | M | net + historical | no-id | - | 4 | RED 1
src/main/bots/bot-automation-sessions.ts | M | net + historical | no-id, A09 | bots | 3 | RED 3, YELLOW 1
src/main/bots/bot-avatar-revision.ts | M | net + historical | no-id | bots | 2 | none
src/main/bots/bot-background-run-records.ts | M | net + historical | no-id | bots | 3 | none
src/main/bots/bot-chat-agent.ts | A | net + historical | A09 | bots | - | none
src/main/bots/bot-chat-caller-tab.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-chat-lock.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-chat-replacement.ts | M | net + historical | B48, B14 | bots | 2 | RED 2
src/main/bots/bot-chat-session.ts | M | net + historical | no-id, A35, A09, B14, B48 | bots | 15 | RED 5, YELLOW 1
src/main/bots/bot-chat-tree-base.ts | M | net + historical | no-id, B17 | bots | 4 | RED 4, YELLOW 2
src/main/bots/bot-chat-tree-overlay.ts | M | net + historical | B17 | bots | 1 | RED 1
src/main/bots/bot-controller-avatar-revision.test.ts | M | net + historical | no-id | bots | 13 | none
src/main/bots/bot-controller.ts | M | net + historical | no-id | bots | 1 | RED 8
src/main/bots/bot-group-mention-handoffs.ts | M | net + historical | B32 | bots | 4 | none
src/main/bots/bot-group-runtime.ts | M | net + historical | B31 | bots | 2 | RED 6, YELLOW 2
src/main/bots/bot-home-chat-name.ts | M | net + historical | B17 | bots | 12 | RED 3
src/main/bots/bot-items-needs-you-answer.test.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-items-owner.ts | M | net + historical | no-id | bots | 12 | RED 3, YELLOW 2
src/main/bots/bot-look-around-runtime.ts | M | net + historical | no-id, A47, A43 | bots | 1 | RED 2, YELLOW 1
src/main/bots/bot-mail-chat.performance.test.ts | M | net only (merge resolution) | - | bots | 2 | RED 2
src/main/bots/bot-memory-tidy-up-runtime.ts | M | net + historical | no-id | bots | 1 | RED 2, YELLOW 2
src/main/bots/bot-preamble.ts | M | net + historical | no-id, A39, A11, B25 | bots | 16 | RED 14, YELLOW 8
src/main/bots/bot-session-mentions.ts | M | net + historical | A08 | bots | 2 | none
src/main/bots/bot-session-tab-show.ts | M | net + historical | B48 | bots | 2 | RED 4
src/main/bots/bot-skill-projects.ts | M | net + historical | B35, B34 | bots | 10 | RED 1
src/main/bots/bot-slack-icon-draw.test.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-slack-icon-draw.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-slack-icon-png.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-slack-icon-shown.performance.test.ts | M | net + historical | no-id | bots | 3 | none
src/main/bots/bot-slack-icon-shown.test.ts | M | net + historical | no-id | bots | 1 | none
src/main/bots/bot-slack-icon-store.test.ts | A | net + historical | no-id | bots | - | none
src/main/bots/bot-slack-icon-store.ts | M | net + historical | no-id | bots | 21 | none
src/main/bots/bot-structured-session-wiring.ts | M | net + historical | no-id, A43, A41, A18, A09, A08, B14, B34, B28 | bots | 11 | RED 5, YELLOW 5
src/main/bots/bot-typed-in-orca.ts | M | net + historical | A03 | bots | 4 | RED 1, YELLOW 1
src/main/bots/sharing/bot-package-archive.test.ts | M | net + historical | no-id | bots | 4 | none
src/main/bots/sharing/bot-share-create-look.test.ts | M | net + historical | no-id | bots | 4 | none
src/main/bots/tool-relay/bot-tool-relay.ts | M | net + historical | A22 | bots | 7 | RED 3, YELLOW 1
src/main/browser/client-hosts/file-transfers/browser-client-download-relay.ts | M | net + historical | no-id | - | 22 | RED 1
src/main/browser/client-hosts/file-transfers/browser-client-upload-staging.ts | M | net + historical | no-id | - | 18 | RED 1
src/main/browser/client-hosts/lifecycle/paired-runtime-browser-client-host-runtime.ts | M | net + historical | no-id | - | 4 | RED 2, YELLOW 2
src/main/browser/client-pages/execution/browser-client-automation-dispatch-groups.test.ts | A | net + historical | no-id | - | - | none
src/main/browser/client-pages/execution/browser-client-automation-dispatch-groups.ts | A | net + historical | no-id | - | - | none
src/main/browser/cookies/sources/browser-cookie-firefox-import.test.ts | A | net + historical | no-id | - | - | RED 5
src/main/browser/cookies/sources/browser-cookie-firefox-import.ts | M | net + historical | no-id | - | 14 | RED 6
src/main/browser/desktop-browser-bridge/desktop-browser-bridge-host-files.test.ts | A | net + historical | no-id | - | - | none
src/main/browser/desktop-browser-bridge/desktop-browser-bridge-host-files.ts | M | net + historical | no-id | - | 10 | none
src/main/browser/network/tunnels/browser-network-tunnel-destination-policy.test.ts | M | net + historical | no-id | - | 4 | RED 2
src/main/browser/network/tunnels/browser-network-tunnel-destination-policy.ts | M | net + historical | no-id | - | 6 | RED 2
src/main/claude/child-process/claude-agent-sdk-process-spawn.ts | M | net + historical | no-id | - | 4 | RED 2, YELLOW 1
src/main/claude/relay/claude-kept-agent-connection.ts | M | net + historical | no-id | - | 4 | RED 4, YELLOW 2
src/main/claude/relay/claude-kept-plugins.test.ts | A | net + historical | no-id | - | - | none
src/main/claude/relay/claude-relay-kept-mode.ts | M | net + historical | no-id | - | 8 | RED 1
src/main/claude/structured/claude-structured-session-adapter.ts | M | net + historical | no-id | - | 3 | RED 4, YELLOW 3
src/main/claude/structured/claude-structured-session-state.ts | M | net + historical | no-id | - | 1 | RED 4, YELLOW 3
src/main/claude/structured/launch/claude-bot-session-options.ts | M | net + historical | A22, B41, B36 | - | 4 | RED 1
src/main/claude/structured/launch/claude-structured-message-options.ts | M | net + historical | B41 | - | 2 | YELLOW 1
src/main/claude/structured/startup/claude-structured-session-publication.ts | M | net + historical | no-id | - | 2 | RED 3, YELLOW 3
src/main/codex/structured/launch/codex-structured-launch-resolution.ts | M | net + historical | B42, B37 | - | 2 | RED 3, YELLOW 1
src/main/computer/sidecar-transport/fork-computer-sidecar-idle-exit.ts | A | net + historical | P4 | fork-module | - | none
src/main/computer/sidecar-transport/sidecar-client.ts | M | net + historical | P4 | - | 2 | RED 2, YELLOW 1
src/main/connector-cloud/bot-avatar-sent.ts | M | net + historical | no-id | bots | 1 | none
src/main/connector-cloud/bot-avatar-sync.performance.test.ts | M | net + historical | no-id | bots | 7 | none
src/main/connector-cloud/bot-avatar-sync.test.ts | M | net + historical | no-id | bots | 38 | RED 1
src/main/connector-cloud/bot-avatar-sync.ts | M | net + historical | no-id | bots | 7 | RED 1
src/main/core-desktop/desktop-core-composition.ts | M | net + historical | no-id | - | 3 | RED 6, YELLOW 5
src/main/core-desktop/desktop-core-shutdown.ts | M | net + historical | no-id | - | 2 | RED 3, YELLOW 2
src/main/daemon/launch/rust-daemon-handover.test.ts | A | net + historical | no-id | - | - | RED 2
src/main/daemon/launch/rust-daemon-handover.ts | M | net + historical | no-id | - | 7 | RED 5
src/main/daemon/server/daemon-server-lifecycle.ts | M | net + historical | no-id | - | 9 | RED 3
src/main/daemon/server/daemon-server.ts | M | net + historical | no-id | - | 4 | RED 7
src/main/daemon/server/daemon-shutdown-requests.ts | M | net + historical | no-id | - | 6 | RED 4
src/main/daemon/server/testing/daemon-shutdown-kill-sessions.test.ts | A | net + historical | no-id | - | - | none
src/main/daemon/terminal-host/terminal-host-session-handover.test.ts | A | net + historical | no-id | - | - | none
src/main/daemon/terminal-host/terminal-host-session-handover.ts | M | net + historical | no-id | - | 8 | RED 1
src/main/ephemeral-vm/runtime-ssh.ts | M | net + historical | no-id | - | 3 | none
src/main/ephemeral-vm/workspace-resume.test.ts | A | net + historical | no-id | - | - | none
src/main/ephemeral-vm/workspace-resume.ts | M | net + historical | no-id | - | 2 | RED 1
src/main/external-conversations/external-conversation-seam.ts | M | net + historical | A13 | - | 2 | RED 1, YELLOW 5
src/main/filesystem/atomic-file-publication.test.ts | M | net + historical | no-id | - | 1 | none
src/main/filesystem/atomic-file-publication.ts | M | net + historical | no-id | - | 19 | RED 1
src/main/filesystem/guarded-file-publication-io.ts | A | net + historical | no-id | - | - | none
src/main/filesystem/merged-directory-link.test.ts | A | net + historical | no-id | - | - | none
src/main/filesystem/merged-directory-link.ts | M | net + historical | no-id | - | 1 | YELLOW 1
src/main/filesystem/owned-temp-staging-root.ts | M | net + historical | no-id | - | 2 | YELLOW 1
src/main/foreign-sqlite-readers/chat-published-artifacts-result.ts | A | net + historical | no-id | - | - | none
src/main/foreign-sqlite-readers/foreign-sqlite-reader-client.ts | M | net + historical | no-id | - | 7 | RED 5, YELLOW 1
src/main/foreign-sqlite-readers/foreign-sqlite-reader-dispatch.ts | M | net + historical | no-id | - | 2 | RED 5, YELLOW 1
src/main/foreign-sqlite-readers/foreign-sqlite-reader-protocol.ts | M | net + historical | no-id | - | 3 | RED 5, YELLOW 1
src/main/foreign-sqlite-readers/foreign-sqlite-reader-spawn.ts | M | net + historical | no-id | - | 14 | RED 5, YELLOW 1
src/main/foreign-sqlite-readers/readers/chat-published-artifacts.ts | A | net + historical | no-id | - | - | none
src/main/fork-assistant/ask-first-commands.ts | A | net + historical | no-id, A25, A06 | fork-module | - | none
src/main/fork-assistant/assistant-activity.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-activity.ts | A | net + historical | no-id, A32 | fork-module | - | none
src/main/fork-assistant/assistant-acts-as.test.ts | A | net + historical | A21 | fork-module | - | none
src/main/fork-assistant/assistant-acts-as.ts | A | net + historical | A21 | fork-module | - | none
src/main/fork-assistant/assistant-always-allow.test.ts | A | net + historical | no-id, A33 | fork-module | - | none
src/main/fork-assistant/assistant-always-allow.ts | A | net + historical | no-id, A33 | fork-module | - | none
src/main/fork-assistant/assistant-ask-announce.ts | A | net + historical | A40, A19 | fork-module | - | none
src/main/fork-assistant/assistant-ask-another-bot.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-ask-google.ts | A | net + historical | no-id, A23 | fork-module | - | none
src/main/fork-assistant/assistant-ask-hold.test.ts | A | net + historical | A33, A32, A28, A27, A26, A24, A20, A19 | fork-module | - | none
src/main/fork-assistant/assistant-ask-hold.ts | A | net + historical | no-id, A19, A33, A31, A30, A29, A24, A23, A22, A20 | fork-module | - | none
src/main/fork-assistant/assistant-ask-kinds.ts | A | net + historical | no-id, A28, A27, A26, A24 | fork-module | - | none
src/main/fork-assistant/assistant-ask-run.ts | A | net + historical | no-id, A19, A33, A31, A22, A20 | fork-module | - | none
src/main/fork-assistant/assistant-ask-spending.test.ts | A | net + historical | no-id, A29 | fork-module | - | none
src/main/fork-assistant/assistant-ask-spending.ts | A | net + historical | no-id, A29 | fork-module | - | none
src/main/fork-assistant/assistant-ask-store.ts | A | net + historical | A19, A32 | fork-module | - | none
src/main/fork-assistant/assistant-ask-tokenless.test.ts | A | net + historical | no-id, A30 | fork-module | - | none
src/main/fork-assistant/assistant-chat-inbox.test.ts | A | net + historical | no-id, A15 | fork-module | - | none
src/main/fork-assistant/assistant-chat-inbox.ts | A | net + historical | no-id, A15 | fork-module | - | none
src/main/fork-assistant/assistant-chat-kind.test.ts | A | net + historical | A09 | fork-module | - | none
src/main/fork-assistant/assistant-chat-kind.ts | A | net + historical | no-id, A35, A09 | fork-module | - | none
src/main/fork-assistant/assistant-create.ts | A | net + historical | no-id, A05, A07 | fork-module | - | none
src/main/fork-assistant/assistant-default-picture.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-default-picture.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-event-owner.test.ts | A | net + historical | no-id, A14 | fork-module | - | none
src/main/fork-assistant/assistant-event-owner.ts | A | net + historical | no-id, A14 | fork-module | - | none
src/main/fork-assistant/assistant-follow-ups.ts | A | net + historical | A48 | fork-module | - | none
src/main/fork-assistant/assistant-home-launch.ts | A | net + historical | A08 | fork-module | - | none
src/main/fork-assistant/assistant-learn-this.ts | A | net + historical | A50 | fork-module | - | none
src/main/fork-assistant/assistant-limits.test.ts | A | net + historical | A40 | fork-module | - | none
src/main/fork-assistant/assistant-limits.ts | A | net + historical | A40 | fork-module | - | none
src/main/fork-assistant/assistant-mark.ts | A | net + historical | A05 | fork-module | - | none
src/main/fork-assistant/assistant-memory-search.test.ts | A | net + historical | no-id, A52 | fork-module | - | none
src/main/fork-assistant/assistant-memory-search.ts | A | net + historical | no-id, A52 | fork-module | - | none
src/main/fork-assistant/assistant-not-coding.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-not-coding.ts | A | net + historical | no-id, A30, A12 | fork-module | - | none
src/main/fork-assistant/assistant-outside-form.test.ts | A | net + historical | A31 | fork-module | - | none
src/main/fork-assistant/assistant-outside-form.ts | A | net + historical | A31 | fork-module | - | none
src/main/fork-assistant/assistant-outside-note-reads.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-outside-note-reads.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-outside-preamble.ts | A | net + historical | A19, A43, A31, A18 | fork-module | - | none
src/main/fork-assistant/assistant-outside-routing.test.ts | A | net + historical | A13 | fork-module | - | none
src/main/fork-assistant/assistant-outside-routing.ts | A | net + historical | A13 | fork-module | - | none
src/main/fork-assistant/assistant-outside-turns.ts | A | net + historical | no-id, A19, A51, A43, A41, A32, A31 | fork-module | - | none
src/main/fork-assistant/assistant-own-settings-gate.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-own-settings-gate.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-owner-calendar.ts | A | net + historical | A19 | fork-module | - | none
src/main/fork-assistant/assistant-owner-call.ts | A | net + historical | A19 | fork-module | - | none
src/main/fork-assistant/assistant-provider-check.ts | A | net + historical | no-id, A34, A45 | fork-module | - | none
src/main/fork-assistant/assistant-provider-tools.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-provider-tools.ts | A | net + historical | no-id, A22 | fork-module | - | none
src/main/fork-assistant/assistant-read-catalog.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-read-guard.test.ts | A | net + historical | no-id, A08 | fork-module | - | none
src/main/fork-assistant/assistant-read-guard.ts | A | net + historical | no-id, A52, A26, A25, A08 | fork-module | - | none
src/main/fork-assistant/assistant-reads.test.ts | A | net + historical | A36, A08 | fork-module | - | none
src/main/fork-assistant/assistant-record-pruning.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-record-pruning.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-review-changes.test.ts | A | net + historical | A19, A46 | fork-module | - | none
src/main/fork-assistant/assistant-review-changes.ts | A | net + historical | no-id, A19, A46 | fork-module | - | none
src/main/fork-assistant/assistant-review-excerpts.test.ts | A | net + historical | no-id, A42 | fork-module | - | none
src/main/fork-assistant/assistant-review-excerpts.ts | A | net + historical | no-id, A44, A42 | fork-module | - | none
src/main/fork-assistant/assistant-review-lines.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-review-night.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/assistant-review-queue.test.ts | A | net + historical | no-id, A41 | fork-module | - | none
src/main/fork-assistant/assistant-review-queue.ts | A | net + historical | no-id, A41 | fork-module | - | none
src/main/fork-assistant/assistant-review.test.ts | A | net + historical | no-id, A44, A43 | fork-module | - | none
src/main/fork-assistant/assistant-review.ts | A | net + historical | no-id, A51, A46, A45, A44, A43 | fork-module | - | none
src/main/fork-assistant/assistant-routine-notice.ts | A | net + historical | no-id, A49 | fork-module | - | none
src/main/fork-assistant/assistant-routines.ts | A | net + historical | no-id, A47 | fork-module | - | none
src/main/fork-assistant/assistant-rules.ts | A | net + historical | no-id, A39, A11 | fork-module | - | none
src/main/fork-assistant/assistant-search.ts | A | net + historical | A37 | fork-module | - | none
src/main/fork-assistant/assistant-settings-guard.test.ts | A | net + historical | no-id, A27, A07, A05 | fork-module | - | none
src/main/fork-assistant/assistant-settings-guard.ts | A | net + historical | A27, A07 | fork-module | - | none
src/main/fork-assistant/assistant-skill-curator.test.ts | A | net + historical | no-id, A51 | fork-module | - | none
src/main/fork-assistant/assistant-skill-curator.ts | A | net + historical | no-id, A51 | fork-module | - | none
src/main/fork-assistant/assistant-startup.ts | A | net + historical | no-id, A37, A31, A22, A05 | fork-module | - | none
src/main/fork-assistant/assistant-tick.ts | A | net + historical | no-id, A49, A47 | fork-module | - | none
src/main/fork-assistant/assistant-tool-free-agent.test.ts | A | net + historical | A35 | fork-module | - | none
src/main/fork-assistant/assistant-tool-free-agent.ts | A | net + historical | A35 | fork-module | - | none
src/main/fork-assistant/assistant-tool-hold.test.ts | A | net + historical | no-id, A22 | fork-module | - | none
src/main/fork-assistant/assistant-tool-hold.ts | A | net + historical | no-id, A19, A23, A22 | fork-module | - | none
src/main/fork-assistant/assistant-user-profile.test.ts | A | net + historical | A39 | fork-module | - | none
src/main/fork-assistant/assistant-worker-fence.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-assistant/command-classification.test.ts | A | net + historical | A06 | fork-module | - | none
src/main/fork-assistant/command-classification.ts | A | net + historical | no-id, A06 | fork-module | - | none
src/main/fork-bots/bot-chat-panes.ts | A | net + historical | B11, B12 | fork-module, bots | - | none
src/main/fork-bots/bot-chat-projects.ts | A | net + historical | no-id, B02, B28, B20 | fork-module, bots | - | none
src/main/fork-bots/bot-home-path-containment.ts | A | net + historical | no-id | fork-module, bots | - | none
src/main/fork-bots/bot-request-new-chat.ts | A | net + historical | B19 | fork-module, bots | - | none
src/main/fork-bots/fork-agent-send.ts | A | net + historical | B29 | fork-module | - | none
src/main/fork-bots/fork-agent-settings-wiring.ts | A | net + historical | no-id, B44, B41, B35, B33 | fork-module | - | none
src/main/fork-bots/fork-agent-skills.ts | A | net + historical | B35 | fork-module | - | none
src/main/fork-bots/fork-bot-agent-rules.ts | A | net + historical | B33 | fork-module | - | none
src/main/fork-bots/fork-bot-home-files.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-bot-home-files.ts | A | net + historical | no-id, B40 | fork-module | - | none
src/main/fork-bots/fork-bot-plugins.ts | A | net + historical | no-id, B38, B37, B36 | fork-module | - | none
src/main/fork-bots/fork-bot-skill-switches.ts | A | net + historical | B34 | fork-module | - | none
src/main/fork-bots/fork-bot-tools.ts | A | net + historical | B46, B26, B25 | fork-module | - | none
src/main/fork-bots/fork-bots-changed.ts | A | net + historical | no-id, B20 | fork-module | - | none
src/main/fork-bots/fork-bots-settings.ts | A | net + historical | no-id, A07, B44, B43, B37, B36, B34, B33, B27, B23, B22, B21 | fork-module | - | none
src/main/fork-bots/fork-caller-tokens.ts | A | net + historical | B14, B15 | fork-module | - | none
src/main/fork-bots/fork-caller.test.ts | A | net + historical | B14, B15, B16 | fork-module | - | none
src/main/fork-bots/fork-caller.ts | A | net + historical | A07, A03, B16 | fork-module | - | none
src/main/fork-bots/fork-chat-archive.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-chat-continuation.ts | A | net + historical | no-id, B48, B49 | fork-module | - | none
src/main/fork-bots/fork-chat-earlier.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-chat-running-turn.ts | A | net + historical | B39, B25 | fork-module | - | none
src/main/fork-bots/fork-chat-seed-turn.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-chat-seed-turn.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-chat-tab-agent.ts | A | net + historical | B48 | fork-module | - | none
src/main/fork-bots/fork-computers.ts | A | net + historical | B21, B20 | fork-module | - | none
src/main/fork-bots/fork-continue-with-model.ts | A | net + historical | no-id, A09, B48, B15, B49 | fork-module | - | none
src/main/fork-bots/fork-fenceable-agents.test.ts | A | net + historical | B49, B42 | fork-module | - | none
src/main/fork-bots/fork-fenceable-agents.ts | A | net + historical | no-id, A22, B42, B49, B44 | fork-module | - | none
src/main/fork-bots/fork-file-chat.ts | A | net + historical | A09, B26, B25 | fork-module | - | none
src/main/fork-bots/fork-filing-project.ts | A | net + historical | B25 | fork-module | - | none
src/main/fork-bots/fork-finish-chat.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-handoff-chat.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-handover-limits.test.ts | A | net + historical | B30 | fork-module | - | none
src/main/fork-bots/fork-handover-limits.ts | A | net + historical | B30 | fork-module | - | none
src/main/fork-bots/fork-handover.ts | A | net + historical | B30, B29, B31 | fork-module | - | none
src/main/fork-bots/fork-memory-access.ts | A | net + historical | no-id, B39 | fork-module | - | none
src/main/fork-bots/fork-memory-edit-source.ts | A | net + historical | B39 | fork-module | - | none
src/main/fork-bots/fork-memory-fence-refresh.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-memory-fence-refresh.ts | A | net + historical | no-id, B41 | fork-module | - | none
src/main/fork-bots/fork-memory-fence.ts | A | net + historical | no-id, B41, B44 | fork-module | - | none
src/main/fork-bots/fork-memory-sharing.test.ts | A | net + historical | no-id, B39, B41, B40, B47, B46, B45, B43 | fork-module | - | none
src/main/fork-bots/fork-memory-sharing.ts | A | net + historical | A36, A08, B43, B40, B47, B45, B44 | fork-module | - | none
src/main/fork-bots/fork-owner-only.ts | A | net + historical | B20 | fork-module | - | none
src/main/fork-bots/fork-project-bots.ts | A | net + historical | B27, B24, B22 | fork-module | - | none
src/main/fork-bots/fork-project-briefing.ts | A | net + historical | B28 | fork-module | - | none
src/main/fork-bots/fork-project-hierarchy.ts | A | net + historical | no-id, B27 | fork-module | - | none
src/main/fork-bots/fork-project-instructions.ts | A | net + historical | B23 | fork-module | - | none
src/main/fork-bots/fork-project-join.test.ts | A | net + historical | no-id, B26 | fork-module | - | none
src/main/fork-bots/fork-project-join.ts | A | net + historical | no-id, B26 | fork-module | - | none
src/main/fork-bots/fork-project-room-guard.ts | A | net + historical | B31 | fork-module | - | none
src/main/fork-bots/fork-project-room-sync.ts | A | net + historical | no-id, B28, B31 | fork-module | - | none
src/main/fork-bots/fork-project-rooms.ts | A | net + historical | B28, B31 | fork-module | - | none
src/main/fork-bots/fork-project-settings-owner-only.test.ts | A | net + historical | B47, B44, B43, B33, B27, B24, B23, B22 | fork-module | - | none
src/main/fork-bots/fork-project-turn-context.ts | A | net + historical | B28, B33 | fork-module | - | none
src/main/fork-bots/fork-rewind-chat.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-room-mention-limit.ts | A | net + historical | B32 | fork-module | - | none
src/main/fork-bots/fork-session-bot.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-bots/fork-session-bot.ts | A | net + historical | no-id, A08, B49, B33 | fork-module | - | none
src/main/fork-bots/fork-session-grants.ts | A | net + historical | A09, A08, B14, B15 | fork-module | - | none
src/main/fork-bots/fork-shared-memory.ts | A | net + historical | B46 | fork-module | - | none
src/main/fork-bots/fork-switch-model.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-computer/orca-window-guard.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-computer/orca-window-guard.ts | A | net + historical | no-id, A04 | fork-module | - | none
src/main/fork-pairing/owner-caller.test.ts | A | net + historical | A03 | fork-module | - | none
src/main/fork-pairing/owner-caller.ts | A | net + historical | A03 | fork-module | - | none
src/main/fork-pairing/owner-rule.ts | A | net + historical | A03 | fork-module | - | none
src/main/fork-pairing/pairing-offer-approval.ts | A | net + historical | A01 | fork-module | - | none
src/main/fork-pairing/pairing-offer-window-approval.test.ts | A | net + historical | A01 | fork-module | - | none
src/main/fork-pairing/pairing-offer-window-approval.ts | A | net + historical | A01 | fork-module | - | none
src/main/fork-pairing/phone-owner-gate.test.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-pairing/phone-owner-gate.ts | A | net + historical | no-id | fork-module | - | none
src/main/fork-pairing/phone-paired-through.ts | A | net + historical | A02 | fork-module | - | none
src/main/fork-pairing/your-device-ipc.ts | A | net + historical | A03 | fork-module | - | none
src/main/fork-pairing/your-device-marks.ts | A | net + historical | A03 | fork-module | - | none
src/main/fork-store/fork-store-project-carry.ts | A | net + historical | F03 | fork-module | - | none
src/main/fork-store/fork-store.test.ts | A | net + historical | B43, F03 | fork-module | - | none
src/main/fork-store/fork-store.ts | A | net + historical | no-id, B43, F03 | fork-module | - | none
src/main/git/remotes/hosted-remote-url.test.ts | A | net + historical | no-id | - | - | none
src/main/git/remotes/hosted-remote-url.ts | M | net + historical | no-id | - | 1 | YELLOW 2
src/main/git/worktrees/content-paths/worktree-symlink-detection.test.ts | M | net + historical | no-id | - | 1 | none
src/main/git/worktrees/content-paths/worktree-symlink-detection.ts | M | net + historical | no-id | - | 7 | none
src/main/gitea/client.test.ts | A | net + historical | no-id | - | - | none
src/main/gitea/client.ts | M | net + historical | no-id | - | 25 | RED 6
src/main/gitea/gitea-api-request.ts | A | net + historical | no-id | - | - | none
src/main/gitea/pull-request-creation.test.ts | M | net + historical | no-id | - | 3 | RED 7
src/main/gitea/pull-request-creation.ts | M | net + historical | no-id | - | 8 | RED 5, YELLOW 1
src/main/gitlab/merge-requests/merge-request-list.ts | M | net + historical | no-id | - | 1 | YELLOW 1
src/main/gitlab/projects/gitlab-project-ref-resolution.test.ts | A | net + historical | no-id | - | - | none
src/main/gitlab/projects/gitlab-project-ref-resolution.ts | M | net + historical | no-id | - | 2 | RED 1
src/main/gitlab/work-items/work-item-queries.ts | M | net + historical | no-id | - | 1 | none
src/main/google/google-calendar-changes.ts | M | net + historical | no-id | - | 2 | none
src/main/google/google-gmail-changes.ts | M | net + historical | no-id | - | 4 | RED 1
src/main/google/google-trigger-checker.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 3
src/main/google/google-trigger-match.ts | M | net + historical | no-id, A14 | - | 6 | RED 1, YELLOW 1
src/main/host-oauth/host-oauth-refresh.test.ts | M | net + historical | no-id | - | 1 | RED 2
src/main/host-oauth/host-oauth-refresh.ts | M | net + historical | no-id | - | 7 | RED 3
src/main/i18n/main-i18n.ts | M | net + historical | F01 | i18n-catalog | 2 | none
src/main/ipc/browser/desktop-browser-bridge-wiring.ts | M | net + historical | no-id | - | 5 | RED 2, YELLOW 2
src/main/ipc/diagnostics-preview-directory.test.ts | A | net + historical | no-id | - | - | none
src/main/ipc/diagnostics.ts | M | net + historical | no-id | - | 32 | RED 1
src/main/ipc/filesystem/mutations/filesystem-copy-containment.test.ts | A | net + historical | no-id | - | - | none
src/main/ipc/filesystem/mutations/filesystem-mutations.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 5
src/main/ipc/fork-bots/assistant-ask-handlers.ts | A | net + historical | no-id, A19, A50, A48, A47, A43, A40, A35, A34, A33, A32, A20 | fork-module | - | none
src/main/ipc/fork-bots/bot-chat-project-channels.ts | A | net + historical | A50, A48, A47, A43, A40, A35, A34, A33, A32, A20, A19, B31, B02 | fork-module, bots | - | none
src/main/ipc/fork-bots/bot-chat-project-handlers.ts | A | net + historical | A20, A19, B02, B31, B20 | fork-module, bots | - | none
src/main/ipc/mobile.ts | M | net + historical | A03, A02 | - | 4 | RED 4
src/main/ipc/profiles/orca-profile-action-handlers.ts | M | net + historical | F03 | - | 5 | RED 4, YELLOW 2
src/main/ipc/register-core-handlers/lazy-rare-ipc-handlers.ts | M | net + historical | A20, B02 | - | 4 | none
src/main/ipc/register-core-handlers/register-core-handlers.ts | M | net + historical | A20 | - | 1 | RED 5, YELLOW 5
src/main/ipc/register-lazy-mobile-handlers.ts | M | net + historical | A03 | - | 1 | RED 1
src/main/ipc/repos/repos-changed-notification.ts | M | net + historical | no-id | - | 2 | RED 1
src/main/ipc/worktrees/linked-paths/worktree-ancestor-containment.ts | A | net + historical | no-id | - | - | none
src/main/ipc/worktrees/linked-paths/worktree-symlinks.test.ts | M | net + historical | no-id | - | 3 | none
src/main/ipc/worktrees/linked-paths/worktree-symlinks.ts | M | net + historical | no-id | - | 10 | none
src/main/native-chat/agent-session-journal/database/journal-async-question-index.ts | M | net + historical | no-id | - | 1 | none
src/main/native-chat/agent-session-journal/durable-rows/journal-storage-schema.ts | M | net + historical | B48 | - | 1 | RED 3, YELLOW 7
src/main/native-chat/agent-session-journal/journal-sql-lifecycle-reads.ts | M | net + historical | no-id | - | 2 | RED 2
src/main/native-chat/agent-session-journal/journal-sql-status-items.ts | M | net + historical | no-id | - | 2 | RED 4
src/main/native-chat/agent-session-journal/journal-storage-bot-schema.ts | M | net + historical | no-id, B26 | - | 3 | RED 6
src/main/native-chat/agent-session-wire/acquisition/structured-agent-session-attach-orchestration.ts | M | net + historical | no-id | - | 1 | RED 4, YELLOW 1
src/main/native-chat/agent-session-wire/host/structured-agent-session-host-mutation-wiring.ts | M | net + historical | no-id | - | 4 | RED 3, YELLOW 3
src/main/native-chat/agent-session-wire/host/structured-agent-session-host-types.ts | M | net + historical | no-id | - | 2 | RED 18, YELLOW 12
src/main/native-chat/agent-session-wire/observations/structured-agent-session-host-status-feed.ts | M | net + historical | no-id | - | 3 | YELLOW 2
src/main/native-chat/agent-session-wire/publication/history/agent-read-journal-page.ts | M | net + historical | no-id | - | 2 | YELLOW 1
src/main/native-chat/agent-session-wire/publication/subscribers/agent-session-prompt-suggestion-delivery.ts | M | net + historical | no-id | - | 5 | none
src/main/native-chat/agent-session-wire/publication/subscribers/agent-session-subscribe-input.ts | M | net + historical | no-id | - | 2 | RED 3
src/main/native-chat/suggested-replies/structured-suggested-replies.test.ts | A | net + historical | no-id | - | - | none
src/main/native-chat/suggested-replies/structured-suggested-replies.ts | A | net + historical | no-id | - | - | none
src/main/native-chat/suggested-replies/suggested-reply-prompt.ts | A | net + historical | no-id | - | - | none
src/main/orca-profiles/cloud-auth/loopback-callback.test.ts | A | net + historical | no-id | - | - | none
src/main/orca-profiles/cloud-auth/loopback-callback.ts | M | net + historical | no-id | - | 2 | RED 3
src/main/orca-profiles/project-transfer/profile-project-transfer-payload.ts | M | net + historical | no-id | - | 5 | none
src/main/orca-profiles/project-transfer/profile-project-transfer-workspace-lineage.test.ts | A | net + historical | no-id | - | - | none
src/main/persistence/applying-settings/settings-update.ts | M | net + historical | no-id | - | 2 | RED 4, YELLOW 1
src/main/persistence/applying-settings/terminal-settings-migrations.test.ts | M | net + historical | no-id | - | 1 | RED 4
src/main/persistence/applying-settings/terminal-settings-migrations.ts | M | net + historical | no-id | - | 3 | RED 6
src/main/persistence/loading-store/profile-loading/normalize-loaded-global-settings.ts | M | net + historical | no-id | - | 2 | RED 3, YELLOW 8
src/main/persistence/loading-store/profile-writing/primary-state-write-worker-fallback.test.ts | A | net + historical | no-id | - | - | none
src/main/persistence/loading-store/profile-writing/primary-state-write-worker.ts | M | net + historical | no-id | - | 2 | YELLOW 1
src/main/persistence/profile-state/profile-state-worker-authority.ts | M | net + historical | no-id | - | 1 | RED 3
src/main/persistence/profile-state/writer/profile-state-writer-worker.test.ts | M | net + historical | no-id | - | 2 | RED 2
src/main/plugins/installation/plugin-install-staging.ts | M | net + historical | no-id | - | 2 | YELLOW 1
src/main/plugins/installation/plugin-staged-install.test.ts | A | net + historical | no-id | - | - | none
src/main/plugins/installation/plugin-staged-install.ts | M | net + historical | no-id | - | 2 | none
src/main/plugins/storage/plugin-storage-store.test.ts | A | net + historical | no-id | - | - | none
src/main/plugins/storage/plugin-storage-store.ts | M | net + historical | no-id | - | 1 | none
src/main/ports/workspace-labels/localhost-worktree-label-proxy.test.ts | A | net + historical | no-id | - | - | RED 1
src/main/ports/workspace-labels/localhost-worktree-label-proxy.ts | M | net + historical | no-id | - | 9 | none
src/main/providers/accounts/provider-account-services.ts | M | net + historical | no-id | - | 4 | RED 14, YELLOW 1
src/main/providers/accounts/provider-usage-policy.ts | M | net + historical | no-id | - | 3 | RED 7
src/main/providers/filesystem/local-provider-copy-containment.test.ts | A | net + historical | no-id | - | - | none
src/main/providers/filesystem/local-provider.ts | M | net + historical | no-id | - | 2 | RED 1, YELLOW 7
src/main/rate-limits/providers/antigravity/antigravity-account-usage.ts | A | net + historical | no-id | - | - | RED 5
src/main/rate-limits/providers/antigravity/antigravity-usage-credential-gate.test.ts | A | net + historical | no-id | - | - | RED 3
src/main/rate-limits/providers/antigravity/antigravity-usage-credential-gate.ts | A | net + historical | no-id | - | - | RED 5
src/main/rate-limits/providers/antigravity/antigravity-usage-fetcher.test.ts | M | net + historical | no-id | - | 3 | RED 4, YELLOW 1
src/main/rate-limits/providers/antigravity/antigravity-usage-fetcher.ts | M | net + historical | no-id | - | 11 | RED 8
src/main/rate-limits/providers/antigravity/antigravity-usage-host-program.ts | M | net + historical | no-id | - | 6 | RED 4
src/main/rate-limits/providers/dsh/dsh-balance-response.test.ts | A | net + historical | no-id | - | - | none
src/main/rate-limits/providers/dsh/dsh-balance-response.ts | A | net + historical | no-id | - | - | none
src/main/rate-limits/providers/dsh/dsh-usage-credentials.ts | A | net + historical | no-id | - | - | none
src/main/rate-limits/providers/dsh/dsh-usage-fetcher.ts | A | net + historical | no-id | - | - | none
src/main/rate-limits/service/antigravity-reading-fetch.ts | M | net + historical | no-id | - | 2 | RED 6
src/main/rate-limits/service/provider-usage-gate.ts | M | net + historical | no-id | - | 5 | RED 8
src/main/rate-limits/service/rate-limit-service.ts | M | net + historical | no-id | - | 8 | RED 17
src/main/rate-limits/service/service-account-refresh.ts | M | net + historical | no-id | - | 1 | RED 11
src/main/rate-limits/service/service-activation-refresh.test.ts | M | net + historical | no-id | - | 1 | RED 6
src/main/rate-limits/service/service-antigravity-accounts.test.ts | A | net + historical | no-id | - | - | RED 7
src/main/rate-limits/service/service-antigravity-accounts.ts | A | net + historical | no-id | - | - | RED 9
src/main/rate-limits/service/service-antigravity-lane.test.ts | M | net + historical | no-id | - | 2 | RED 3
src/main/rate-limits/service/service-disabled-provider-usage.test.ts | M | net + historical | no-id | - | 5 | RED 4
src/main/rate-limits/service/service-fetch-policy.ts | M | net + historical | no-id | - | 1 | RED 8, YELLOW 1
src/main/rate-limits/service/service-fetch-queue.ts | M | net + historical | no-id | - | 6 | RED 10, YELLOW 1
src/main/rate-limits/service/service-full-cycle-application.ts | M | net + historical | no-id | - | 5 | RED 6
src/main/rate-limits/service/service-full-cycle-preparation.ts | M | net + historical | no-id | - | 2 | RED 5
src/main/rate-limits/service/service-muse-usage-fetch.ts | D | net + historical | no-id | - | - | none
src/main/rate-limits/service/service-polling.ts | M | net + historical | no-id | - | 2 | RED 10
src/main/rate-limits/service/service-provider-cycles.ts | M | net + historical | no-id | - | 5 | RED 3
src/main/rate-limits/service/service-result-policy.ts | M | net + historical | no-id | - | 2 | RED 8, YELLOW 1
src/main/rate-limits/service/service-standalone-usage-fetch.ts | A | net + historical | no-id | - | - | none
src/main/rate-limits/service/service-state.ts | M | net + historical | no-id | - | 12 | RED 17, YELLOW 1
src/main/rate-limits/service/service-types.ts | M | net + historical | no-id | - | 3 | RED 8, YELLOW 2
src/main/runtime/agent-session/environment/structured-session-child-env.ts | M | net + historical | B14 | - | 2 | RED 5, YELLOW 1
src/main/runtime/agent-session/installation/runtime-structured-agent-session-bootstrap.ts | M | net + historical | no-id | - | 6 | RED 10, YELLOW 5
src/main/runtime/agent-session/installation/structured-agent-runtime-registrations.ts | M | net + historical | no-id | - | 1 | RED 8, YELLOW 2
src/main/runtime/agent-session/installation/structured-agent-session-host-assembly.ts | M | net + historical | no-id | - | 2 | RED 12, YELLOW 5
src/main/runtime/agent-session/installation/structured-agent-session-runtime-contract.ts | M | net + historical | no-id | - | 2 | RED 14, YELLOW 5
src/main/runtime/agent-session/installation/structured-claude-runtime-adapter.ts | M | net + historical | no-id | - | 2 | RED 2, YELLOW 3
src/main/runtime/agent-session/launch/structured-agent-setting-gates.ts | M | net + historical | no-id | - | 2 | RED 2
src/main/runtime/agent-session/lifecycle/structured-agent-session-close.ts | M | net + historical | B14 | - | 2 | RED 2, YELLOW 2
src/main/runtime/agent-session/naming/structured-chat-naming-runtime.ts | M | net + historical | no-id | - | 2 | RED 4, YELLOW 2
src/main/runtime/agent-session/suggested-replies/structured-suggested-reply-runtime.ts | A | net + historical | no-id | - | - | none
src/main/runtime/client/runtime-subscription-registry.ts | M | net + historical | no-id | - | 2 | none
src/main/runtime/construction/runtime-service-command-surface.ts | M | net + historical | no-id | - | 2 | RED 2, YELLOW 1
src/main/runtime/construction/runtime-store-contract.ts | M | net + historical | no-id | - | 1 | RED 19, YELLOW 9
src/main/runtime/mobile-cloud-relay/origin-lifecycle/relay-origin-pool.test.ts | A | net + historical | no-id | - | - | none
src/main/runtime/mobile-cloud-relay/origin-lifecycle/relay-origin-pool.ts | M | net + historical | no-id | - | 1 | RED 2
src/main/runtime/mobile-desktop-relay/relayed-phone-frames.test.ts | M | net + historical | no-id | - | 3 | RED 2, YELLOW 2
src/main/runtime/mobile-desktop-relay/relayed-phone-frames.ts | M | net + historical | no-id | - | 4 | RED 2, YELLOW 3
src/main/runtime/mobile-desktop-relay/relayed-phone-identity-rewrite.ts | A | net + historical | no-id | - | - | none
src/main/runtime/orchestration/db/worker-terminal/worker-terminal-resource-store.ts | M | net + historical | no-id | - | 3 | RED 1, YELLOW 1
src/main/runtime/orchestration/federation/peer-mail/peer-mail-sender-snapshot.ts | M | net + historical | no-id | - | 3 | RED 1
src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-custody.ts | M | net + historical | no-id | - | 1 | RED 2
src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity-read.test.ts | A | net + historical | no-id | - | - | none
src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity-read.ts | A | net + historical | no-id | - | - | none
src/main/runtime/orchestration/turn-delivery/send-agent-turn.ts | M | net + historical | no-id | - | 1 | RED 1
src/main/runtime/orchestration/workers/worker-chat-read-only.test.ts | A | net + historical | no-id | - | - | none
src/main/runtime/orchestration/workers/worker-chat-read-only.ts | A | net + historical | no-id | - | - | none
src/main/runtime/rpc/core.ts | M | net + historical | A07 | - | 1 | RED 10, YELLOW 2
src/main/runtime/rpc/dispatcher.ts | M | net + historical | no-id, A33, A19 | - | 4 | RED 4
src/main/runtime/rpc/methods/accounts/accounts.ts | M | net + historical | no-id | - | 1 | RED 9, YELLOW 1
src/main/runtime/rpc/methods/accounts/agy-login-change.ts | M | net + historical | no-id | - | 2 | RED 5
src/main/runtime/rpc/methods/accounts/antigravity-account-select.ts | M | net + historical | no-id | - | 2 | RED 8
src/main/runtime/rpc/methods/accounts/antigravity-accounts.ts | M | net + historical | no-id | - | 14 | RED 12
src/main/runtime/rpc/methods/agent-conversations/agent-conversation-methods.ts | M | net + historical | B29, B40 | - | 3 | RED 1, YELLOW 1
src/main/runtime/rpc/methods/agent-launch/agent-launch-surfaces.ts | M | net + historical | no-id, B42 | - | 3 | RED 4, YELLOW 1
src/main/runtime/rpc/methods/agent-launch/agent-launch.ts | M | net + historical | no-id, B42 | - | 2 | RED 5
src/main/runtime/rpc/methods/artifacts/artifacts.ts | M | net + historical | no-id | - | 3 | RED 1
src/main/runtime/rpc/methods/bot-groups.ts | M | net + historical | A03, B31 | bots | 5 | RED 5
src/main/runtime/rpc/methods/bots-caller-gates.ts | M | net + historical | A03 | bots | 2 | RED 1
src/main/runtime/rpc/methods/bots-chat-tree.ts | M | net + historical | B40 | bots | 4 | RED 3
src/main/runtime/rpc/methods/bots-chats.ts | M | net + historical | no-id, B40 | bots | 4 | RED 9, YELLOW 2
src/main/runtime/rpc/methods/bots-create.ts | M | net + historical | B45 | bots | 2 | RED 2
src/main/runtime/rpc/methods/bots-google-setup-saved-key.ts | M | net + historical | A03 | bots | 3 | RED 1
src/main/runtime/rpc/methods/bots-google-setup.ts | M | net + historical | A03 | bots | 5 | RED 1, YELLOW 1
src/main/runtime/rpc/methods/bots-kickoff.ts | M | net + historical | no-id, B17 | bots | 6 | RED 2
src/main/runtime/rpc/methods/bots-memory.ts | M | net + historical | B39, B46, B40 | bots | 10 | RED 1
src/main/runtime/rpc/methods/bots-tidy-up.ts | M | net + historical | B40, B39 | bots | 4 | RED 1
src/main/runtime/rpc/methods/bots-tools-host-mcp.ts | M | net + historical | A03 | bots | 3 | RED 1
src/main/runtime/rpc/methods/bots-tools.ts | M | net + historical | B14, B16 | bots | 2 | RED 4
src/main/runtime/rpc/methods/bots.ts | M | net + historical | no-id, A09, B40, B11 | - | 12 | RED 7, YELLOW 3
src/main/runtime/rpc/methods/browser/browser-screencast.ts | M | net + historical | no-id, A03 | - | 6 | RED 1, YELLOW 2
src/main/runtime/rpc/methods/computer/computer.ts | M | net + historical | A04 | - | 14 | RED 1
src/main/runtime/rpc/methods/files/files.ts | M | net + historical | no-id, B40 | - | 4 | RED 5, YELLOW 1
src/main/runtime/rpc/methods/fork-assistant-propose-methods.ts | A | net + historical | no-id, A32, A25 | fork-module | - | none
src/main/runtime/rpc/methods/fork-assistant-settings-methods.ts | A | net + historical | no-id | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-continue-methods.ts | A | net + historical | no-id, B49, B48 | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-file-methods.ts | A | net + historical | B26, B25 | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-memory-methods.ts | A | net + historical | no-id, A52, B47, B46, B44, B43 | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-methods.ts | A | net + historical | no-id, A25, B48, B43, B40, B36, B25, B20, B11 | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-plugin-methods.ts | A | net + historical | B37, B36 | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-read-access.ts | A | net + historical | A08, B46, B40 | fork-module | - | none
src/main/runtime/rpc/methods/fork-bots-settings-methods.ts | A | net + historical | B34, B33, B27, B25, B24, B23, B22, B21, B20 | fork-module | - | none
src/main/runtime/rpc/methods/google.ts | M | net + historical | A03 | - | 3 | RED 1
src/main/runtime/rpc/methods/history/ai-vault.ts | M | net + historical | A37, A08, B40 | - | 2 | RED 2
src/main/runtime/rpc/methods/native-chat/native-chat.ts | M | net + historical | B40 | - | 3 | RED 2, YELLOW 1
src/main/runtime/rpc/methods/notifications/notifications.ts | M | net + historical | no-id | - | 1 | RED 1
src/main/runtime/rpc/methods/orca-account.ts | M | net + historical | no-id | - | 1 | RED 1
src/main/runtime/rpc/methods/orchestration/access/worker-approval-access.ts | M | net + historical | A03 | - | 2 | YELLOW 1
src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address.ts | M | net + historical | B19 | bots | 2 | RED 1, YELLOW 3
src/main/runtime/rpc/methods/orchestration/messaging/bot-recipient.ts | M | net + historical | A15 | bots | 3 | RED 2, YELLOW 2
src/main/runtime/rpc/methods/orchestration/messaging/bot-request-chain.ts | M | net + historical | B30, B29 | bots | 8 | RED 1
src/main/runtime/rpc/methods/orchestration/messaging/bot-request-conversation.ts | M | net + historical | B29 | bots | 3 | RED 1
src/main/runtime/rpc/methods/orchestration/messaging/bot-request-send.ts | M | net + historical | B30, B29 | bots | 7 | RED 7, YELLOW 3
src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.test.ts | M | net + historical | B19 | bots | 2 | RED 1, YELLOW 2
src/main/runtime/rpc/methods/orchestration/structured-workers/orchestration-structured-worker-session.ts | M | net + historical | B15 | - | 2 | RED 1, YELLOW 1
src/main/runtime/rpc/methods/orchestration/worker/session-worker-projection.ts | M | net + historical | no-id | - | 2 | RED 2, YELLOW 3
src/main/runtime/rpc/methods/orchestration/worker/start/local-worker-start-dispatch.ts | M | net + historical | no-id, B15 | - | 4 | RED 3
src/main/runtime/rpc/methods/orchestration/worker/start/local-worker-start.ts | M | net + historical | no-id, B15 | - | 3 | RED 6, YELLOW 1
src/main/runtime/rpc/methods/orchestration/worker/start/placement/folder-worktree-placement.ts | M | net + historical | no-id | - | 3 | none
src/main/runtime/rpc/methods/orchestration/worker/start/readiness/deliver-worker-dispatch-preamble.ts | M | net + historical | B33 | - | 2 | RED 4
src/main/runtime/rpc/methods/orchestration/worker/worker-chat-parent.test.ts | A | net + historical | no-id | - | - | none
src/main/runtime/rpc/methods/orchestration/worker/worker-chat-parent.ts | A | net + historical | no-id | - | - | none
src/main/runtime/rpc/methods/orchestration/worker/worker-keep-open.ts | M | net + historical | no-id | - | 4 | RED 1
src/main/runtime/rpc/methods/orchestration/worker/worker-start-method.ts | M | net + historical | B42, B15 | - | 4 | RED 5, YELLOW 2
src/main/runtime/rpc/methods/plugins/plugins.ts | M | net + historical | no-id | - | 4 | RED 1
src/main/runtime/rpc/methods/session-tabs/session-tab-unread-projection.ts | M | net + historical | no-id | - | 10 | none
src/main/runtime/rpc/methods/structured-sessions/catalog/structured-agent-session-options-read.ts | M | net + historical | B40 | - | 2 | RED 2, YELLOW 3
src/main/runtime/rpc/methods/structured-sessions/conversation/structured-agent-session-close-method.ts | M | net + historical | B14 | - | 2 | RED 4
src/main/runtime/rpc/methods/structured-sessions/creation/structured-agent-session-create-handler.ts | M | net + historical | no-id, A08 | - | 2 | RED 2, YELLOW 4
src/main/runtime/rpc/methods/structured-sessions/history/structured-agent-session-conversation-outline.ts | M | net + historical | B40 | - | 3 | RED 1
src/main/runtime/rpc/methods/structured-sessions/history/structured-agent-session-item.ts | M | net + historical | B40 | - | 2 | RED 2
src/main/runtime/rpc/methods/structured-sessions/structured-agent-session.ts | M | net + historical | B40 | - | 2 | RED 8, YELLOW 1
src/main/runtime/rpc/methods/structured-sessions/subscriptions/structured-agent-session-subscribe-method.ts | M | net + historical | no-id, B40 | - | 3 | RED 4
src/main/runtime/rpc/methods/terminal/terminal-lifecycle-methods.ts | M | net + historical | no-id | - | 4 | RED 4, YELLOW 2
src/main/runtime/rpc/methods/unsubscribe-ownership.test.ts | A | net + historical | no-id | - | - | none
src/main/runtime/rpc/rpc-call-context.ts | M | net + historical | no-id, A21, A15, A08, A07, A09, A12, B16 | - | 2 | none
src/main/runtime/rpc/server/runtime-rpc-lifecycle.ts | M | net + historical | no-id | - | 3 | RED 7, YELLOW 2
src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods.ts | M | net + historical | no-id | - | 1 | RED 1
src/main/runtime/rpc/server/runtime-rpc-mobile-method-routing.ts | M | net + historical | no-id | - | 2 | RED 4, YELLOW 2
src/main/runtime/rpc/server/runtime-rpc-mobile-paired-desktop-methods.ts | M | net + historical | no-id | - | 3 | RED 2
src/main/runtime/rpc/server/runtime-rpc-null-frame.test.ts | A | net + historical | no-id | - | - | none
src/main/runtime/rpc/server/runtime-rpc-request-admission.ts | M | net + historical | no-id, A01 | - | 7 | RED 5
src/main/runtime/rpc/server/runtime-rpc-staged-replies.test.ts | M | net + historical | no-id | - | 3 | RED 2
src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts | M | net + historical | no-id | - | 5 | RED 8, YELLOW 1
src/main/runtime/rpc/testing/subscription-registry-test-double.ts | M | net + historical | no-id | - | 1 | none
src/main/runtime/session-lifecycle/projection/apply-mobile-session-tab-navigation.ts | M | net + historical | no-id | - | 2 | RED 2
src/main/runtime/session-lifecycle/projection/mobile-session-chat-roles.ts | A | net + historical | no-id | - | - | none
src/main/runtime/session-lifecycle/projection/prune-mobile-session-tab-group-layout.ts | M | net + historical | no-id | - | 2 | RED 5, YELLOW 1
src/main/runtime/session-tabs/publication/session-tabs-change-publication.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 1
src/main/runtime/terminal/query/pty-terminal-summary.ts | M | net + historical | A08 | - | 1 | RED 1, YELLOW 1
src/main/runtime/workspaces/catalog/runtime-workspace-change-events.ts | M | net + historical | no-id | - | 2 | RED 1, YELLOW 1
src/main/runtime/workspaces/process-listing/runtime-worktree-agent-rows.ts | M | net + historical | no-id | - | 5 | RED 1
src/main/runtime/workspaces/process-listing/runtime-worktree-worker-record.ts | A | net + historical | no-id | - | - | none
src/main/runtime/workspaces/process-listing/workspace-process-listing.ts | M | net + historical | no-id, B41, B35, B33 | - | 5 | RED 10, YELLOW 7
src/main/source-control/forge-provider.ts | M | net + historical | no-id | - | 2 | RED 2
src/main/source-control/hosted-review-creation-provider.ts | M | net + historical | no-id | - | 1 | RED 1
src/main/ssh/config/ssh-g-config-resolution.test.ts | A | net + historical | no-id | - | - | none
src/main/ssh/config/ssh-g-config-resolution.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 1
src/main/startup/main-process-ready.ts | M | net only (merge resolution) | - | - | 1 | RED 2
src/main/startup/runtime-startup/main-process-runtime-launch.ts | M | net + historical | no-id, A03, A05, A01 | - | 3 | RED 3
src/main/startup/shell-environment/login-shell-environment.test.ts | M | net + historical | no-id | - | 8 | RED 1
src/main/startup/shell-environment/login-shell-environment.ts | M | net + historical | no-id | - | 4 | RED 2
src/main/text-generation/agent-generation-request.ts | M | net + historical | no-id | - | 1 | YELLOW 4
src/main/text-generation/failures/source-control-agent-failure.ts | M | net + historical | no-id | - | 4 | YELLOW 2
src/main/text-generation/source-control-text-generation-types.ts | M | net + historical | no-id | - | 1 | YELLOW 2
src/main/tray/mac-menu-bar-image.ts | M | net + historical | no-id | - | 1 | none
src/main/tray/tray-dev-badge.ts | M | net + historical | no-id | - | 7 | none
src/main/updater/mac-install/shipit-leftover-recovery.test.ts | A | net + historical | no-id | - | - | none
src/main/updater/mac-install/shipit-leftover-recovery.ts | M | net + historical | no-id | - | 8 | none
src/main/wsl/orcad/wsl-orcad-connect-stop-fence.test.ts | A | net + historical | no-id | - | - | none
src/main/wsl/orcad/wsl-orcad-connect-stop-fence.ts | M | net + historical | no-id | - | 5 | YELLOW 1
src/main/wsl/orcad/wsl-orcad-host-transport.ts | M | net + historical | no-id | - | 4 | none
src/preload/api-types.ts | M | net + historical | B02 | - | 2 | RED 10, YELLOW 1
src/preload/api/fork-bots/fork-bots-api.ts | A | net + historical | A50, A48, A47, A43, A40, A35, A34, A33, A32, A20, A19, B31, B02 | fork-module | - | none
src/preload/api/fork-bots/fork-bots-bridge.ts | A | net + historical | A50, A48, A47, A43, A40, A35, A34, A33, A32, A20, A19, B31, B02 | fork-module | - | none
src/preload/api/mobile/mobile-api.ts | M | net + historical | A03 | - | 3 | RED 1, YELLOW 1
src/preload/api/mobile/mobile-bridge.ts | M | net + historical | A03, A02 | - | 3 | RED 1, YELLOW 1
src/preload/index.ts | M | net + historical | B02 | - | 2 | RED 10, YELLOW 1
src/renderer/src/app-shell/AppBackgroundServices.tsx | M | net + historical | no-id | - | 4 | RED 2
src/renderer/src/app-shell/appearance/use-document-appearance.ts | M | net + historical | no-id | - | 2 | RED 3, YELLOW 2
src/renderer/src/app-shell/chrome/TitlebarLeftControls.tsx | M | net + historical | no-id | - | 1 | RED 2, YELLOW 2
src/renderer/src/assets/app-icons/orca-blue-preview.webp | M | net + historical | no-id | - | binary | none
src/renderer/src/assets/app-icons/orca-watercolor-preview.webp | M | net + historical | no-id | - | binary | none
src/renderer/src/assets/bot-mascot-cutouts/A1-cut.webp | D | net + historical | no-id | bots | - | none
src/renderer/src/assets/bot-mascot-cutouts/E1-cut.webp | D | net + historical | no-id | bots | - | none
src/renderer/src/assets/main.css | M | net + historical | no-id | - | 8 | RED 17, YELLOW 37
src/renderer/src/assets/mobile-page.css | M | net + historical | no-id | - | 1 | none
src/renderer/src/assets/orca-web-favicon.svg | A | net + historical | no-id | - | - | none
src/renderer/src/component-fixtures/fixture-bot-panel.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/component-fixtures/fixture-bot-picture.tsx | M | net + historical | no-id | - | 2 | RED 2, YELLOW 1
src/renderer/src/components/activity/paired-clients/agent-list-busy-parents.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/activity/paired-clients/agent-list-verdict-publisher.ts | M | net + historical | no-id | - | 10 | none
src/renderer/src/components/activity/paired-clients/agent-list-verdict-tracker.test.ts | A | net + historical | no-id, B01 | - | - | none
src/renderer/src/components/activity/paired-clients/agent-list-verdict-tracker.ts | M | net + historical | no-id, B01 | - | 9 | none
src/renderer/src/components/activity/paired-clients/agent-pane-child-work.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/activity/sidebar/activity-inbox-v1-data-fixture.ts | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/components/activity/thread-list/activity-clear-completed.ts | M | net + historical | B01 | - | 4 | RED 1
src/renderer/src/components/activity/thread-list/activity-thread-context-menu.tsx | M | net + historical | B01 | - | 3 | none
src/renderer/src/components/activity/thread-list/activity-thread-virtual-row.tsx | M | net + historical | B01 | - | 2 | none
src/renderer/src/components/activity/thread-list/use-activity-thread-action-bindings.ts | M | net + historical | B01 | - | 2 | none
src/renderer/src/components/activity/threads/activity-thread-child-agent.ts | M | net + historical | B01 | - | 1 | none
src/renderer/src/components/bots/BotActivityPanel.tsx | M | net + historical | A50, A32, A19 | bots | 2 | RED 2, YELLOW 1
src/renderer/src/components/bots/BotAvatar.tsx | M | net + historical | no-id | bots | 25 | RED 1
src/renderer/src/components/bots/BotAvatarMascots.fixture.tsx | A | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/BotAvatarOutfits.fixture.tsx | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/BotAwakeRow.fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/BotCardPlayground.fixture.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/bots/BotChatOriginIcon.tsx | M | net + historical | B17, B01 | bots | 14 | RED 3
src/renderer/src/components/bots/BotChatRowControls.tsx | M | net + historical | no-id | bots | 4 | RED 3
src/renderer/src/components/bots/BotChatRowMenu.tsx | M | net + historical | no-id, B04, B02 | bots | 17 | none
src/renderer/src/components/bots/BotChatTreeGroup.tsx | M | net + historical | no-id, B50 | bots | 9 | RED 3
src/renderer/src/components/bots/BotChatTreeWorkerRow.tsx | M | net + historical | no-id, B50 | bots | 6 | RED 3, YELLOW 1
src/renderer/src/components/bots/BotChatsPanel.tsx | M | net + historical | B50 | bots | 2 | RED 1
src/renderer/src/components/bots/BotCollapsedPreview.fixture.tsx | M | net + historical | no-id | bots | 3 | none
src/renderer/src/components/bots/BotCollapsedPreview.tsx | M | net + historical | no-id | bots | 6 | RED 3
src/renderer/src/components/bots/BotFirstScreen.tsx | M | net + historical | no-id | bots | 1 | RED 2
src/renderer/src/components/bots/BotGroupFaceCluster.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/BotGroupMemberRow.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/bots/BotGroupMembersDialog.fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/BotGroupMembersDialog.tsx | M | net + historical | B31 | bots | 2 | YELLOW 1
src/renderer/src/components/bots/BotGroupPanelHeader.tsx | M | net + historical | no-id | bots | 3 | RED 1, YELLOW 1
src/renderer/src/components/bots/BotGroupRemoteAsk.fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/BotGroupRemoteAsk.test.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/BotGroupRemoteAsk.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/BotGroupReplyPicker.tsx | M | net + historical | no-id, B31 | bots | 4 | RED 3
src/renderer/src/components/bots/BotGroupRow.tsx | M | net + historical | no-id | bots | 2 | RED 2
src/renderer/src/components/bots/BotGroupTurn.outfit.test.tsx | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/BotGroupTurn.tsx | M | net + historical | no-id | bots | 4 | RED 6, YELLOW 1
src/renderer/src/components/bots/BotHoverDetails.tsx | M | net + historical | no-id | bots | 1 | RED 1
src/renderer/src/components/bots/BotMascotBitmapTile.tsx | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/BotNeedsYouSection.tsx | M | net + historical | no-id | bots | 2 | RED 2
src/renderer/src/components/bots/BotNewChatMenuItems.tsx | M | net + historical | B19 | bots | 4 | RED 4
src/renderer/src/components/bots/BotPanelHeaderHost.fixture.tsx | M | net + historical | no-id | bots | 1 | RED 2, YELLOW 1
src/renderer/src/components/bots/BotPickList.tsx | M | net + historical | no-id | bots | 3 | none
src/renderer/src/components/bots/BotPictureButton.fixture.tsx | M | net + historical | no-id | bots | 4 | RED 1
src/renderer/src/components/bots/BotPictureButton.tsx | M | net + historical | no-id | bots | 7 | RED 2
src/renderer/src/components/bots/BotPictureCarousel.test.tsx | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/BotPictureCarousel.tsx | M | net + historical | no-id | bots | 13 | none
src/renderer/src/components/bots/BotPictureLook.tsx | M | net + historical | no-id | bots | 18 | none
src/renderer/src/components/bots/BotPicturePicker.fixture.tsx | M | net + historical | no-id | bots | 5 | RED 2
src/renderer/src/components/bots/BotPicturePicker.retired-mascot.test.tsx | D | net + historical | no-id | bots | - | RED 1
src/renderer/src/components/bots/BotPicturePicker.tsx | M | net + historical | no-id | bots | 22 | RED 2
src/renderer/src/components/bots/BotRow.tsx | M | net + historical | no-id, B18, B11, B07 | bots | 7 | RED 4
src/renderer/src/components/bots/BotRowActivityLine.tsx | M | net + historical | no-id | bots | 2 | RED 4, YELLOW 1
src/renderer/src/components/bots/BotRowContextMenu.tsx | M | net + historical | A07 | bots | 3 | RED 2
src/renderer/src/components/bots/BotSearchResultRow.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/bots/BotSidebarChats.tsx | M | net + historical | no-id, A10, B50, B17, B10, B08 | bots | 16 | RED 8
src/renderer/src/components/bots/BotSidebarEntry.tsx | M | net + historical | no-id, B09, B07 | bots | 10 | RED 6, YELLOW 2
src/renderer/src/components/bots/BotSidebarRow.tsx | M | net + historical | B11 | bots | 3 | RED 1
src/renderer/src/components/bots/BotSidebarSearch.fixture.tsx | M | net + historical | no-id | bots | 3 | RED 1
src/renderer/src/components/bots/BotSidebarVirtualRows.fixture.tsx | M | net + historical | no-id | bots | 4 | none
src/renderer/src/components/bots/BotSidebarVirtualRows.tsx | M | net + historical | no-id | bots | 10 | RED 1
src/renderer/src/components/bots/BotSlackIcon.fixture.tsx | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/ImportBotDialog.tsx | M | net + historical | no-id | bots | 2 | RED 2, YELLOW 1
src/renderer/src/components/bots/NewBotDialog.fixture.tsx | M | net + historical | no-id | bots | 3 | none
src/renderer/src/components/bots/NewBotDialog.tsx | M | net + historical | no-id | bots | 6 | RED 5
src/renderer/src/components/bots/NewBotPictureButton.tsx | M | net + historical | no-id | bots | 3 | RED 2
src/renderer/src/components/bots/ServerBotRows.fixture.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/bots/SidebarBotsEmptyState.tsx | M | net + historical | no-id | bots | 4 | RED 3, YELLOW 1
src/renderer/src/components/bots/SidebarBotsSection.tsx | M | net + historical | no-id | bots | 5 | RED 6, YELLOW 2
src/renderer/src/components/bots/WorkerActivityRow.tsx | M | net + historical | no-id | bots | 3 | RED 2
src/renderer/src/components/bots/avatar-generation-requests.test.ts | M | net + historical | no-id | bots | 1 | RED 1
src/renderer/src/components/bots/bot-avatar-image.ts | M | net + historical | no-id | bots | 11 | none
src/renderer/src/components/bots/bot-chat-persona.tsx | M | net + historical | no-id | bots | 1 | RED 1
src/renderer/src/components/bots/bot-connectors-host-fixture.tsx | M | net + historical | no-id | bots | 1 | RED 2, YELLOW 1
src/renderer/src/components/bots/bot-mascot-look.test.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/bot-mascot-look.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/bot-mascots.ts | M | net + historical | no-id | bots | 4 | none
src/renderer/src/components/bots/bot-new-chat-search-options.test.ts | D | net + historical | B19 | bots | - | RED 1
src/renderer/src/components/bots/bot-new-chat-search-options.ts | M | net + historical | B19 | bots | 3 | RED 1
src/renderer/src/components/bots/bot-outfit-art.test.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/bot-outfit-art.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/bot-palette-open-focus.ts | M | net + historical | no-id | bots | 1 | RED 2
src/renderer/src/components/bots/bot-palette-source.tsx | M | net + historical | no-id | bots | 6 | RED 3
src/renderer/src/components/bots/bot-picture-face-order.ts | M | net + historical | no-id | bots | 2 | RED 1
src/renderer/src/components/bots/bot-picture-ops.ts | M | net + historical | no-id | bots | 5 | none
src/renderer/src/components/bots/bot-preview-indicators.tsx | M | net + historical | no-id | bots | 2 | RED 1
src/renderer/src/components/bots/bot-session-open.ts | M | net + historical | no-id | bots | 2 | RED 2, YELLOW 4
src/renderer/src/components/bots/bot-sidebar-entry-fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/bot-sidebar-virtual-scroll.ts | M | net + historical | no-id | bots | 1 | RED 1
src/renderer/src/components/bots/bot-slack-icon-raster.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/bot-slack-icon-rpc.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/hand-to-bot/HandToBotFlow.tsx | M | net + historical | no-id | bots | 2 | RED 1
src/renderer/src/components/bots/items/BotItemCommentBox.fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/items/BotItemCommentCard.test.tsx | M | net + historical | no-id | bots | 1 | RED 1, YELLOW 2
src/renderer/src/components/bots/items/BotItemNeedsYouCard.fixture.tsx | A | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/items/BotItemNeedsYouCard.tsx | A | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/items/BotItemQuestionLines.tsx | M | net + historical | no-id | bots | 5 | RED 8
src/renderer/src/components/bots/items/BotItemRowFace.tsx | M | net + historical | no-id | bots | 3 | none
src/renderer/src/components/bots/items/BotItemView.tsx | M | net + historical | no-id | bots | 3 | RED 9, YELLOW 1
src/renderer/src/components/bots/items/BotItemsAllClear.fixture.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/bots/items/BotItemsFilter.tsx | M | net + historical | no-id | bots | 2 | RED 2, YELLOW 1
src/renderer/src/components/bots/items/BotItemsList.tsx | M | net + historical | no-id | bots | 5 | RED 1
src/renderer/src/components/bots/items/bot-item-fallback-replies.ts | A | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/items/bot-item-open.ts | M | net + historical | no-id | bots | 2 | RED 3, YELLOW 1
src/renderer/src/components/bots/items/use-bot-item-prose-line.ts | A | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/items/use-bot-item-question-steps.ts | M | net + historical | no-id | bots | 3 | RED 6, YELLOW 1
src/renderer/src/components/bots/reveal-bot-sidebar-row.ts | M | net + historical | no-id | bots | 4 | RED 2
src/renderer/src/components/bots/settings-view/BotSettingsRoot.tsx | M | net + historical | no-id, A47, A40, A34, A33, A07, B33, B24 | bots | 8 | RED 4
src/renderer/src/components/bots/sharing/BotShareDialog.tsx | M | net + historical | no-id | bots | 1 | RED 1
src/renderer/src/components/bots/sharing/BotShareFlow.fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/sharing/BotShareMemory.fixture.tsx | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/bots/sharing/BotShareReviewDialog.tsx | M | net + historical | no-id | bots | 9 | RED 1
src/renderer/src/components/bots/sharing/new-bot-from-share.ts | M | net + historical | no-id | bots | 2 | RED 1, YELLOW 1
src/renderer/src/components/bots/templates/BotTemplateMascot.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/bots/use-bot-chat-identity.ts | M | net + historical | no-id | bots | 5 | none
src/renderer/src/components/bots/use-bot-chat-tree.ts | M | net + historical | A10 | bots | 4 | RED 2, YELLOW 1
src/renderer/src/components/bots/use-bot-sidebar-arrangement.ts | M | net + historical | A10 | bots | 3 | RED 4, YELLOW 1
src/renderer/src/components/bots/use-bot-sidebar-older-chats.ts | M | net + historical | B08 | bots | 2 | RED 3
src/renderer/src/components/bots/use-bot-slack-icons.performance.test.ts | D | net + historical | no-id | bots | - | none
src/renderer/src/components/bots/use-bot-slack-icons.test.ts | D | net + historical | no-id | bots | - | RED 1
src/renderer/src/components/bots/use-bot-slack-icons.ts | D | net + historical | no-id | bots | - | RED 2
src/renderer/src/components/bots/use-new-bot-picture.test.ts | M | net + historical | no-id | bots | 5 | none
src/renderer/src/components/bots/use-new-bot-picture.ts | M | net + historical | no-id | bots | 20 | none
src/renderer/src/components/feature-tips/BotsTeammateTipDialog.tsx | M | net + historical | no-id | - | 3 | none
src/renderer/src/components/feature-tips/BotsTipGroupVisual.tsx | M | net + historical | no-id | - | 10 | none
src/renderer/src/components/feature-tips/BotsTipItemsVisual.tsx | M | net + historical | no-id | - | 4 | RED 1
src/renderer/src/components/feature-tips/BotsTipMascots.tsx | M | net + historical | no-id | - | 6 | none
src/renderer/src/components/feature-tips/BotsTipSlackVisual.tsx | M | net + historical | no-id | - | 9 | RED 1
src/renderer/src/components/feature-tips/bots-tip-demo.ts | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/feature-tips/bots-tip-pieces.tsx | M | net + historical | no-id | bots | 2 | none
src/renderer/src/components/feature-tips/bots-tip-timeline.ts | M | net + historical | no-id | bots | 1 | none
src/renderer/src/components/feature-tips/bots-tip.css | M | net + historical | no-id | bots | 17 | none
src/renderer/src/components/fork-assistant/AssistantActivitySection.tsx | A | net + historical | A32 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantAlwaysAllow.tsx | A | net + historical | no-id, A33 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantAsksSection.tsx | A | net + historical | no-id, A20, A19 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantLearnThis.tsx | A | net + historical | no-id, A50 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantLimits.tsx | A | net + historical | no-id, A43, A40 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantNameTag.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantProviderCheck.tsx | A | net + historical | A35, A34 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantReachNote.tsx | A | net + historical | A33, A07 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantRoutines.tsx | A | net + historical | no-id, A48, A47 | fork-module | - | none
src/renderer/src/components/fork-assistant/AssistantSettingsSection.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-assistant/BotSettingsDeleteButton.tsx | A | net + historical | A07 | fork-module | - | none
src/renderer/src/components/fork-assistant/assistant-sidebar-order.ts | A | net + historical | A10 | fork-module | - | none
src/renderer/src/components/fork-assistant/use-is-assistant.ts | A | net + historical | A07 | fork-module | - | none
src/renderer/src/components/fork-bots/BotChatProjectMenuItems.tsx | A | net + historical | B02 | fork-module | - | none
src/renderer/src/components/fork-bots/ChatConditionBadge.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ChatSessionActionsMenu.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/FinalizeChatMenuItem.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBesideAgentPanel.tsx | A | net + historical | B50 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBesideChatFrame.tsx | A | net + historical | B50 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBotAgentSettings.tsx | A | net + historical | B43, B36, B34, B33 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBotChoiceSelect.tsx | A | net + historical | B27 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBotMemorySharing.tsx | A | net + historical | A36, B43, B44 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBotPlugins.tsx | A | net + historical | B38, B37, B36 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBotProjectsGroup.tsx | A | net + historical | B27, B24 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkBotSkillSwitches.tsx | A | net + historical | B34 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkChatComposerContext.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ForkChatRowMenuItems.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ForkContinueWithModel.fixture.tsx | A | net + historical | B49, B48 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkContinueWithModel.tsx | A | net + historical | no-id, B49, B48 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkDefaultComputerSetting.tsx | A | net + historical | B20 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkHandoffBotDialog.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ForkHierarchyTree.tsx | A | net + historical | B27 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkModelSwitchDivider.tsx | A | net + historical | no-id, B48 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectAssignedBots.tsx | A | net + historical | no-id, B22 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectBotsSection.tsx | A | net + historical | B47, B27, B23, B22, B21 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectChatsVirtualRow.tsx | A | net + historical | no-id, B31, B03 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectHierarchy.tsx | A | net + historical | B27 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectInstructions.tsx | A | net + historical | B33, B23 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectJoinChatCard.tsx | A | net + historical | no-id, B26 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectMemoryShortcut.tsx | A | net + historical | B47 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectRoomLine.tsx | A | net + historical | B31 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkProjectRoomMembersNote.tsx | A | net + historical | B31 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkSavedTextEditor.tsx | A | net + historical | B33 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkShowBesideChat.tsx | A | net + historical | B50 | fork-module | - | none
src/renderer/src/components/fork-bots/ForkSwitchModelDialog.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ProjectUnreadBubble.tsx | A | net + historical | B12 | fork-module | - | none
src/renderer/src/components/fork-bots/UnreadCountBubble.tsx | A | net + historical | B11 | fork-module | - | none
src/renderer/src/components/fork-bots/UnreadThreadDot.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/WorkerChatNote.tsx | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/bot-chat-project-drop.ts | A | net + historical | B04 | fork-module, bots | - | none
src/renderer/src/components/fork-bots/fork-beside-chat-store.ts | A | net + historical | B50 | fork-module | - | none
src/renderer/src/components/fork-bots/fork-chat-nl-dispatch.test.ts | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/fork-chat-nl-dispatch.ts | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/fork-chat-open-ask.ts | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/fork-chat-status-prompt.ts | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/fork-hand-off-policy.ts | A | net + historical | B06 | fork-module | - | none
src/renderer/src/components/fork-bots/fork-project-chats-row.ts | A | net + historical | B31, B04, B03 | fork-module | - | none
src/renderer/src/components/fork-bots/show-agent-beside-chat.ts | A | net + historical | B50 | fork-module | - | none
src/renderer/src/components/fork-bots/start-bot-row-chat.ts | A | net + historical | no-id, A10, B18 | fork-module | - | none
src/renderer/src/components/fork-bots/use-bot-chat-projects.ts | A | net + historical | B02 | fork-module | - | none
src/renderer/src/components/fork-bots/use-bot-fold-defaults.ts | A | net + historical | B09 | fork-module | - | none
src/renderer/src/components/fork-bots/use-bot-unread-chat-count.ts | A | net + historical | no-id, B11, B12 | fork-module | - | none
src/renderer/src/components/fork-bots/use-finish-chat-action.ts | A | net + historical | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/use-fork-bots-settings.ts | A | net + historical | no-id, A10, B27, B20 | fork-module | - | none
src/renderer/src/components/fork-bots/use-fork-computers.ts | A | net + historical | B20 | fork-module | - | none
src/renderer/src/components/fork-bots/use-fork-project-rooms.ts | A | net + historical | B31 | fork-module | - | none
src/renderer/src/components/fork-pairing/PhonePairedThroughNote.tsx | A | net + historical | A03, A02 | fork-module | - | none
src/renderer/src/components/fork-pairing/YourDeviceSwitch.tsx | A | net + historical | A03 | fork-module | - | none
src/renderer/src/components/icons/HangerIcon.tsx | D | net + historical | no-id | - | - | none
src/renderer/src/components/icons/OrcaPixelMarkIcon.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/integrations/source-control/token-source-control-integration-cards.tsx | M | net + historical | no-id | - | 4 | RED 3
src/renderer/src/components/mobile/MobileHeroPairedDevices.tsx | M | net + historical | A02 | - | 2 | none
src/renderer/src/components/mobile/paired-mobile-devices.ts | M | net + historical | A03, A02 | - | 2 | none
src/renderer/src/components/mobile/slides/HomeSlide.tsx | M | net + historical | no-id | - | 3 | none
src/renderer/src/components/native-chat/NativeChatBotCardSurface.tsx | M | net + historical | B26 | - | 2 | RED 1
src/renderer/src/components/native-chat/NativeChatBotCreateOfferCard.fixture.tsx | M | net + historical | no-id | - | 5 | RED 3
src/renderer/src/components/native-chat/NativeChatBotCreateOfferCard.tsx | M | net + historical | no-id | - | 4 | RED 5
src/renderer/src/components/native-chat/NativeChatBotCreatedRow.tsx | M | net + historical | B48 | - | 2 | RED 1
src/renderer/src/components/native-chat/NativeChatOfferActions.tsx | M | net + historical | no-id | - | 7 | RED 1
src/renderer/src/components/native-chat/NativeChatResolvedView.tsx | M | net + historical | no-id | - | 4 | RED 2
src/renderer/src/components/native-chat/NativeChatStructuredSession.tsx | M | net + historical | no-id | - | 5 | RED 17, YELLOW 8
src/renderer/src/components/native-chat/appearance/native-chat-appearance-style.ts | M | net + historical | no-id | - | 3 | RED 3, YELLOW 4
src/renderer/src/components/native-chat/appearance/native-chat-appearance.css | M | net + historical | no-id | - | 1 | RED 2, YELLOW 2
src/renderer/src/components/native-chat/bot-items/NativeChatBotItemNeedsYouCards.tsx | A | net + historical | no-id | bots | - | none
src/renderer/src/components/native-chat/bot-items/NativeChatBotItemNoteRow.tsx | M | net + historical | no-id | bots | 5 | RED 4, YELLOW 2
src/renderer/src/components/native-chat/composer/controls/NativeChatComposerActions.tsx | M | net + historical | no-id | - | 3 | RED 6
src/renderer/src/components/native-chat/composer/controls/NativeChatComposerDetails.tsx | M | net + historical | no-id | - | 4 | RED 1
src/renderer/src/components/native-chat/composer/controls/NativeChatComposerWorkspace.tsx | M | net + historical | no-id | - | 6 | RED 2
src/renderer/src/components/native-chat/composer/controls/native-chat-composer-workspace.ts | M | net + historical | no-id | - | 4 | RED 2
src/renderer/src/components/native-chat/composer/editor/NativeChatComposerField.tsx | M | net + historical | no-id | - | 4 | RED 5, YELLOW 4
src/renderer/src/components/native-chat/composer/editor/NativeChatSuggestedReplyHint.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/composer/editor/use-native-chat-suggested-reply.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/composer/submit/native-chat-composer-send-state.ts | M | net + historical | no-id | - | 4 | RED 3, YELLOW 1
src/renderer/src/components/native-chat/composer/submit/native-chat-structured-user-action.ts | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/native-chat/composer/submit/use-native-chat-structured-composer-send.ts | M | net + historical | no-id | - | 2 | RED 6, YELLOW 1
src/renderer/src/components/native-chat/composer/submit/use-native-chat-structured-composer-transport.ts | M | net + historical | no-id | - | 3 | RED 4, YELLOW 1
src/renderer/src/components/native-chat/conversation/projection/use-fork-chat-earlier.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/conversation/slots/native-chat-quiet-turn-rows.ts | M | net + historical | no-id | - | 1 | RED 2
src/renderer/src/components/native-chat/conversation/slots/native-chat-transcript-slots.ts | M | net + historical | no-id | - | 1 | RED 3
src/renderer/src/components/native-chat/conversation/turns/NativeChatWorkingStatus.tsx | M | net + historical | no-id | - | 1 | RED 1, YELLOW 1
src/renderer/src/components/native-chat/drafts/native-chat-composer-draft-store.ts | M | net + historical | no-id | - | 3 | RED 2, YELLOW 2
src/renderer/src/components/native-chat/host-access/use-native-chat-provisional-launch.ts | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/native-chat/messages/actions/NativeChatRetryAction.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/messages/actions/NativeChatRewindAction.tsx | M | net + historical | no-id | - | 6 | RED 1
src/renderer/src/components/native-chat/messages/actions/NativeChatRowActionsProvider.tsx | M | net + historical | no-id | - | 4 | none
src/renderer/src/components/native-chat/messages/actions/use-native-chat-message-chain.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/messages/actions/use-native-chat-message-redo.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/messages/actions/use-native-chat-rewind.ts | M | net + historical | no-id | - | 4 | RED 1, YELLOW 1
src/renderer/src/components/native-chat/messages/rows/NativeChatAgentMessageCard.fixture.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx | M | net + historical | no-id | - | 2 | RED 5, YELLOW 1
src/renderer/src/components/native-chat/messages/rows/NativeChatQuietAnswerRow.fixture.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/native-chat/messages/rows/NativeChatTranscriptRow.tsx | M | net + historical | no-id | - | 2 | RED 7, YELLOW 2
src/renderer/src/components/native-chat/native-chat-composer-field-props.ts | M | net + historical | no-id | - | 2 | RED 4
src/renderer/src/components/native-chat/paired-server-asks/NativeChatPairedServerAskStack.fixture.tsx | M | net + historical | no-id | - | 1 | RED 1
src/renderer/src/components/native-chat/pane/actions/NativeChatContextMenuItems.tsx | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/native-chat/pane/actions/use-native-chat-hand-off.tsx | M | net + historical | B06 | - | 2 | YELLOW 1
src/renderer/src/components/native-chat/pane/actions/use-structured-chat-open-ask.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/native-chat/pane/actions/use-structured-native-chat-submit-reveal.ts | M | net + historical | no-id | - | 5 | RED 1
src/renderer/src/components/native-chat/pane/dock/NativeChatStructuredDockFooter.tsx | M | net + historical | no-id | - | 4 | RED 3
src/renderer/src/components/native-chat/pane/routing/NativeChatSurfaceHost.tsx | M | net + historical | no-id | - | 2 | RED 4, YELLOW 1
src/renderer/src/components/native-chat/pane/routing/StructuredAgentSessionPaneOverlayLayer.tsx | M | net + historical | B50 | - | 2 | RED 3, YELLOW 1
src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickers.tsx | M | net + historical | no-id | - | 4 | RED 4, YELLOW 9
src/renderer/src/components/native-chat/session/structured/read/structured-agent-session-read-transport-asks.test.ts | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/native-chat/session/structured/read/structured-agent-session-read-transport.ts | M | net + historical | no-id | - | 6 | none
src/renderer/src/components/native-chat/session/structured/use-structured-agent-session.ts | M | net + historical | no-id | - | 1 | RED 10, YELLOW 5
src/renderer/src/components/native-chat/subagents/use-structured-native-chat-subagents.performance.test.tsx | M | net + historical | no-id | - | 2 | none
src/renderer/src/components/native-chat/subagents/use-structured-native-chat-subagents.tsx | M | net + historical | no-id | - | 8 | RED 3
src/renderer/src/components/native-chat/tools/tasks/dock/WorkerDockFailureStrip.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/native-chat/usage/NativeChatUsageLimitActions.tsx | M | net + historical | B48 | - | 5 | RED 4, YELLOW 2
src/renderer/src/components/native-chat/usage/NativeChatUsageLimitCard.tsx | M | net only (merge resolution) | - | - | 1 | RED 3
src/renderer/src/components/native-chat/usage/native-chat-usage-limit-actions-context.ts | M | net only (merge resolution) | - | - | 1 | RED 3
src/renderer/src/components/native-chat/use-native-chat-structured-session-controller.ts | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/native-chat/viewport/rail/NativeChatRailMessagePanel.tsx | M | net + historical | no-id | - | 2 | YELLOW 1
src/renderer/src/components/native-chat/viewport/virtualization/native-chat-row-height-estimate.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 2
src/renderer/src/components/onboarding/landing/landing-layout.tsx | M | net + historical | no-id | - | 2 | none
src/renderer/src/components/onboarding/use-onboarding-flow.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 1
src/renderer/src/components/plugins/list/PluginsSettingsSection.tsx | M | net + historical | no-id | - | 1 | YELLOW 1
src/renderer/src/components/plugins/presentation/plugin-status-presentation.ts | M | net + historical | no-id | - | 2 | none
src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultVirtualRow.tsx | M | net + historical | B06 | - | 2 | RED 1
src/renderer/src/components/right-sidebar/file-explorer/content-search/SearchResultsPane.tsx | M | net + historical | no-id | - | 1 | RED 1
src/renderer/src/components/right-sidebar/hosted-review/provider-actions/hosted-review-sign-in-copy.test.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/right-sidebar/hosted-review/provider-actions/hosted-review-sign-in-copy.ts | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/right-sidebar/source-control/commit/bulk-execution-state.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/right-sidebar/source-control/commit/use-bulk-actions.test.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/right-sidebar/source-control/commit/use-bulk-actions.ts | M | net + historical | no-id | - | 17 | none
src/renderer/src/components/right-sidebar/source-control/commit/use-discard-confirmation.ts | M | net + historical | no-id | - | 9 | RED 1
src/renderer/src/components/right-sidebar/source-control/listing/use-file-listing.ts | M | net + historical | no-id | - | 2 | none
src/renderer/src/components/right-sidebar/source-control/panel/use-panel-model.ts | M | net + historical | no-id | - | 3 | RED 2
src/renderer/src/components/right-sidebar/source-control/review/create-pr-intent-run-snapshot.ts | M | net + historical | no-id | - | 7 | none
src/renderer/src/components/right-sidebar/source-control/review/use-create-pr-intent-flows.ts | M | net + historical | no-id | - | 4 | none
src/renderer/src/components/right-sidebar/source-control/review/use-create-pr-intent-run.ts | M | net + historical | no-id | - | 8 | RED 1
src/renderer/src/components/settings/accounts/accounts-claude-search.ts | M | net + historical | no-id | - | 1 | RED 3
src/renderer/src/components/settings/accounts/providers/AntigravityAccountsSection.tsx | M | net + historical | no-id | - | 2 | RED 8, YELLOW 1
src/renderer/src/components/settings/accounts/providers/AntigravityUsageSetting.tsx | D | net + historical | no-id | - | - | RED 1
src/renderer/src/components/settings/accounts/running-session-switch-setting.tsx | M | net + historical | no-id | - | 2 | RED 3
src/renderer/src/components/settings/appearance/AppearanceInterfaceSection.tsx | M | net + historical | no-id | - | 2 | RED 1, YELLOW 2
src/renderer/src/components/settings/appearance/AppearancePane.tsx | M | net + historical | no-id | - | 2 | RED 3, YELLOW 1
src/renderer/src/components/settings/appearance/AppearanceStatusBarToggles.tsx | M | net + historical | no-id | - | 8 | RED 3
src/renderer/src/components/settings/appearance/AppearanceWindowSidebarSection.tsx | M | net + historical | no-id | - | 1 | RED 4, YELLOW 1
src/renderer/src/components/settings/appearance/UiDensitySetting.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/settings/appearance/appearance-search.ts | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/components/settings/appearance/appearance-status-bar-antigravity-toggle-search.ts | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/components/settings/appearance/appearance-status-bar-dsh-toggle-search.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/settings/appearance/appearance-status-bar-search.ts | M | net + historical | no-id | - | 2 | RED 3
src/renderer/src/components/settings/appearance/appearance-ui-density-search.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/settings/appearance/chat/AppearanceChatSection.tsx | M | net + historical | no-id | - | 2 | RED 1, YELLOW 1
src/renderer/src/components/settings/appearance/chat/chat-appearance-search.ts | M | net + historical | no-id | - | 2 | RED 1, YELLOW 1
src/renderer/src/components/settings/bots/BotsSettingsPane.tsx | M | net + historical | B20 | bots | 2 | RED 4
src/renderer/src/components/settings/bots/bot-picture-setting-choices.ts | M | net + historical | no-id | bots | 5 | none
src/renderer/src/components/settings/bots/use-bot-picture-look.ts | M | net + historical | no-id | bots | 5 | none
src/renderer/src/components/settings/bots/use-bot-picture-setting.test.ts | M | net + historical | no-id | bots | 4 | none
src/renderer/src/components/settings/bots/use-bot-picture-setting.ts | M | net + historical | no-id | bots | 10 | RED 1
src/renderer/src/components/settings/chat/ChatSettingsSection.tsx | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/components/settings/chat/ChatSuggestedRepliesSetting.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/settings/chat/chat-suggested-replies-search.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/settings/mobile/pairing/MobilePairedDevicesSection.tsx | M | net + historical | A03, A02 | - | 2 | none
src/renderer/src/components/settings/navigation/settings-navigation-interface-sections.ts | M | net + historical | no-id | - | 2 | RED 2, YELLOW 3
src/renderer/src/components/settings/page/orca-logo-settings-icon.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/settings/page/settings-project-section-renderer.tsx | M | net + historical | B21 | - | 2 | RED 3, YELLOW 3
src/renderer/src/components/settings/runtime-environments/pairing/RuntimeAccessGrantList.tsx | M | net + historical | A03 | - | 4 | none
src/renderer/src/components/settings/runtime-environments/pairing/RuntimePairingUrlGenerator.tsx | M | net + historical | A03 | - | 1 | RED 1
src/renderer/src/components/sidebar/RevealCurrent.fixture.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/sidebar/SidebarBotsSplit.fixture.tsx | M | net + historical | no-id | - | 2 | RED 2, YELLOW 1
src/renderer/src/components/sidebar/SidebarBotsSplit.tsx | M | net + historical | no-id | - | 2 | RED 3
src/renderer/src/components/sidebar/SidebarSectionHeader.tsx | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/sidebar/chrome/HelpMenuItems.tsx | M | net + historical | no-id | - | 1 | RED 1
src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeAgentRowChatMenu.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuPopup.tsx | M | net + historical | no-id, B50, B05 | - | 9 | RED 5
src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuView.tsx | M | net + historical | no-id | - | 4 | RED 1
src/renderer/src/components/sidebar/workspace-actions/context-menu/worktree-context-menu-policy.ts | M | net + historical | no-id | - | 1 | YELLOW 1
src/renderer/src/components/sidebar/workspace-card/activity/WorktreeCardAgents.tsx | M | net + historical | no-id | - | 1 | RED 1, YELLOW 1
src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agent-row.tsx | M | net + historical | no-id | - | 7 | RED 4
src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agents.tsx | M | net + historical | no-id | - | 2 | none
src/renderer/src/components/sidebar/workspace-card/identity/WorktreeLineageToggle.tsx | M | net + historical | no-id | - | 4 | RED 2, YELLOW 1
src/renderer/src/components/sidebar/workspace-card/slots/WorktreeCardSlot.tsx | M | net + historical | no-id | - | 5 | RED 2
src/renderer/src/components/sidebar/workspace-card/surface/WorktreeCardStatusSlot.tsx | M | net + historical | no-id, B13 | - | 2 | RED 2, YELLOW 1
src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-agent-row-menu.test.tsx | M | net + historical | no-id | - | 1 | RED 1, YELLOW 1
src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-surface.tsx | M | net + historical | no-id | - | 1 | RED 1
src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-title-status.tsx | M | net + historical | no-id | - | 5 | RED 4
src/renderer/src/components/sidebar/workspace-card/template/default-workspace-card.json | M | net + historical | no-id | - | 2 | RED 1, YELLOW 3
src/renderer/src/components/sidebar/worktree-list/drag/groups.ts | M | net + historical | B03 | - | 1 | RED 3
src/renderer/src/components/sidebar/worktree-list/drag/worktree-drag-units.ts | M | net + historical | B03 | - | 2 | RED 3, YELLOW 1
src/renderer/src/components/sidebar/worktree-list/drag/worktree-sidebar-drop-preview.ts | M | net + historical | no-id | - | 6 | none
src/renderer/src/components/sidebar/worktree-list/listing/lineage-row-projection.ts | M | net + historical | no-id | - | 5 | RED 2
src/renderer/src/components/sidebar/worktree-list/listing/render-row.ts | M | net + historical | B03 | - | 1 | none
src/renderer/src/components/sidebar/worktree-list/listing/use-main-list-model.ts | M | net + historical | B03 | - | 3 | RED 1
src/renderer/src/components/sidebar/worktree-list/listing/use-section-rows.ts | M | net + historical | B03 | - | 3 | RED 4, YELLOW 1
src/renderer/src/components/sidebar/worktree-list/parity/sidebar-list-golden-serialize.test-fixture.ts | M | net + historical | B03 | - | 1 | none
src/renderer/src/components/sidebar/worktree-list/parity/sidebar-list-parity.test-fixture.ts | M | net + historical | B03 | - | 2 | none
src/renderer/src/components/sidebar/worktree-list/rows/ProjectTree.fixture.tsx | A | net + historical | no-id | - | - | none
src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx | M | net + historical | no-id, B12 | - | 2 | RED 4, YELLOW 4
src/renderer/src/components/sidebar/worktree-list/rows/indentation.ts | M | net + historical | no-id | - | 2 | RED 2
src/renderer/src/components/sidebar/worktree-list/rows/lineage-guides-fixture-preview.tsx | M | net + historical | no-id | - | 6 | RED 1
src/renderer/src/components/sidebar/worktree-list/rows/virtual-row-dispatch.tsx | M | net + historical | B03 | - | 2 | RED 3
src/renderer/src/components/sidebar/worktree-list/viewport/use-row-geometry.ts | M | net + historical | no-id | - | 2 | YELLOW 1
src/renderer/src/components/sidebar/worktree-list/viewport/use-virtualizer.ts | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/components/sidebar/worktree-list/viewport/virtual-rows.ts | M | net + historical | no-id, B31, B03 | - | 6 | RED 1
src/renderer/src/components/stats/share-card-utils.tsx | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/status-bar/StatusBarSurface.tsx | M | net + historical | no-id | - | 2 | RED 4
src/renderer/src/components/status-bar/StatusBarUsageArea.tsx | M | net + historical | no-id | - | 8 | RED 4, YELLOW 2
src/renderer/src/components/status-bar/accounts/AntigravityChatSwitcherMenu.tsx | M | net + historical | no-id | - | 4 | RED 3
src/renderer/src/components/status-bar/accounts/AntigravitySwitcherMenu.fixture.tsx | A | net + historical | no-id | - | - | RED 2
src/renderer/src/components/status-bar/accounts/AntigravitySwitcherMenu.tsx | A | net + historical | no-id | - | - | RED 8
src/renderer/src/components/status-bar/composition/StatusBarVisibilityMenu.tsx | M | net + historical | no-id | - | 8 | RED 7
src/renderer/src/components/status-bar/composition/status-bar-provider-visibility.test.ts | M | net + historical | no-id | - | 4 | RED 4
src/renderer/src/components/status-bar/composition/status-bar-provider-visibility.ts | M | net + historical | no-id | - | 8 | RED 7
src/renderer/src/components/status-bar/composition/use-status-bar-controller.ts | M | net + historical | no-id | - | 19 | RED 11, YELLOW 1
src/renderer/src/components/status-bar/usage/AntigravityUsageDisclaimerDialog.tsx | D | net + historical | no-id | - | - | RED 1
src/renderer/src/components/status-bar/usage/AntigravityUsageMenu.tsx | D | net + historical | no-id | - | - | RED 1
src/renderer/src/components/status-bar/usage/AntigravityUsageNoticeRow.fixture.tsx | D | net + historical | no-id | - | - | RED 1
src/renderer/src/components/status-bar/usage/AntigravityUsageNoticeRow.tsx | D | net + historical | no-id | - | - | RED 2
src/renderer/src/components/status-bar/usage/StatusBarProviderSegment.tsx | M | net + historical | no-id | - | 8 | RED 7, YELLOW 4
src/renderer/src/components/status-bar/usage/UsageErrorAlert.tsx | M | net + historical | no-id | - | 2 | RED 2
src/renderer/src/components/status-bar/usage/UsageRosterPanel.tsx | M | net + historical | no-id | - | 8 | RED 10, YELLOW 2
src/renderer/src/components/status-bar/usage/owner-usage-rate-limits.ts | M | net + historical | no-id | - | 4 | RED 8, YELLOW 1
src/renderer/src/components/status-bar/usage/provider-extra-usage-section.tsx | M | net + historical | no-id | - | 1 | RED 1
src/renderer/src/components/status-bar/usage/provider-usage-panel.tsx | M | net + historical | no-id | - | 4 | RED 9, YELLOW 3
src/renderer/src/components/status-bar/usage/usage-provider-settings-target.ts | M | net + historical | no-id | - | 1 | RED 3
src/renderer/src/components/task-page/Frame.tsx | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-handler.ts | M | net + historical | no-id | - | 3 | RED 1
src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-shell.test.ts | A | net + historical | no-id | - | - | none
src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-shell.ts | M | net + historical | no-id | - | 5 | none
src/renderer/src/components/terminal-pane/input/file-drop/terminal-native-file-drop.ts | M | net + historical | no-id | - | 7 | RED 1
src/renderer/src/components/terminal-pane/provider-notices/agent-presence/agent-terminal-presence.test.ts | M | net + historical | no-id | - | 1 | none
src/renderer/src/components/terminal-pane/session-continuation/terminal-agent-session-continuation.ts | M | net + historical | B06 | - | 2 | RED 1
src/renderer/src/components/ui/button.tsx | M | net + historical | no-id | - | 1 | RED 3, YELLOW 7
src/renderer/src/hooks/theme/use-ui-density.ts | A | net + historical | no-id | - | - | none
src/renderer/src/i18n/en-runtime-required.json | M | net + historical | no-id, A33 | i18n-catalog | 2 | RED 47, YELLOW 70
src/renderer/src/i18n/fork-en.json | A | net + historical | no-id, A50, A48, A47, A43, A40, A36, A35, A34, A33, A32, A20, A19, A03, A07, A02, A01, B02, B43, B50, B49, B48, B47, B44, B38, B37, B36, B34, B33, B31, B27, B26, B24, B23, B22, B21, B20, B11, B03, B01, F01 | fork-module, i18n-catalog | - | none
src/renderer/src/i18n/i18n.ts | M | net + historical | F01 | i18n-catalog | 2 | none
src/renderer/src/i18n/locales/de.json | M | net + historical | no-id | i18n-catalog | 15 | RED 75, YELLOW 211
src/renderer/src/i18n/locales/en.json | M | net + historical | no-id | i18n-catalog | 18 | RED 174, YELLOW 309
src/renderer/src/i18n/locales/es.json | M | net + historical | no-id | i18n-catalog | 15 | RED 74, YELLOW 217
src/renderer/src/i18n/locales/fr.json | M | net + historical | no-id | i18n-catalog | 15 | RED 75, YELLOW 212
src/renderer/src/i18n/locales/ja.json | M | net + historical | no-id | i18n-catalog | 15 | RED 74, YELLOW 220
src/renderer/src/i18n/locales/ko.json | M | net + historical | no-id | i18n-catalog | 15 | RED 74, YELLOW 240
src/renderer/src/i18n/locales/pt.json | M | net + historical | no-id | i18n-catalog | 15 | RED 74, YELLOW 209
src/renderer/src/i18n/locales/ru.json | M | net + historical | no-id | i18n-catalog | 15 | RED 72, YELLOW 192
src/renderer/src/i18n/locales/tr.json | M | net + historical | no-id | i18n-catalog | 15 | RED 74, YELLOW 210
src/renderer/src/i18n/locales/zh-Hant.json | M | net + historical | no-id | i18n-catalog | 15 | RED 85, YELLOW 207
src/renderer/src/i18n/locales/zh.json | M | net + historical | no-id | i18n-catalog | 15 | RED 75, YELLOW 206
src/renderer/src/lib/agent-session/hibernation/agent-hibernation-pane-eligibility.ts | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/lib/agent-session/launch/structured-agent-session-launch-message.ts | M | net + historical | no-id | - | 2 | none
src/renderer/src/lib/bot-host-per-bot-read.ts | M | net + historical | B12 | bots | 2 | RED 2
src/renderer/src/lib/bot-hosts.ts | M | net + historical | no-id | bots | 2 | none
src/renderer/src/lib/provider-accounts/account-switch-copy.ts | M | net + historical | no-id | - | 2 | RED 2, YELLOW 1
src/renderer/src/lib/provider-accounts/account-switch-prompt.ts | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/lib/provider-accounts/account-switch-toasts.ts | M | net + historical | no-id | - | 1 | RED 1
src/renderer/src/lib/provider-accounts/antigravity-account-switch-sessions.test.ts | M | net + historical | no-id | - | 14 | RED 2
src/renderer/src/lib/provider-accounts/antigravity-account-switch-sessions.ts | M | net + historical | no-id | - | 7 | RED 4
src/renderer/src/lib/provider-accounts/claude-account-switch-sessions.ts | M | net + historical | no-id | - | 8 | RED 1
src/renderer/src/lib/source-control/remote/bitbucket-connect-error-copy.ts | M | net + historical | no-id | - | 1 | none
src/renderer/src/popout.tsx | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/runtime/agent-orchestration/worker-auto-close.ts | M | net + historical | no-id | - | 4 | RED 1
src/renderer/src/space.tsx | M | net + historical | no-id | - | 2 | RED 1
src/renderer/src/web/main.tsx | M | net + historical | no-id | - | 4 | RED 1, YELLOW 1
src/renderer/src/web/preload-api/host-capabilities/web-mobile-api.ts | M | net + historical | A03 | - | 1 | RED 2, YELLOW 1
src/renderer/src/web/preload-api/preferences/web-preference-normalization.ts | M | net + historical | no-id | - | 2 | RED 1, YELLOW 2
src/renderer/src/web/preload-api/preferences/web-preferences-store.ts | M | net + historical | no-id | - | 4 | RED 1, YELLOW 1
src/renderer/src/web/preload-api/preferences/web-settings-api.ts | M | net + historical | no-id | - | 1 | RED 1, YELLOW 2
src/renderer/src/web/preload-api/preferences/web-suggested-reply-settings.ts | A | net + historical | no-id | - | - | none
src/renderer/web-index.html | M | net + historical | no-id | - | 1 | RED 1
src/shared/agent-session/agent-session-wire.ts | M | net + historical | no-id | - | 1 | RED 6, YELLOW 6
src/shared/agent-session/capabilities/agent-session-runtime-capabilities.ts | M | net + historical | no-id | - | 2 | RED 6, YELLOW 6
src/shared/agent-session/conversation-context/agent-session-continuation.ts | M | net + historical | no-id | - | 2 | RED 1, YELLOW 2
src/shared/agent-session/lifecycle/launch/agent-session-caller-env.ts | M | net + historical | B14 | - | 2 | RED 1, YELLOW 1
src/shared/agent-session/lifecycle/rewind/agent-session-rewind-request.ts | M | net + historical | no-id | - | 6 | RED 2, YELLOW 2
src/shared/agent-session/lifecycle/rewind/agent-session-rewind.ts | M | net + historical | no-id | - | 2 | RED 1, YELLOW 1
src/shared/agent-session/requests/structured-agent-session-latest-request.ts | M | net + historical | no-id | - | 4 | RED 2, YELLOW 3
src/shared/agent-session/view/live-read/structured-agent-session-live-read.ts | M | net + historical | no-id | - | 1 | RED 2, YELLOW 2
src/shared/agent-session/view/live-read/structured-agent-session-subscribe-asks.ts | M | net + historical | no-id | - | 9 | none
src/shared/agent-session/view/structured-agent-session-status-block.ts | M | net + historical | B26 | - | 3 | RED 5, YELLOW 4
src/shared/agent-status/presentation/agent-list-status.ts | M | net + historical | no-id | - | 2 | none
src/shared/agent-usage/display/usage-provider-windows.ts | M | net + historical | no-id | - | 3 | RED 5, YELLOW 1
src/shared/agent-usage/rate-limits/rate-limit-state-factory.ts | M | net + historical | no-id | - | 3 | RED 4
src/shared/agent-usage/rate-limits/rate-limit-types.ts | M | net + historical | no-id | - | 6 | RED 16
src/shared/ai-vault/resume/ai-vault-resume-command.test.ts | A | net + historical | no-id | - | - | RED 1
src/shared/ai-vault/resume/ai-vault-resume-command.ts | M | net + historical | no-id | - | 7 | RED 3
src/shared/app-lifecycle/appearance/ui-density.ts | A | net + historical | no-id | - | - | none
src/shared/app-lifecycle/identity/app-icon.ts | M | net + historical | no-id | - | 1 | none
src/shared/bitbucket/bitbucket-credentials.ts | M | net + historical | no-id | - | 1 | none
src/shared/bot-avatar.ts | M | net + historical | no-id | bots | 8 | none
src/shared/bot-mascots/A1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/A1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/A1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/B1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/B1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/B1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/D1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/D1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/D1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/E1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/E1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/E1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F01-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F01.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F02-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F02.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F03-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F03.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F04-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F04.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F05-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F05.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F06-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F06.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F07-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F07.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F08-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F08.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F09-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F09.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F10-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F10.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F11-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F11.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F12-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F12.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F13-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F13.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F14-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F14.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F15-rim.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/F15.webp | A | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/G1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/G1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/G1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/H1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/H1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/H1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/H2-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/H2.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/H2.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/I1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/I1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/I1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/J1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/J1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/J1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/K2-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/K2.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/K2.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/L2-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/L2.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/L2.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/M1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/M1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/M1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/N1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/N1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/N1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/O1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/O1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/O1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/P3-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/P3.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/P3.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/Q1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/Q1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/Q1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/R3-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/R3.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/R3.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/S2-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/S2.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/S2.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/T1-rim.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/T1.svg | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/T1.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/artist.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/artist.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/detective.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/detective.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/hard-hat.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/hard-hat.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/artist.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/artist.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/detective.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/detective.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/hard-hat.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/hard-hat.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/night-shift.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/night-shift.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/party.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/party.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/reviewer.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/reviewer.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/scientist.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/scientist.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/security.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/security.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/tie.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/large/tie.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/night-shift.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/night-shift.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/party.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/party.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/reviewer.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/reviewer.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/scientist.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/scientist.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/security.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/security.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/artist.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/detective.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/hard-hat.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/night-shift.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/party.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/reviewer.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/scientist.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/security.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/small/tie.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/tie.json | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-mascots/outfits/tie.webp | D | net + historical | no-id | bot-assets, bots | - | none
src/shared/bot-runtime-capabilities.ts | M | net + historical | no-id | bots | 2 | RED 6, YELLOW 4
src/shared/bots/bot-avatar-color.ts | M | net + historical | no-id | bots | 3 | none
src/shared/bots/bot-avatar-outfit-art.test.ts | D | net + historical | no-id | bots | - | none
src/shared/bots/bot-avatar-outfit.ts | M | net + historical | no-id | bots | 3 | none
src/shared/bots/bot-chat-tree-model.ts | M | net + historical | B17 | bots | 2 | RED 2
src/shared/bots/bot-chat-tree.ts | M | net + historical | B17 | bots | 2 | RED 3
src/shared/bots/bot-item-ask-advice.test.ts | M | net + historical | no-id | bots | 2 | YELLOW 1
src/shared/bots/bot-item-ask-advice.ts | M | net + historical | no-id | bots | 5 | YELLOW 1
src/shared/bots/bot-item-needs-you-card.test.ts | A | net + historical | no-id | bots | - | none
src/shared/bots/bot-item-needs-you-card.ts | A | net + historical | no-id | bots | - | none
src/shared/bots/bot-item-note-runs.ts | M | net + historical | no-id | bots | 2 | RED 2
src/shared/bots/bot-item-note.ts | M | net + historical | no-id | bots | 4 | RED 1
src/shared/bots/bot-item-pending-comments.ts | M | net + historical | no-id | bots | 2 | RED 3, YELLOW 1
src/shared/bots/bot-item-question-answers.ts | M | net + historical | no-id | bots | 1 | none
src/shared/bots/bot-legacy-mascot-migration.test.ts | A | net + historical | no-id | bots | - | none
src/shared/bots/bot-package.test.ts | M | net + historical | no-id | bots | 3 | none
src/shared/bots/bot-package.ts | M | net + historical | no-id | bots | 2 | RED 1
src/shared/bots/bot-proposal.ts | M | net + historical | no-id | bots | 3 | RED 1, YELLOW 2
src/shared/bots/bot-record-schemas.ts | M | net + historical | no-id | bots | 3 | RED 13, YELLOW 5
src/shared/bots/bot-retired-agent-migration.test.ts | M | net + historical | no-id | bots | 1 | RED 1
src/shared/bots/bot-sidebar-chat-groups.ts | M | net + historical | B17, B08 | bots | 5 | RED 4
src/shared/bots/bot-sidebar-older-chats-claims.test.ts | M | net + historical | B08 | bots | 2 | RED 2
src/shared/bots/bot-sidebar-older-chats.ts | M | net + historical | B08 | bots | 5 | none
src/shared/bots/bot-sidebar-tree.test.ts | M | net only (merge resolution) | - | bots | 4 | RED 3
src/shared/bots/bot-slack-icon.ts | M | net + historical | no-id | bots | 10 | none
src/shared/bots/bot-stored-outfit.test.ts | M | net + historical | no-id | bots | 1 | YELLOW 1
src/shared/bots/bot-template-catalog/coding.ts | M | net + historical | no-id | bots | 6 | none
src/shared/bots/bot-template-catalog/ops-personal.ts | M | net + historical | no-id | bots | 6 | none
src/shared/bots/bot-template-catalog/planning.ts | M | net + historical | no-id | bots | 4 | none
src/shared/bots/bot-template-catalog/releases.ts | M | net + historical | no-id | bots | 4 | none
src/shared/bots/bot-template-catalog/support.ts | M | net + historical | no-id | bots | 4 | none
src/shared/connector-bot-slack-contract.ts | M | net + historical | no-id | - | 2 | none
src/shared/fork-assistant/assistant-asks.ts | A | net + historical | no-id, A40, A34, A33, A32, A20, A19 | fork-module | - | none
src/shared/fork-assistant/assistant-propose-params.ts | A | net + historical | A52, A25 | fork-module | - | none
src/shared/fork-assistant/assistant-settings-params.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/bot-chat-project-types.ts | A | net + historical | B12, B02 | fork-module, bots | - | none
src/shared/fork-bots/chat-child-work.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/chat-condition-status.test.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/chat-condition-status.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/chat-nl-commands.test.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/chat-nl-commands.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/chat-usage-summary.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-bots-settings-params.ts | A | net + historical | B47, B46, B44, B43, B37, B36, B34, B33, B27, B24, B23, B22, B21, B20 | fork-module | - | none
src/shared/fork-bots/fork-bots-settings-types.ts | A | net + historical | no-id, A07, B44, B43, B37, B36, B34, B33, B27, B23, B22, B21, B20 | fork-module | - | none
src/shared/fork-bots/fork-caller-token-env.ts | A | net + historical | B14 | fork-module | - | none
src/shared/fork-bots/fork-chat-actions.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-chat-earlier-params.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-chat-earlier.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-chat-redo.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-chat-seed.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-continue-with-model.ts | A | net + historical | no-id, B49, B48 | fork-module | - | none
src/shared/fork-bots/fork-file-chat-types.ts | A | net + historical | B26, B25 | fork-module | - | none
src/shared/fork-bots/fork-finish-chat.test.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-gated-methods.test.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-gated-methods.ts | A | net + historical | no-id, A07, A12, B29, B42, B15, B48, B47, B46, B44, B43, B40, B39, B37, B36, B34, B33, B27, B26, B25, B24, B23, B22, B21, B20, B16 | fork-module | - | none
src/shared/fork-bots/fork-hierarchy.test.ts | A | net + historical | no-id | fork-module | - | none
src/shared/fork-bots/fork-hierarchy.ts | A | net + historical | no-id, B27 | fork-module | - | none
src/shared/fork-bots/fork-memory-sharing-plan.ts | A | net + historical | B47, B43 | fork-module | - | none
src/shared/fork-bots/fork-memory-sharing-types.ts | A | net + historical | B40 | fork-module | - | none
src/shared/fork-bots/fork-model-switch.ts | A | net + historical | B48 | fork-module | - | none
src/shared/fork-bots/fork-project-chats-row-type.ts | A | net + historical | B31, B03 | fork-module | - | none
src/shared/fork-bots/fork-project-computer.ts | A | net + historical | B21 | fork-module | - | none
src/shared/fork-bots/fork-project-join-card.ts | A | net + historical | B26 | fork-module | - | none
src/shared/fork-bots/fork-project-room-types.ts | A | net + historical | B31 | fork-module | - | none
src/shared/fork-pairing/phone-paired-through.ts | A | net + historical | A02 | fork-module | - | none
src/shared/fork-pairing/your-device.ts | A | net + historical | A03 | fork-module | - | none
src/shared/native-chat/bot-cards/native-chat-bot-card-fields.ts | M | net + historical | B26 | bots | 2 | RED 1
src/shared/native-chat/bot-cards/native-chat-bot-card-kind.ts | M | net + historical | B26 | bots | 1 | RED 2
src/shared/native-chat/input/composer/native-chat-suggested-reply-prefill.ts | A | net + historical | no-id | - | - | none
src/shared/native-chat/input/queued-messages/queued-message-edit.ts | M | net + historical | no-id | - | 2 | YELLOW 1
src/shared/native-chat/settings/native-chat-suggested-replies.ts | A | net + historical | no-id | - | - | none
src/shared/native-chat/took-over-notice.ts | M | net + historical | no-id, B48 | - | 5 | none
src/shared/native-chat/transcript/turns/native-chat-bot-intro-turn.ts | A | net + historical | no-id | - | - | none
src/shared/native-chat/transcript/turns/native-chat-rewind-eligibility.ts | M | net + historical | no-id | - | 1 | none
src/shared/orca-profiles/persisted-ui-state-types.ts | M | net + historical | no-id | - | 3 | RED 13, YELLOW 3
src/shared/orchestration/workers/worker-auto-close.ts | M | net + historical | no-id | - | 2 | RED 1
src/shared/plugins/languages/protected-copy-keys.json | M | net + historical | no-id | - | 1 | RED 28, YELLOW 45
src/shared/plugins/plugin-enabled-status.ts | A | net + historical | no-id | - | - | none
src/shared/remote-runtime/ephemeral-vm-recipes/ephemeral-vm-recipe-process.test.ts | A | net + historical | no-id | - | - | none
src/shared/remote-runtime/ephemeral-vm-recipes/ephemeral-vm-recipe-process.ts | M | net + historical | no-id | - | 1 | none
src/shared/remote-runtime/host-catalog/runtime-access-grants.ts | M | net + historical | A03 | - | 1 | none
src/shared/remote-runtime/rpc/runtime-rpc-envelope.ts | M | net + historical | A07 | - | 1 | RED 3
src/shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts.ts | M | net + historical | no-id | - | 3 | RED 1
src/shared/rpc-contract/artifacts/artifacts-params.ts | M | net + historical | no-id | - | 1 | none
src/shared/rpc-contract/bot-avatar-params.ts | M | net + historical | no-id | bots | 4 | none
src/shared/rpc-contract/bots-lifecycle-params.ts | M | net + historical | no-id | bots | 4 | RED 7, YELLOW 1
src/shared/rpc-contract/client-ui/client-settings-params.ts | M | net + historical | no-id | - | 1 | RED 7, YELLOW 1
src/shared/rpc-contract/client-ui/client-ui-params.ts | M | net + historical | no-id | - | 2 | RED 9, YELLOW 2
src/shared/rpc-contract/client-ui/client-ui-status-bar-params.ts | M | net + historical | no-id | - | 2 | RED 4
src/shared/rpc-contract/rpc-params-catalog.generated.ts | M | net + historical | no-id, A52, A25, B49, B48, B47, B46, B44, B43, B37, B36, B34, B33, B27, B26, B25, B24, B23, B22, B21, B20, B11 | - | 6 | RED 34, YELLOW 33
src/shared/rpc-contract/structured-agent-session/structured-agent-session-subscribe-params.ts | M | net + historical | no-id | - | 1 | none
src/shared/settings/default-global-settings.ts | M | net + historical | no-id | - | 1 | RED 9, YELLOW 8
src/shared/settings/global-settings-base.ts | M | net + historical | no-id | - | 4 | RED 14, YELLOW 14
src/shared/settings/global-settings-types.ts | M | net + historical | no-id | - | 1 | RED 4, YELLOW 7
src/shared/settings/host-owned-settings.ts | M | net + historical | no-id | - | 3 | RED 16, YELLOW 3
src/shared/shell/command-resolution/posix-command-path-lookup.test.ts | A | net + historical | no-id | - | - | RED 1
src/shared/shell/command-resolution/posix-command-path-lookup.ts | M | net + historical | no-id | - | 4 | RED 1
src/shared/shell/launch/shell-path-quoting.test.ts | A | net + historical | no-id | - | - | none
src/shared/shell/launch/shell-path-quoting.ts | M | net + historical | no-id | - | 5 | RED 1
src/shared/shell/launch/windows-cmd-runner-delayed-launch.ts | M | net + historical | no-id | - | 1 | none
src/shared/sidebar-list/hosts/host-section-rows.ts | M | net + historical | B03 | - | 1 | RED 3, YELLOW 1
src/shared/sidebar-list/row-types.ts | M | net + historical | B03 | - | 2 | RED 3
src/shared/status-bar/status-bar-defaults.ts | M | net + historical | no-id | - | 4 | RED 4
src/shared/status-bar/status-bar-usage-format.ts | M | net + historical | no-id | - | 1 | RED 3
src/shared/terminal/input/image-path-paste.ts | M | net + historical | no-id | - | 6 | none
src/shared/text-generation/text-task-prompt-openings.ts | M | net + historical | no-id | - | 2 | none
src/shared/ui-chrome/ui-chrome-types.ts | M | net + historical | no-id | - | 1 | RED 4
src/shared/worktree/catalog/runtime-worktree-contracts.ts | M | net + historical | no-id | - | 1 | YELLOW 1
src/shared/wsl-move/wsl-move-ui-dispositions.ts | M | net + historical | no-id | - | 2 | RED 13, YELLOW 2
tests/e2e/golden-journeys/golden-fresh-profile-terminal.spec.ts | M | net + historical | no-id | - | 6 | RED 1, YELLOW 1
tests/e2e/workspaces/sidebar/card-title-rename.spec.ts | M | net + historical | no-id | - | 2 | YELLOW 1
tests/tools/benchmarks/startup-budget-check.mjs | A | net + historical | P3 | - | - | none
tests/tools/benchmarks/startup-budget.json | A | net + historical | P3 | - | - | none
tests/tools/benchmarks/startup-time-bench.mjs | M | net + historical | P3 | - | 2 | none
tests/tools/benchmarks/terminal-main-parse-bench.mjs | A | net + historical | P1 | - | - | none
mobile/src/agents/AgentRowFinishPill.tsx | none | historical only | no-id | - | - | none
mobile/src/bots/items/MobileBotItemNeedsYouAnswers.tsx | none | historical only | no-id | bots | - | none
mobile/src/fork-bots/MobileChatFinishPill.tsx | none | historical only | no-id | fork-module | - | none
mobile/src/fork-bots/use-finalize-chat-sheet.tsx | none | historical only | no-id | fork-module | - | none
mobile/src/home/menu/home-page-rail.tsx | none | historical only | no-id | - | - | none
mobile/src/home/tabs/MobileHomeUsageMeter.tsx | none | historical only | no-id | - | - | RED 1
mobile/src/session/native-chat/composer/commands/MobileNativeChatContextUsage.tsx | none | historical only | no-id | - | - | none
mobile/src/session/native-chat/transcript/messages/MobileNativeChatBotItemNeedsYouCards.tsx | none | historical only | no-id | - | - | none
resources/bot-avatars/assistant-orca.png | none | historical only | no-id | bot-assets, bots | - | none
src/main/fork-assistant/assistant-ask-schedule.test.ts | none | historical only | no-id | fork-module | - | none
src/main/fork-pairing/your-phone-ipc.ts | none | historical only | A03 | fork-module | - | none
src/main/fork-pairing/your-phone-marks.ts | none | historical only | A03 | fork-module | - | none
src/main/runtime/rpc/methods/orchestration/worker/worker-control.ts | none | historical only | A08 | - | - | RED 1
src/main/runtime/rpc/methods/terminal/terminal-query-methods.ts | none | historical only | A08 | - | - | RED 4
src/main/startup/main-process-ready-foundation.ts | none | historical only | F03 | - | - | RED 2, YELLOW 2
src/renderer/src/components/fork-bots/ChatFinalizeContextMenu.tsx | none | historical only | no-id | fork-module | - | none
src/renderer/src/components/fork-bots/ChatFinishPill.tsx | none | historical only | no-id | fork-module | - | none
src/renderer/src/components/fork-pairing/YourPhoneSwitch.tsx | none | historical only | A03 | fork-module | - | none
src/renderer/src/components/native-chat/usage/NativeChatUsageLimitRow.tsx | none | historical only | B48 | - | - | none
src/shared/fork-pairing/your-phone.ts | none | historical only | A03 | fork-module | - | none
```

## Supplement: fork main 80b58af

Added at CP0012. The map above stays as computed at the frozen base `50ddd4a950e2`. Fork main has since moved to snapshot F `80b58afa95881d278fe5e4e3a6e9b078b50ef50d`, which has 13 commits over that base (11 non-merge, item 61) and 42 paths (32 modified, 10 added).

- **Four fork feature groups**:
  - compatibility avatar projection for older phones (`bots.list` takes `BotList` params; `bot-mascot-upload-projection.ts`);
  - phone WebView edits observed on the bot lists (`bridged-bot-edits.ts`, `observeReply` in the bridge host);
  - the assistant's automatic F16 mascot migration, which respects owner pictures (`BotController.update(..., { automatic })`);
  - mobile list pictures drawn from each row's own host and fresh reads (host-bot-store, host-bots-read, home-bots-query, Recents rows).
- **Overlaps with this sync**:
  - The first generated overlap is row 31, CP0013 (`rpc-params-catalog.generated.ts`). The hunks are not adjacent, so regenerate the file; never hand-merge it.
  - The first hand-written overlap is row 249, CP0188.
  - No CP0012 path is among the 42.
- **Rule**: carry this supplement into the reviews of the affected rows, and recheck the tier and the hunks against F before each hand-written overlap.
- **Known later work**:
  - an upstream `share: SHARE_SCOPED` line lands next to F's `bots.list` params change;
  - the desktop `bots.list` callers pass no mascot list, which is correct only if they never connect as `mobile`;
  - F's 11 commits carry no item ID.
- **Reconciliation**: an ancestry-preserving merge before publication. See the release prerequisite in the [ledger](ledger.md#release-guard).
- **Evidence**: Opus triage `ctx_48516296933f` (`C:/Users/justi/orca/logs/upstream-sync-20261213/fork-main-80b58af-supplemental/report.md`, which holds the 42-path table); Fable gate `ctx_f6555af350ce`.
