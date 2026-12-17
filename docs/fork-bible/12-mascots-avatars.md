# 12. Mascots and avatars: fuzzy sea creatures, Willy's picture, host-drawn Slack icons

> Note: the commits listed in each section are the authoritative source, and the faithful cherry-pick replay (entry
> doc section 2.1-2.2) is the proven rebuild path. The How text is a guide to what the commits do, not a substitute.

Orca Blue replaces stock Orca's 20 selectable bot mascots (ids `A1`..`T1`, SVG + WebP + rims, plus the outfit
overlays) with 16 new ones: 15 "fuzzy sea creatures" `F01`-`F15` and `F16` "Fuzzy Orca" (Willy). Every legacy id a
saved bot, share, proposal or older client can carry is read as a fixed stand-in, so no bot loses its picture.
Outfits are retired (no art, no controls), but a stored outfit is still read and kept. Each mascot defaults to its
own tile colour (swatch). Slack icons for mascots are drawn on the host (main process / orcad) from shipped 512 px
PNG art instead of in a renderer window. Phone apps built before the F-series are shown each mascot as an upload of
its drawn tile. Willy (the fork assistant) moves to `mascot:F16` as its default picture, with a guard that never
overwrites an owner's choice. A set of mobile fixes makes list pictures (Recents, Bots, agent and group rows) follow
the newest bot record, and the mobile picker lays out four or eight mascots a row.

All commits are dated 2026-12-13. Replay order: 0f42e26b049 -> d0f7aac79d9 -> 31097d1ea13 -> 449edb0ab6c ->
c8370feaa2f -> 7cb164c5c17 -> af224dde013, with the mobile fixes after 449edb0ab6c.

## 12.1 Willy's FAS-03 avatar (intermediate default)

**What**: The assistant's bundled default picture became the FAS-03 PNG (`resources/bot-avatars/willy-fas-03.png`,
1,189,226 bytes), replacing `resources/bot-avatars/assistant-orca.png` (Orca's blue mark, 4,803 bytes, added by fork
commit `bd69405c8c3`). This is now only a historical default: 12.5 moves Willy to `mascot:F16`, but the PNG and its
identity are kept so older installs can be recognised and migrated.

**Why**: Reason not recorded (commit body is the subject only).

**How**:

- `src/shared/bot-avatar.ts`: `WILLY_DEFAULT_AVATAR_VERSION = '10ed1efd17bc91c8'`, the SHA-256 prefix of the bundled
  PNG, using the same identity as a saved upload (`uploadAvatar(version)` -> `upload:<version>`).
- `src/main/fork-assistant/assistant-create.ts` calls `giveAssistantDefaultPicture(host, store, bot)` (file
  `assistant-default-picture.ts`); `assistant-startup.ts` runs it for an existing assistant.
- `src/renderer/src/components/bots/bot-avatar-image.ts` and `BotAvatar.tsx` know the bundled version.
- `src/main/runtime/orchestration/federation/peer-mail/peer-mail-sender-snapshot.ts` imports
  `WILLY_DEFAULT_AVATAR_VERSION` so a peer-mail sender snapshot treats the bundled picture specially.
- Source art: not in repo; how the FAS-03 image was produced is not recorded.

Per-commit notes:

- `0f42e26b049`: adds `willy-fas-03.png`, deletes `assistant-orca.png`, sets `WILLY_DEFAULT_AVATAR_VERSION` and makes the assistant's create and startup paths give that bundled upload as Willy's default picture.

**Tests**: `src/main/fork-assistant/assistant-default-picture.test.ts`,
`src/main/bots/bot-controller-avatar-revision.test.ts`, `src/main/fork-assistant/assistant-settings-guard.test.ts`.

**Commits**: `0f42e26b049`. Superseded as the default by `c8370feaa2f` (12.5).

**Removals / upstream behaviour altered**: Deleted fork asset `resources/bot-avatars/assistant-orca.png`.

**Gotchas**: Keep `willy-fas-03.png` and `WILLY_DEFAULT_AVATAR_VERSION`; the F16 migration matches against them.

## 12.2 Replace the selectable mascots with F01-F15 (fuzzy sea creatures)

**What**: The picker, carousel, New bot dialog, templates, feature tips, sharing, group faces and phone screens offer
15 new mascots. Each is a transparent portrait drawn over the bot's tile colour, with a light rim layer drawn only on
dark tiles. Old ids still render (as their stand-ins). Outfits disappear from the UI and the capability list.
Slack gets only drawn icons for mascots (the cloud knows only the old art).

**Why**: Commit body: the 20 old mascots "give way to F01-F15"; "Every stored, shared, proposed or sent legacy id
reads as a fixed stand-in, so saved bots keep a picture. Outfits are retired ... a stored outfit is still read and
kept. Slack gets only drawn icons, as the cloud knows only the old art." Why the art set itself was changed: Reason
not recorded.

**How**:

- Ids: `src/shared/bot-avatar.ts` `BOT_MASCOT_IDS = ['F01'..'F16']` (F16 from 12.4), type `BotMascotId`. Ids are
  never renamed because bots store them (`mascot:<id>`).
- Legacy map: private `LEGACY_BOT_MASCOTS` in the same file, chosen "by likeness and never changed":

  | Old | New | Old | New | Old | New | Old | New |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | A1  | F14 | F1  | F12 | J1  | F04 | O1  | F01 |
  | B1  | F15 | G1  | F02 | K2  | F01 | P3  | F05 |
  | D1  | F07 | H1  | F06 | L2  | F09 | Q1  | F03 |
  | E1  | F05 | H2  | F10 | M1  | F11 | R3  | F06 |
  |     |     | I1  | F08 | N1  | F03 | S2  | F14 |
  |     |     |     |     |     |     | T1  | F13 |

  Behaviour rules (all in `src/shared/bot-avatar.ts` at `main`):
  - Avatar string shapes: `mascot:<id>`, `upload:<version>`, or any other non-empty string = emoji; null = initial.
  - `botMascotIdFrom(value)`: `isBotMascotId(value)` ? value : `LEGACY_BOT_MASCOTS.get(value) ?? null`.
  - `parseBotAvatar(value)`: null/empty -> null; `mascot:` prefix -> `{kind:'mascot', id}` via `botMascotIdFrom`, or
    null for an id this build does not know (shows the initial, so a newer Orca's id never crashes an older one);
    `upload:` prefix -> `{kind:'upload', version}` (null if version empty); else `{kind:'emoji', emoji}`.
  - `normalizeBotAvatar(value)`: only touches `mascot:` values; replaces a legacy id with `mascot:<stand-in>`; an
    unknown id is returned unchanged (kept, not dropped).
  - `randomMascotAvatar(current, random = Math.random)`: picks from `BOT_MASCOT_IDS` minus the currently shown
    mascot, index `min(pool.length - 1, floor(random() * pool.length))`, falling back to `F01`.
  - `isSettableBotAvatar(value)`: a client may set null or any parseable non-upload value; uploads only by sending
    the image. `normalizeBotAvatar` is called from `src/shared/bots/bot-record-schemas.ts` (stored records),
    `src/shared/rpc-contract/bot-avatar-params.ts` (sent avatars) and `src/main/bots/bot-avatar-revision.ts`; share,
    package and proposal readers (`bot-package.ts`, `bot-proposal.ts`, mobile `bot-share-review-avatar.ts`,
    `bot-share-receive-operations.ts`) were also changed in this commit and read ids through `parseBotAvatar`.

- Outfits: `src/shared/bots/bot-avatar-outfit.ts` keeps only parsing ("still read and kept with the bot, never
  drawn"): `BotStoredOutfitSchema` accepts any id matching `/^[a-z0-9-]{1,40}$/` so a load and save round-trips it; outfit art, controls and the outfit capability are removed. `bot-avatar-revision.ts` still counts an
  outfit write as a picture write.
- Renderer art: `src/renderer/src/components/bots/bot-mascots.ts` `BOT_MASCOT_URLS`, `BOT_MASCOT_RIM_URLS`
  (`Record<BotMascotId, string>`), type `BotMascotPicture`. `BotAvatar.tsx`, `BotPictureLook.tsx`,
  `BotPicturePicker.tsx`, `BotPictureCarousel.tsx`, `BotPictureButton.tsx`, `NewBotPictureButton.tsx`,
  `use-new-bot-picture.ts`, `bot-picture-ops.ts`, `bot-picture-face-order.ts`, `use-bot-chat-identity.ts`,
  `BotItemRowFace.tsx`, `BotTemplateMascot.tsx`, feature-tip visuals (`BotsTipMascots.tsx`, `bots-tip-demo.ts`,
  etc.) all switch to the new ids. Template catalog entries (`src/shared/bots/bot-template-catalog/*.ts`) name F ids.
- Mobile art: `mobile/src/bots/mobile-bot-mascot-assets.ts` `mobileBotMascotAsset(id)`,
  `mobileBotMascotRimAsset(id)` (static `require` per id).
- Phone web bundle check: `config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs` renames
  `outfitSheetsOnDemand` to `mascotPicturesOnDemand`, now scanning `mobile/assets/bot-mascots/*.webp` and failing if
  any picture is inlined instead of shipped as its own on-demand file.
- Slack: `src/main/connector-cloud/bot-avatar-sync.ts` and `bot-slack-icon-store.ts` stop sending mascot ids; a
  mascot goes only as a drawn PNG upload (finished by 12.3).
- Assets added (binary; listed by name):

  | Location                     | Files                                                       | Format                                        |
  | ---------------------------- | ----------------------------------------------------------- | --------------------------------------------- |
  | `src/shared/bot-mascots/`    | `F01.webp`..`F15.webp`, `F01-rim.webp`..`F15-rim.webp` (30) | 512 px portrait, 256 px rim (per commit body) |
  | `mobile/assets/bot-mascots/` | same 30 names                                               | 256 px portrait and rim                       |

  How the art was produced: Reason not recorded; source art not in repo.

**Tests**: `src/shared/bots/bot-legacy-mascot-migration.test.ts` (new), `mobile/src/bots/phone-bot-legacy-mascot.test.ts`
(renamed from an outfit test), `src/shared/bots/bot-package.test.ts`, `bot-stored-outfit.test.ts`,
`bot-retired-agent-migration.test.ts`, `mobile/src/bots/sharing/bot-share-review-avatar.test.ts`,
`src/main/connector-cloud/bot-avatar-sync.test.ts` and `.performance.test.ts`, `bot-slack-icon-shown*.test.ts`,
`src/main/bots/sharing/bot-package-archive.test.ts`, `bot-share-create-look.test.ts`,
`src/renderer/src/components/bots/use-new-bot-picture.test.ts`, `settings/bots/use-bot-picture-setting.test.ts`.

Per-commit notes:

- `d0f7aac79d9`: replaces the 20 stock mascots and the outfit art with F01-F15, adds `LEGACY_BOT_MASCOTS` and `normalizeBotAvatar`, removes outfit controls, and stops sending mascot ids to Slack.
- `bd0d7b597b5`: fixes `use-mobile-native-chat-quiet-answers.test.tsx`, which still named the retired `A1` mascot and so broke the `mobile/tsconfig.test.json` typecheck; it now names a current mascot.

**Commits**: `d0f7aac79d9`, `bd0d7b597b5` (test fix after it).

**Removals / upstream behaviour altered** (all of these existed in upstream `e3dcf67900e`):

- 146 files deleted across area 12. Art: `src/shared/bot-mascots/{A1,B1,D1,E1,F1,G1,H1,H2,I1,J1,K2,L2,M1,N1,O1,P3,Q1,R3,S2,T1}`
  each as `.svg`, `.webp`, `-rim.webp` (60 files); `mobile/assets/bot-mascots/<same 20>.webp` (20);
  `src/renderer/src/assets/bot-mascot-cutouts/A1-cut.webp`, `E1-cut.webp`; outfit sheets
  `src/shared/bot-mascots/outfits/{artist,detective,hard-hat,night-shift,party,reviewer,scientist,security,tie}`
  as `.json` + `.webp`, plus `large/` (`.json` + `.webp`) and `small/` (`.webp`) variants (45 files).
- Code: `bot-mascot-look.ts` (+test), `bot-outfit-art.ts` (+test), `BotMascotBitmapTile.tsx`,
  `BotAvatarOutfits.fixture.tsx`, `BotGroupTurn.outfit.test.tsx`, `BotPictureCarousel.test.tsx`,
  `BotPicturePicker.retired-mascot.test.tsx`, `src/renderer/src/components/icons/HangerIcon.tsx`,
  `mobile/src/bots/mobile-bot-outfit-assets.ts`, `src/shared/bots/bot-avatar-outfit-art.test.ts`.
- Outfit picking UI and capability removed; the stock mascot set is no longer selectable.

**Gotchas**: Upstream edits the mascot/picker files often; on rebase, any upstream code naming `A1`..`T1` must go
through `botMascotIdFrom`/`normalizeBotAvatar`. Never remove a legacy mapping entry. i18n: all 11 renderer and
11 mobile locale files change mascot names/labels.

## 12.3 Host-drawn Slack icons and per-mascot default swatches

**What**: A mascot with no chosen colour shows on its own manifest swatch everywhere (desktop, mobile, New bot
preview, Slack icon); saved colours are kept and the picker's first swatch picks the mascot's own colour. The host
draws each mascot's Slack icon itself, so the first Slack sync and a headless host (orcad) never wait for a window.

**Why**: Commit body: "so the first sync and a headless host never wait on a window; the renderer's drawing is
removed and older windows' calls still get answers."

**How**:

- `src/shared/bots/bot-avatar-color.ts`: `DEFAULT_BOT_AVATAR_COLOR = '#b3dbf4'`; `BOT_MASCOT_SWATCHES` (F01
  `#fef3c7`, F02 `#ffe4e6`, F03 `#dbeafe`, F04 `#fee2e2`, F05 `#f3e8d2`, F06 `#ede9fe`, F07 `#fce7f3`, F08 `#dcfce7`,
  F09 `#ffedd5`, F10 `#e2e8f0`, F11 `#f3e8ff`, F12 `#ccfbf1`, F13 `#e0e7ff`, F14 `#e2e8f0`, F15 `#fef3c7`, F16
  `#cfe8fa`); `botMascotTile(id, color)` = colour ?? swatch (a saved `avatarColor` always wins; null means the
  swatch). `BOT_AVATAR_COLORS` lists the picker swatches with `DEFAULT_BOT_AVATAR_COLOR` first.
  `isDarkBotAvatarColor(color)`: sRGB-linearise each `#rrggbb` channel (`c <= 0.04045 ? c/12.92 :
  ((c+0.055)/1.055)^2.4`), relative luminance `0.2126 r + 0.7152 g + 0.0722 b < 0.18` -> dark -> draw the rim.
- Look naming (`src/shared/bots/bot-slack-icon.ts`): `botSlackIconArt(bot)` returns null unless the avatar parses to
  a mascot; colour is used only if it matches `/^#[0-9a-f]{6}$/` (plain regex, not the schema, because it runs per bot
  on every avatar pass), else the swatch. `look = 'v3-<id>-<tile hex without #>'`, file `<look>.png`;
  `isBotSlackIconFile` matches `/^v\d+(?:-[A-Za-z0-9]+)+\.png$/`. Bump `SLACK_ICON_ART_VERSION` when art or drawing
  changes (v1, v2 named the retired looks), so stale files are never reused.
- `src/main/bots/bot-slack-icon-draw.ts`: `drawBotSlackIcon(mascot, tile, candidates?)` fills a 512x512 RGB canvas
  with the tile, alpha-composites `<id>-rim.png` (dark tiles only) then `<id>.png`, returns PNG bytes
  (`BOT_SLACK_ICON_SIZE = 512`, deterministic). Art directory search (`candidateArtDirs`): `process.resourcesPath/bot-slack-icons`,
  packaged app path `bot-slack-icons` (and stop there when packaged), else `<appPath>/resources/bot-slack-icons`
  then `<cwd>/resources/bot-slack-icons`. `artDir` probes `F01.png` in order, caches the hit per candidate list,
  skips only `ENOENT`/`ENOTDIR` (other errors throw) and throws "No mascot art for Slack icons in ..." if none.
  Drawing order: rim and portrait decoded in parallel (rim only when `isDarkBotAvatarColor(tile)`); each layer must
  be exactly 512x512; canvas filled with the tile RGB; rim then portrait composited with straight alpha
  `(src*a + dst*(255-a) + 127) / 255`, skipping `a = 0`; encoded with `encodeRgbPng`.
- `src/main/bots/bot-slack-icon-png.ts`: dependency-free `decodePng` (palette PNGs) and `encodeRgbPng`.
- `src/main/bots/bot-slack-icon-store.ts`, class `BotSlackIcons` (deps: `filesystem`, `root()`, `bot(id)` throwing
  for unknown, `enabled()`, `serialize(work)` = the bots write queue, optional `draw`); built by `botSlackIconsOf`.
  Files live in an app-owned folder `<root>/<sha256(botId) hex, first 32>/<look>.png`, never the bot's home.
  - `wanted(botId, look)` -> `{ wanted: false, current: enabled && bot's look === look }` (no window is asked).
  - `store(botId, look, png)` (older windows): false if disabled or look changed; throws `bot_avatar_invalid` unless
    `isWholeIcon` (512 avatar image, every chunk CRC-valid, IDAT inflates to exactly `height*(1+width*channels)`
    with filter bytes 0-4, nothing after IEND, palette PNGs refused); inside `serialize` re-checks, returns kept if
    already present, else writes and notifies `onStored` listeners.
  - `read(botId)`: `botSlackIconArt` null -> null; kept whole file for the look -> it; disabled -> null; else draws
    with `deps.draw ?? drawBotSlackIcon(mascot, tile)` outside the queue, then inside `serialize` returns null if
    disabled or the look changed, returns a raced file if one appeared, else writes and returns `{look, png}`
    (listeners are not told: the send that asked carries it).
  - `writeBotSlackIcon` deletes other `isBotSlackIconFile` names in the folder (best effort). `shown.json`
    (`{account, mascot}`) records what the cloud last took; `markShown` writes only on change; `forget` removes the
    folder.
- RPC kept for older windows: `bots.avatar.slackIcon.wanted` and `bots.avatar.slackIcon.upload`
  (`src/main/runtime/rpc/methods/bots.ts`).
- `src/shared/bots/bot-slack-icon.ts`: `SLACK_ICON_ART_VERSION = 'v3'`, `botSlackIconArt(bot)` ->
  `{ look, mascot, tile }`, `botSlackIconLook`, `botSlackIconFile`.
- `src/main/connector-cloud/bot-avatar-sync.ts`: a mascot is sent as the host's drawing, never as a mascot id.
- Packaging: `config/electron-builder.config.cjs` adds `botSlackIconArtResource` (`from: 'resources/bot-slack-icons'`,
  `to: 'bot-slack-icons'`) to `commonExtraResources` and excludes `!resources/bot-slack-icons/**` from the asar
  files list; `config/scripts/orcad-distribution/server-bundle/build-orcad.mjs` `cpSync`s the folder to
  `OUT_DIR/bot-slack-icons`; `config/scripts/workflow/source-routing/pr-package-test-paths.mjs` routes the new path.
- Contracts/comments updated: `src/shared/bot-runtime-capabilities.ts`, `src/shared/connector-bot-slack-contract.ts`,
  `cloud/packages/connector-contract/src/slack-bot-messages.ts`, `src/shared/rpc-contract/bots-lifecycle-params.ts`
  ("null puts back the mascot's own swatch").
- Renderer: `AppBackgroundServices.tsx` stops mounting the slack-icon hook; `BotPictureLook.tsx`, `NewBotDialog.tsx`,
  `use-new-bot-picture.ts`, `use-bot-picture-setting.ts`, `use-bot-picture-look.ts` use `botMascotTile`.
- Assets: `resources/bot-slack-icons/F01.png`..`F15.png` and `F01-rim.png`..`F15-rim.png` (30; F16 pair added in
  12.4), 512 px palette PNGs. Produced from the same mascot art; how: Reason not recorded.

**Tests**: `src/main/bots/bot-slack-icon-draw.test.ts`, `bot-slack-icon-store.test.ts`,
`src/main/connector-cloud/bot-avatar-sync.test.ts`.

Per-commit notes:

- `31097d1ea13`: moves Slack icon drawing to the host (`bot-slack-icon-draw.ts`, `bot-slack-icon-png.ts`), ships the 512 px PNG art in `resources/bot-slack-icons`, and makes each mascot default to its own swatch.
- `cec118f8070`: changes the draw test to scan its 262,144 alpha values in a loop, because spreading them into `Math.max` overflowed the stack under the direct Windows vitest runner.

**Commits**: `31097d1ea13`, `cec118f8070` (test fix).

**Removals / upstream behaviour altered**: Removed renderer drawing (upstream files):
`use-bot-slack-icons.ts` (+ `.test.ts`, `.performance.test.ts`), `bot-slack-icon-raster.ts`, `bot-slack-icon-rpc.ts`,
`BotSlackIcon.fixture.tsx`. Mascots default to their swatch instead of sky blue.

**Gotchas**: Art must be exactly 512x512 or `drawBotSlackIcon` throws. Forgetting the electron-builder or orcad entry
breaks icons only in packaged builds.

## 12.4 F16 Fuzzy Orca (Willy) as a selectable mascot

**What**: Adds a 16th mascot, F16, swatch `#cfe8fa`; the mobile picker shows four columns on a phone or eight on a
wide sheet.

**Why**: Commit body: lay out "so all 16 mascots fit neatly". Why Willy's mascot: Reason not recorded.

**How**: `'F16'` appended to `BOT_MASCOT_IDS`; entries in `BOT_MASCOT_SWATCHES`, `BOT_MASCOT_URLS`,
`BOT_MASCOT_RIM_URLS`, `mobileBotMascotAsset`/`mobileBotMascotRimAsset`; `cloud/packages/connector-contract/src/slack-bot-messages.ts`
comment. Assets: `src/shared/bot-mascots/F16.webp`, `F16-rim.webp`; `mobile/assets/bot-mascots/F16.webp`,
`F16-rim.webp`; `resources/bot-slack-icons/F16.png`, `F16-rim.png`. Mobile grid in
`mobile/src/bots/MobileBotIdentityPage.tsx` (`gridColumns(width)`).

Totals on `main`: 32 files each in `src/shared/bot-mascots/`, `resources/bot-slack-icons/`; 32 in
`mobile/assets/bot-mascots/`.

Per-commit notes:

- `449edb0ab6c`: appends F16 Fuzzy Orca to the mascot ids, swatches, desktop, mobile and Slack art maps, and makes the mobile picker grid four columns on a phone or eight on a wide sheet.

**Tests**: covered by the 12.2/12.3 tests (they iterate `BOT_MASCOT_IDS`).

**Commits**: `449edb0ab6c`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: Keep F16 last; ids are in carousel order.

## 12.5 Willy defaults to F16, with the owner-picture guard

**What**: A fresh assistant gets `mascot:F16`. An existing Willy still on an earlier default (Orca mark or FAS-03
upload, untouched by its owner) moves to F16 once. Owner choices, colours, outfits and later uploads stay. An
unreadable bot home is refused, not reset.

**Why**: Commit bodies of `c8370feaa2f` and `7cb164c5c17` (quoted in substance above): never overwrite an owner's
later FAS-03 upload, never restart a damaged home's history.

**How**: `src/main/fork-assistant/assistant-default-picture.ts`:

- `ASSISTANT_DEFAULT_AVATAR = mascotAvatar('F16')`; `ORCA_MARK_AVATAR = uploadAvatar('acb9f6c7f5a03548')`;
  `FAS03_AVATAR = uploadAvatar(WILLY_DEFAULT_AVATAR_VERSION)`.
- Receipt in the fork store: kind `assistant`, key `default-picture`, value `{ botId, avatar, givenAt }`. A receipt
  naming F16 means never again; an earlier build's receipt (no `avatar`) still allows one move.
- `untouched(bot)`: revision 0, no epoch, colour, outfit; avatar null or a mascot.
- `earlierDefault(bot)`: mark = `ORCA_MARK_AVATAR` at revision 1 anchored on a mascot (`generatedOverMascot`);
  FAS-03 = revision 1 anchored, or revision 2 with `generatedOverMascot === undefined`.
- `giveAssistantDefaultPicture(host, store, bot)` writes via `host.bots.update(id, edit, { automatic: true })`,
  re-checking avatar/revision/epoch inside the queue; else calls `generationRevision` and re-lists.
- `src/main/bots/bot-controller.ts` `BotController.update(botId, edit, options: { automatic?: boolean })`: an
  automatic avatar write skips `botForManualPicture` (so a damaged home is refused, not restarted).
- `assistant-startup.ts` invokes it for existing assistants.

**Tests**: `assistant-default-picture.test.ts`, `bot-controller-avatar-revision.test.ts`,
`assistant-settings-guard.test.ts`.

**Commits**: `c8370feaa2f`, `7cb164c5c17` (fixes the guard).

**Removals / upstream behaviour altered**: `BotController.update` signature gains an options argument.

**Gotchas**: Depends on 12.1's constants. Any new "default picture" must be added to `earlierDefault` in its exact
written shape, or owners' pictures get clobbered.

## 12.6 Mascots for older phone apps as tile uploads

**What**: A phone app built before the F series reads `mascot:F05` as unknown and draws the initial. The host now
lists each mascot such a phone cannot draw as an upload of its drawn tile and serves that upload on
`bots.avatar.read`. Current phones, served pages, desktops and the CLI still see the saved mascot; saved records and
edit replies never change.

**Why**: Commit `af224dde013` body (as above).

**How**:

- `src/shared/bot-avatar.ts` `botListParams()` -> `{ mascots: [...BOT_MASCOT_IDS] }`; current phone code sends it on
  `bots.list` (`mobile/src/bots/host-bots-read.ts`, `mobile/src/fork-bots/mobile-fork-chat-actions.ts`).
- `src/shared/rpc-contract/bot-avatar-params.ts`: `bots.list` param `mascots: z.array(z.string().max(16)).max(256).optional()`;
  `rpc-params-catalog.generated.ts` regenerated.
- `src/main/bots/bot-mascot-upload-projection.ts`: `botsListedTo(bots, clientKind, mascots)` (only for
  `clientKind === 'mobile'`), `botsForMascotReader` replaces a non-drawable mascot with `upload:<16-hex>` where the
  version hashes the tile PNG hash plus `avatarRevision` and epoch; LRU of 24 drawn tiles (`KEPT_TILES`);
  `readBotPictureFor` serves the tile PNG when a mobile client reads a mascot bot with no upload;
  `botMascotTilePng`.
- `src/main/runtime/rpc/methods/bots.ts`: `bots.list` returns `botsListedTo(...)`; `bots.avatar.read` uses
  `readBotPictureFor`.

Per-commit notes:

- `af224dde013`: adds `bot-mascot-upload-projection.ts` and the optional `mascots` param on `bots.list`, so phones built before the F series receive each mascot as a drawn tile upload.

**Tests**: `src/main/bots/bot-mascot-upload-projection.test.ts`.

**Commits**: `af224dde013`.

**Removals / upstream behaviour altered**: `bots.list` / `bots.avatar.read` results now depend on client kind.

**Gotchas**: Must ship after 12.3 (uses `drawBotSlackIcon`). A phone that sends `mascots: []` gets every mascot as an upload.

## 12.7 Mobile list-picture freshness

**What**: Recents, Bots, agent, search, New chat and group rows show a bot's newest picture and colour; Recents bot
tiles grow to 27pt; WebView-page edits redraw native rows.

**Why**: Commit bodies: Recents kept a stale read ("Foreman showed an initial while Settings showed its walrus");
relayed twins or same-id bots elsewhere replaced pictures; a WebView edit updated only the page's JS world and a
relayed server sends no bots notice.

**How**:

- `mobile/src/bots/host-bot-store.ts`: `newestListedBot(key, bot)`, `useNewestListedBot`, `hostBotsReadMark`,
  `publishHostBots`, `publishHostBot`, `useHostBotsListing`. Rows key by their own host (`hostBotsKey`,
  `pairedHostIdOfBotsKey` in `host-bots-read.ts`); a bots notice re-reads instead of joining an in-flight list; a
  read sent before an edit does not undo it.
- Consumers: `MobileHomeBotRow.tsx`, `MobileHomeRecentChats.tsx`, `MobileAgentListRows.tsx`,
  `MobileHomeMenuSearchResults.tsx`, `MobileNewChatPanel.tsx`, `MobileBotAvatar.tsx`, `home-bots-query.ts`,
  `menu-list-styles.ts` (27pt), Recents snapshot carries tile colour (`home-worktree-info.ts`,
  `home-host-worktree-fetch.ts`).
- Relayed chats (`4aad99d233f`): Recents and agent rows read a relayed server's bot from that server's list.
- WebView edits (`29a686ea7dd`): `mobile/src/bots/bridged-bot-edits.ts` `publishBridgedBotEdit` applies each forwarded
  `bots.update` / `bots.avatar.upload` reply (`BOT_EDITS`) to rows for that bot on the named paired computer and
  execution host; hooked in `mobile-web-shell/host-bridge/bridge-host.ts` and `bridge-host-requests.ts`.

Rule: `newestListedBot(key, bot)` returns the bot with the same id from the store entry for that host key, else the
row's own copy; `useNewestListedBot` subscribes through `useSyncExternalStore`. `hostBotsReadMark()` returns an
increasing sequence number so a list read started before an edit cannot overwrite the edit's newer record.

Per-commit notes:

- `5d11484d724`: Recents, Bots, agent, search and New chat rows take the newest record from the shared host bot store, Recents' snapshot carries the tile colour, and Recents bot tiles grow to 27pt.
- `96fb783d39d`: scopes each row's picture to its own host's list, makes a bots notice re-read rather than join an in-flight list, and stops an older read undoing an edit.
- `29a686ea7dd`: adds `bridged-bot-edits.ts` so the web shell applies forwarded `bots.update` and `bots.avatar.upload` replies to native rows for that bot and host.
- `c4f11fd705c`: types the `listed` helper in `newest-listed-bot.test.ts` as `{ avatar?, avatarColor? }` instead of `object`, naming exactly the fields the test sets.

**Tests**: `mobile/src/bots/newest-listed-bot.test.ts` (`c4f11fd705c` names its fields),
`mobile/src/mobile-web-shell/host-bridge/bridge-host-bot-edits.test.ts`.

**Commits**: `5d11484d724`, `96fb783d39d` (fixes host scoping and read ordering of the former), `4aad99d233f`,
`29a686ea7dd`, `c4f11fd705c`.

**Removals / upstream behaviour altered**: Rows no longer keep their own per-row bot read.

**Gotchas**: Key every lookup by host; a global id lookup reintroduces the relayed-twin bug.

## 12.8 Tablet drawer picker layout

**What**: Eight mascots a row in a tablet drawer; selection ring corners concentric with the picture.

**Why**: Commit body: "The drawer caps at 480pt, so the 560pt threshold was never met; 420 keeps tiles above a 44pt target."

**How**: `mobile/src/bots/MobileBotIdentityPage.tsx`: `WIDE_GRID = 420` used by `gridColumns(width)`; ring
`borderRadius: (props.size - 6) / 4 + 3`.

Per-commit notes:

- `311c1d713de`: lowers the picker's wide-grid threshold from 560 to 420pt so a 480pt tablet drawer shows eight mascots a row, and makes ring corners concentric.

**Tests**: None specific.

**Commits**: `311c1d713de`.

**Removals / upstream behaviour altered**: None.

**Gotchas**: None.

## Coverage

15 of 15 commits referenced; checked by script against the Appendix A rows for this section
(`check-prose-coverage.py`: none NOT-DESCRIBED for area 12).

## Unverified

- Pixel sizes of the WebP portraits/rims (512/256 desktop, 256 mobile) are from the `d0f7aac79d9` commit body, not
  measured.
- That share/package/proposal readers get legacy ids only via `parseBotAvatar` (not separately confirmed per file).
- Names of the individual sea creatures (only F16 "Fuzzy Orca" is named in commits) are not recorded.
