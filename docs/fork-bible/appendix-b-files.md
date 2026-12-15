# Appendix B: files changed versus upstream

Command: `git diff --name-status -M upstream/main...main` (merge base `e3dcf67900e`; 1,885 paths). Status: A added, M modified, D deleted, R renamed (old -> new). Sections are the areas whose commits touched the path; `17` means only merge resolutions or no area commit matched.

Total 1885 paths; 5 not matched to a non-merge commit (assigned to 17).

| Status | Path | Sections |
|---|---|---|
| A | `.gitleaksignore` | [15](15-build-ci-packaging-ratchets.md) |
| A | `cloud/apps/relay-ingress/src/proxy-upgrade-disconnect.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `cloud/apps/relay-ingress/src/proxy.ts` | [11](11-audit-and-security-fixes.md) |
| A | `cloud/apps/relay/src/connections/host-session-registry-basis-failure.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `cloud/apps/relay/src/connections/host-session-registry.ts` | [11](11-audit-and-security-fixes.md) |
| A | `cloud/apps/relay/src/relay-server-upgrade-url.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `cloud/apps/relay/src/relay-server.ts` | [11](11-audit-and-security-fixes.md) |
| M | `cloud/packages/connector-contract/src/slack-bot-messages.ts` | [12](12-mascots-avatars.md) |
| M | `cloud/pnpm-lock.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `cloud/pnpm-workspace.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `config/audit-tools/pnpm-lock.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `config/electron-builder.config.cjs` | [12](12-mascots-avatars.md) |
| M | `config/main-blocking-helper-baseline.txt` | [05](05-pairing-and-assistant-core.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md) |
| M | `config/main-blocking-sqlite-baseline.txt` | [11](11-audit-and-security-fixes.md) |
| M | `config/main-sync-fs-baseline.txt` | [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md) |
| A | `config/patches/node-gyp@12.4.0.patch` | [15](15-build-ci-packaging-ratchets.md) |
| R (config/patches/ws@8.22.0.patch -> ) | `config/patches/ws@8.23.1.patch` | [15](15-build-ci-packaging-ratchets.md) |
| M | `config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs` | [08](08-desktop-chat-ux.md) |
| M | `config/scripts/build/mobile-web-app/mobile-web-app-chunk-grouping.mjs` | [15](15-build-ci-packaging-ratchets.md) |
| M | `config/scripts/build/mobile-web-app/mobile-web-app-page-styles.mjs` | [08](08-desktop-chat-ux.md) |
| M | `config/scripts/build/mobile-web-app/mobile-web-page-routes.mjs` | [09](09-mobile-app.md) |
| M | `config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs` | [12](12-mascots-avatars.md), [13](13-needs-you-cards.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `config/scripts/diagnostics/runtime-watchers/watcher-backend-parity.mjs` | [15](15-build-ci-packaging-ratchets.md) |
| A | `config/scripts/git/fork-commit-ids/check-fork-commit-ids.mjs` | [01](01-foundation-fork-store.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `config/scripts/locale-catalog/locale-ko-key-overrides.json` | [11](11-audit-and-security-fixes.md) |
| A | `config/scripts/localization/catalog-validation/fork-english-catalog.mjs` | [01](01-foundation-fork-store.md) |
| M | `config/scripts/localization/catalog-validation/localization-surfaces.mjs` | [01](01-foundation-fork-store.md) |
| M | `config/scripts/localization/catalog-validation/verify-localization-catalog.mjs` | [01](01-foundation-fork-store.md) |
| M | `config/scripts/localization/source-extraction/verify-localization-extraction.mjs` | [01](01-foundation-fork-store.md) |
| M | `config/scripts/orcad-distribution/server-artifact/pack-orcad-server-artifact.mjs` | [15](15-build-ci-packaging-ratchets.md) |
| M | `config/scripts/orcad-distribution/server-bundle/build-orcad.mjs` | [12](12-mascots-avatars.md) |
| M | `config/scripts/workflow/source-routing/pr-package-test-paths.mjs` | [12](12-mascots-avatars.md) |
| M | `docs/site/content/docs/agents/antigravity-accounts.mdx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `docs/site/content/docs/agents/supported.mdx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `docs/site/content/docs/agents/usage-tracking.mdx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `docs/site/pnpm-lock.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `docs/site/pnpm-workspace.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `docs/site/public/docs/favicon.ico` | [15](15-build-ci-packaging-ratchets.md) |
| M | `docs/site/public/docs/logo.svg` | [15](15-build-ci-packaging-ratchets.md) |
| M | `docs/site/src/components/layout/DocsFooter.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `docs/site/src/components/layout/DocsHeader.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `docs/site/src/lib/docs-og-image.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/README.md` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/app.config.js` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/app.json` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/app/_layout.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/app/_layout.web.tsx` | [09](09-mobile-app.md) |
| A | `mobile/app/computer-plugins.tsx` | [09](09-mobile-app.md) |
| A | `mobile/app/computer-projects.tsx` | [09](09-mobile-app.md) |
| A | `mobile/app/computer-settings.tsx` | [09](09-mobile-app.md) |
| M | `mobile/app/h/[hostId]/pr/[worktreeId].tsx` | [09](09-mobile-app.md) |
| M | `mobile/app/h/[hostId]/session/[worktreeId].tsx` | [09](09-mobile-app.md) |
| M | `mobile/app/h/_layout.tsx` | [09](09-mobile-app.md) |
| A | `mobile/app/menu.tsx` | [09](09-mobile-app.md) |
| A | `mobile/app/usage.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/assets/adaptive-icon-monochrome.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/assets/adaptive-icon.png` | [15](15-build-ci-packaging-ratchets.md) |
| D | `mobile/assets/bot-mascots/A1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/B1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/D1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/E1.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F01-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F01.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F02-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F02.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F03-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F03.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F04-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F04.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F05-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F05.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F06-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F06.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F07-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F07.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F08-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F08.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F09-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F09.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/F1.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F10-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F10.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F11-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F11.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F12-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F12.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F13-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F13.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F14-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F14.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F15-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F15.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F16-rim.webp` | [12](12-mascots-avatars.md) |
| A | `mobile/assets/bot-mascots/F16.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/G1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/H1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/H2.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/I1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/J1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/K2.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/L2.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/M1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/N1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/O1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/P3.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/Q1.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/R3.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/S2.webp` | [12](12-mascots-avatars.md) |
| D | `mobile/assets/bot-mascots/T1.webp` | [12](12-mascots-avatars.md) |
| M | `mobile/assets/favicon.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/assets/icon.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/assets/notification-icon.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/assets/splash-icon.png` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/eas.json` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/modules/orca-reserved-regions/ios/OrcaReservedRegionsModule.swift` | [09](09-mobile-app.md) |
| M | `mobile/modules/orca-window-controls-inset/ios/OrcaWindowControlsInsetSubscriber.swift` | [09](09-mobile-app.md) |
| M | `mobile/package.json` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/packages/expo-two-way-audio/ios/AudioEngine.swift` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/patches/react-native-libsodium@1.7.0.patch` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/pnpm-lock.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/rpc-foundation/goldens/browser-pointer-click-fallback.json` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/accounts/MobileAccountsScreen.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/accounts/MobileManagedAccountSection.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/accounts/ProviderUsageWindows.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/accounts/accounts-snapshot-stream.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/accounts/accounts-snapshot.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/accounts/antigravity-account-section.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/accounts/provider-account-sections.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/accounts/usage/UsageBalanceLine.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/accounts/usage/usage-balance.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/accounts/usage/usage-selectors.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/accounts/usage/usage-window-rows.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/accounts/use-account-rename.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/agents/MobileAgentListRows.tsx` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/agents/agent-list-model.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/agents/agent-list-preferences.ts` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/agents/agent-list-rows.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/agents/agent-row-chat-condition.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/agents/presentation/ThreadLeadingMark.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/agents/use-agent-list-row-actions.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/app-update/app-store-update-source.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/app-update/app-update-runtime.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/automations/MobileAutomationsScreen.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/BotSearchMatches.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/MobileBotAvatar.tsx` | [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/MobileBotChatRows.test.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/bots/MobileBotChatRows.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/bots/MobileBotGroupItems.tsx` | [13](13-needs-you-cards.md) |
| M | `mobile/src/bots/MobileBotGroupRoom.tsx` | [13](13-needs-you-cards.md) |
| A | `mobile/src/bots/MobileBotGroupRoomPosts.tsx` | [13](13-needs-you-cards.md) |
| M | `mobile/src/bots/MobileBotGroupTurns.tsx` | [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/MobileBotHomeRow.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/bots/MobileBotIdentityPage.tsx` | [12](12-mascots-avatars.md) |
| A | `mobile/src/bots/MobileBotOptionsSheet.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/bots/MobileBotPanel.tsx` | [09](09-mobile-app.md), [13](13-needs-you-cards.md) |
| M | `mobile/src/bots/MobileBotSettingsRoot.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/bots/MobileBotSettingsTab.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/MobileBotWorkerRow.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/bots/MobileBotsSectionHeader.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/bots/MobileNewBotPickers.tsx` | [14](14-willy-owner-authority.md) |
| M | `mobile/src/bots/MobileNewBotSheet.tsx` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| A | `mobile/src/bots/assistant-settings/MobileAssistantAlwaysAllowPage.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/MobileAssistantLimitsPage.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/MobileAssistantNumberPage.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/MobileAssistantPowersPage.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/MobileAssistantRoutinesPage.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/assistant-settings-copy.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/assistant-settings-operations.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/bots/assistant-settings/use-mobile-assistant-settings.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/bots/bot-item-open.ts` | [13](13-needs-you-cards.md) |
| A | `mobile/src/bots/bridged-bot-edits.ts` | [11](11-audit-and-security-fixes.md) |
| A | `mobile/src/bots/fork-settings/MobileForkBotMemorySharingPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/MobileForkBotProjectsPages.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/MobileForkBotSwitchPages.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/MobileForkSavedTextPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/fork-bot-settings-operations.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/use-fork-bot-agent-settings.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/use-fork-bot-settings.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/fork-settings/use-fork-local-projects.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/host-bot-chat-items.test.ts` | [02](02-bots-sidebar-chats.md) |
| M | `mobile/src/bots/host-bot-entries.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/host-bot-listing.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/host-bot-row-facts.ts` | [09](09-mobile-app.md), [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/host-bot-sections.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/host-bot-store.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/bots/host-bot-worker-lines.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/host-bots-operations.ts` | [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/host-bots-read.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/bots/items/MobileBotItemAskCard.tsx` | [13](13-needs-you-cards.md) |
| A | `mobile/src/bots/items/MobileBotItemNeedsYouCard.tsx` | [13](13-needs-you-cards.md) |
| M | `mobile/src/bots/items/MobileBotItemPage.tsx` | [12](12-mascots-avatars.md), [13](13-needs-you-cards.md) |
| M | `mobile/src/bots/items/MobileBotItemsTab.tsx` | [13](13-needs-you-cards.md) |
| A | `mobile/src/bots/items/bot-item-fallback-replies.ts` | [13](13-needs-you-cards.md) |
| M | `mobile/src/bots/mobile-bot-mascot-assets.ts` | [12](12-mascots-avatars.md) |
| D | `mobile/src/bots/mobile-bot-outfit-assets.ts` | [12](12-mascots-avatars.md) |
| A | `mobile/src/bots/mobile-bot-row-condition.test.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/bots/mobile-bot-row-condition.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/bots/new-bot-host-reads.test.ts` | [14](14-willy-owner-authority.md) |
| M | `mobile/src/bots/new-bot-host-reads.ts` | [09](09-mobile-app.md), [14](14-willy-owner-authority.md) |
| A | `mobile/src/bots/newest-listed-bot.test.ts` | [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md) |
| R (mobile/src/bots/phone-bot-outfit.test.ts -> ) | `mobile/src/bots/phone-bot-legacy-mascot.test.ts` | [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/sharing/MobileBotShareCreate.tsx` | [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/sharing/bot-share-receive-operations.ts` | [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/sharing/bot-share-review-avatar.test.ts` | [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/sharing/bot-share-review-avatar.ts` | [12](12-mascots-avatars.md) |
| M | `mobile/src/bots/soul-memory/MobileBotSoulAndMemory.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/soul-memory/MobileBotSoulEditPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/use-bot-mute-notifications.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/use-bot-soul-memory-skills.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/use-host-bots.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/use-mobile-bot-group-dictation.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/bots/use-mobile-bots-list-parts.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/bots/use-open-bot-home.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/bots/use-start-bot-chat.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/bottom-drawer/BottomDrawer.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/bottom-drawer/bottom-drawer-modal-host.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/components/bottom-drawer/mounted-bottom-drawer.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/controls/MobileSegmentedControl.tsx` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/feedback/LoadingSpinner.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/components/icons/OrcaLogo.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/components/list/FoldAllButton.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/components/list/ListGroup.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/list/ListRow.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/components/list/SectionIconButton.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/components/list/long-press-accessibility.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/list/section-header-styles.ts` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/motion/use-working-motion.web.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/components/nav-bar/BottomSearchBar.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/nav-bar/NavBar.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/components/nav-bar/NavBarButton.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/components/nav-bar/PageTitle.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/components/nav-bar/PullDownMenu.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/components/nav-bar/SheetHeader.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/components/nav-bar/nav-bar-rail-context.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/components/nav-bar/nav-bar-rail-order.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/components/nav-bar/nav-bar-rail-page.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/components/nav-bar/nav-bar-rail.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/components/nav-bar/page-bar-rail-claims.test.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/components/nav-bar/page-bar-rail-claims.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/components/nav-bar/page-leave-guards.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/components/nav-bar/pull-down-menu-placement.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/dictation/mobile-dictation-leave-hold.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/files/explorer/MobileFileExplorerPanel.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/files/preview/use-mobile-file-preview-back.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/files/session-documents/use-mobile-session-markdown-actions.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/fork-bots/MobileChatConditionBadge.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/fork-bots/MobileChatProjectFooter.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/fork-bots/MobileChatSessionActionsSheet.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/fork-bots/MobileForkChatActionBodies.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/fork-bots/MobileSwitchProviderBody.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/fork-bots/MobileUnreadCountBubble.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/fork-bots/MobileWorkerChatNote.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/fork-bots/fork-chat-menu-actions.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/fork-bots/fork-chat-status-prompt.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/fork-bots/mobile-fork-chat-actions.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [12](12-mascots-avatars.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/fork-bots/mobile-fork-chat-context.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/fork-bots/mobile-switch-providers.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/fork-bots/use-chat-options-sheet.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/fork-bots/use-mobile-chat-usage-summary.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/fork-bots/workspace-row-chat-session.ts` | [09](09-mobile-app.md) |
| D | `mobile/src/home/MobileHomeActiveAgents.tsx` | [09](09-mobile-app.md) |
| D | `mobile/src/home/MobileHomeBots.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/home/MobileHomeEmptyState.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/home/MobileHomeHostList.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/home/MobileHomeScreen.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/home/MobileHomeSectionHeading.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| D | `mobile/src/home/MobileHomeTasksSection.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/home/bots/MobileHomeBotRow.tsx` | [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/bots/MobileHomeFrozenAssistant.tsx` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/bots/bot-chat-workspaces.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/home/bots/home-bot-row-views.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/home/bots/home-bot-rows.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/home/bots/home-bots-query.ts` | [11](11-audit-and-security-fixes.md) |
| A | `mobile/src/home/bots/use-home-bot-open.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/bots/use-home-bot-options.tsx` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/bots/use-start-home-bot-chat.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/home/home-list-styles.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/home/home-motion.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeChatsPage.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeComputersPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeMenu.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeMenuBar.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/menu/MobileHomeMenuPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeMenuPageContent.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/menu/MobileHomeMenuRail.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeMenuRows.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileHomeMenuSearchResults.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md) |
| A | `mobile/src/home/menu/MobileHomeNeedsMePage.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/menu/MobileHomeRecentChats.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md) |
| A | `mobile/src/home/menu/MobileMenuBotsPanel.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/MobileMenuDrawer.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/artifacts/MobileHomeArtifactsPage.tsx` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/menu/artifacts/MobileHomeChatArtifactsGroup.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/menu/artifacts/mobile-artifacts-read.ts` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/menu/home-menu-bridge.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/home-panes.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/last-chat-store.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/menu-drawer-panel.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/menu-list-styles.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md) |
| A | `mobile/src/home/menu/needs-me.ts` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/menu/recent-chats.test.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/menu/recent-chats.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/menu/use-home-menu-search.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/use-home-tasks-open.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/menu/use-menu-drawer-option-sheets.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/home/new-chat/MobileNewChatPanel.tsx` | [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/new-chat/use-new-chat.ts` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| R (mobile/src/home/tabs/MobileHomeAutomationRows.tsx -> ) | `mobile/src/home/pages/MobileHomeAutomationRows.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeBotsBottomBar.tsx -> ) | `mobile/src/home/pages/MobileHomeBotsBottomBar.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeBotsTab.tsx -> ) | `mobile/src/home/pages/MobileHomeBotsPage.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/home/pages/MobileHomeBotsUpdateRows.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| R (mobile/src/home/tabs/MobileHomeFab.tsx -> ) | `mobile/src/home/pages/MobileHomeFab.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeTabComputer.tsx -> ) | `mobile/src/home/pages/MobileHomePageComputer.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeTabEmpty.tsx -> ) | `mobile/src/home/pages/MobileHomePageEmpty.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeTabHeader.tsx -> ) | `mobile/src/home/pages/MobileHomePageHeader.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeAgentsBottomBar.tsx -> ) | `mobile/src/home/pages/MobileHomeProjectsBottomBar.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeAgentsTab.tsx -> ) | `mobile/src/home/pages/MobileHomeProjectsPage.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| R (mobile/src/home/tabs/MobileHomeAutomationsTab.tsx -> ) | `mobile/src/home/pages/MobileHomeScheduledPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/home/pages/MobileHomeUsageMeter.tsx` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/MobileHomeUsageTab.tsx -> ) | `mobile/src/home/pages/MobileHomeUsageView.tsx` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/pages/home-bots-notice.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/pages/home-usage-cards.test.ts` | [09](09-mobile-app.md) |
| R (mobile/src/home/tabs/home-usage-cards.ts -> ) | `mobile/src/home/pages/home-usage-cards.ts` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| R (mobile/src/home/tabs/mobile-home-usage-styles.ts -> ) | `mobile/src/home/pages/mobile-home-usage-styles.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/home/pages/use-project-list-collapsed.ts` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| D | `mobile/src/home/tabs/MobileHomeFeedTab.tsx` | [09](09-mobile-app.md) |
| D | `mobile/src/home/tabs/MobileHomeTabBar.tsx` | [09](09-mobile-app.md) |
| D | `mobile/src/home/tabs/home-tab-icons.tsx` | [09](09-mobile-app.md) |
| D | `mobile/src/home/tabs/home-tabs.ts` | [09](09-mobile-app.md) |
| D | `mobile/src/home/tabs/home-usage-cards.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/usage/MobileUsageScreen.tsx` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/usage/home-usage-facts.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/home/use-home-host-actions.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/home/use-mobile-home-data.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/home/use-mobile-home-host-connections.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-list-action-sheet-actions.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/host-screen-header.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/host-screen-overlays.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/host-screen/host-screen-secondary-styles.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/host-screen/use-computer-settings-grant.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/host-screen/use-computer-settings-grant.web.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/use-host-screen-controller.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/use-host-screen-state.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/view-settings/use-host-view-settings.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/workspace-actions/use-host-worktree-actions.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/host-screen/workspace-actions/use-workspace-notification-mutes.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/workspace-actions/use-workspace-row-menu-actions.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/host-screen/workspace-list/host-projects-section.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/workspace-list/host-section-header.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/workspace-list/host-workspace-list.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/host-screen/workspace-list/use-host-bot-new-chat.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/host-screen/workspace-list/use-host-bot-options.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/host-screen/workspace-list/use-host-fold-all.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/host-screen/workspace-list/use-host-list-sections.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/i18n/en-runtime-required.json` | [09](09-mobile-app.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/de.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/en.json` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md), [12](12-mascots-avatars.md), [13](13-needs-you-cards.md), [14](14-willy-owner-authority.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/i18n/locales/es.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/fr.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/ja.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/ko.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/pt.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/ru.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/tr.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/zh-Hant.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/i18n/locales/zh.json` | [09](09-mobile-app.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| D | `mobile/src/layout/host-sidebar-reveal.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/layout/side-rail.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/layout/top-chrome-space.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/layout/use-top-chrome-space.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/MobileWebShellScreen.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/bridge-rpc-client.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/bridge/client-state/bridge-client-header-rail.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/client-state/bridge-client-inbound-frames.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/client-state/bridge-client-notifications.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/client-state/bridge-rpc-client-contract.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/bridge/native-capabilities/bridge-header-rail.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/bridge/native-capabilities/bridge-page-bar-rail.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/page-geometry/bridge-page-geometry.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/page-lifecycle/bridge-app-resumed.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/protocol/bridge-envelope.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/protocol/bridge-frame-fields.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/protocol/bridge-notify-envelope.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/bridge/protocol/bridge-notify-grants.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/header-rail/MobilePageBarRail.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/header-rail/page-bar-rail-icons.ts` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/mobile-web-shell/header-rail/use-shell-header-rail.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/host-bridge/bridge-host-bot-edits.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/mobile-web-shell/host-bridge/bridge-host-contract.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/host-bridge/bridge-host-rail-claims.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/host-bridge/bridge-host-requests.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/mobile-web-shell/host-bridge/bridge-host.ts` | [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/mobile-web-shell/host-bridge/bridge-page-readers.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/host-streams/bridge-host-notify.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/mobile-web-shell/native-capabilities/use-shell-native-verbs.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/page-document/bridge-latest-callbacks.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/page-document/use-mobile-web-shell-bridge.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/page-geometry/page-fold-division.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/page-storage/page-storage-keys.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/mobile-web-shell/routing/native-stack-return.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/mobile-web-shell/routing/page-route-policy.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/navigation/use-screen-focused.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/notifications/foreground-delivery/live-socket-alert.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/notifications/foreground-delivery/push-receive.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/notifications/mobile-notifications.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/onboarding/NotificationOnboardingPreview.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/MobileSessionActiveContent.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/MobileSessionContentRow.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/MobileSessionHeader.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/MobileSessionHeaderMoreMenu.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/session/MobileSessionHeaderRail.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/MobileSessionSurface.tsx` | [13](13-needs-you-cards.md) |
| M | `mobile/src/session/MobileSessionTextSizeSheet.tsx` | [08](08-desktop-chat-ux.md) |
| D | `mobile/src/session/SessionDockColumn.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/session/dock-close-as-back.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/session/lazy-session-panel-content.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/mobile-session-item-target.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/session/native-chat/MobileNativeChatChainedOverlay.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/MobileNativeChatView.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/session/native-chat/MobileSessionBotIdentity.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/agent-session/mobile-structured-agent-session-contract.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/session/native-chat/agent-session/mobile-structured-subscribe-asks.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/agent-session/use-mobile-structured-agent-session.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/agent-session/use-mobile-structured-agent-state.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/agent-session/use-mobile-structured-read-error.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/native-chat/composer/MobileNativeChatComposer.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/composer/MobileNativeChatDraftComposer.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/composer/commands/use-mobile-native-chat-orca-commands.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/composer/delivery/mobile-native-chat-in-flight-sends.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/composer/drafts/mobile-native-chat-draft-store.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/composer/drafts/use-mobile-native-chat-drafts.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/composer/field/MobileNativeChatComposerModeRow.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/session/native-chat/composer/suggested-replies/MobileSuggestedReplyHint.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/session/native-chat/composer/suggested-replies/mobile-suggested-reply-store.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/session/native-chat/composer/suggested-replies/use-mobile-suggested-reply-prefill.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/input/session-options/MobileNativeChatSessionOptionPickers.tsx` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `mobile/src/session/native-chat/input/session-options/mobile-native-chat-session-option-home-row.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/input/session-options/use-mobile-native-chat-picker-presentation.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/mobile-native-chat-controller-contract.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/slack-mirror/MobileSlackMirrorItem.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/status/use-mobile-unresolved-failure-rows.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/MobileNativeChatBotRowNotes.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `mobile/src/session/native-chat/transcript/bot-cards/MobileBotCreateOfferCard.tsx` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `mobile/src/session/native-chat/transcript/bot-cards/mobile-bot-card-copy.ts` | [14](14-willy-owner-authority.md) |
| M | `mobile/src/session/native-chat/transcript/bot-cards/mobile-bot-card-host.ts` | [14](14-willy-owner-authority.md) |
| M | `mobile/src/session/native-chat/transcript/bot-cards/mobile-native-chat-bot-cards.tsx` | [03](03-bots-callers-projects-handover.md) |
| M | `mobile/src/session/native-chat/transcript/message-actions/MobileNativeChatResponseActions.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/message-actions/MobileNativeChatRewindButton.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/session/native-chat/transcript/message-actions/use-mobile-native-chat-chain.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/messages/MobileNativeChatBotItemNoteRow.tsx` | [13](13-needs-you-cards.md) |
| M | `mobile/src/session/native-chat/transcript/messages/MobileNativeChatMessage.tsx` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/messages/MobileNativeChatMessageMeta.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/messages/mobile-native-chat-message-styles.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/turn-state/mobile-native-chat-quiet-turns.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/transcript/turn-state/use-mobile-native-chat-quiet-answers.test.tsx` | [12](12-mascots-avatars.md) |
| M | `mobile/src/session/native-chat/transcript/turn-state/use-mobile-native-chat-turn-disclosure.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/native-chat/use-mobile-native-chat-controller.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/session-panel-host.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/session/session-tab-count.ts` | [09](09-mobile-app.md) |
| D | `mobile/src/session/tabs/MobileSessionOtherWorkspaces.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/MobileSessionSidebar.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/tabs/MobileSessionSidebarPlaces.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/MobileSessionSidebarRow.tsx` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/tabs/MobileSessionSidebarStage.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/MobileSessionSidebarTabs.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/tabs/MobileSessionTabsButton.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/mobile-session-last-tabs.ts` | [08](08-desktop-chat-ux.md) |
| D | `mobile/src/session/tabs/mobile-session-other-workspaces.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/mobile-session-tab-rows.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/tabs/mobile-session-tabs-sheet-sections.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/mobile-session-tabs.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/mobile-worker-auto-close.ts` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/session/tabs/use-mobile-session-sidebar.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/tabs/use-mobile-session-tab-summaries.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/session/tabs/use-notification-pane-navigation.ts` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/session/use-menu-drawer-grant.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/session/use-menu-drawer-grant.web.ts` | [09](09-mobile-app.md) |
| D | `mobile/src/session/use-mobile-dock-resize.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/use-mobile-session-bot.tsx` | [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/use-mobile-session-controller.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/use-mobile-session-foundation.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/session/use-mobile-session-item-link.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/session/use-mobile-session-panel-route-actions.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/session/use-mobile-structured-session-opening.ts` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `mobile/src/session/use-session-header-rail.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/session/use-session-header-rail.web.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/SettingsReadPending.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/settings/appearance-settings-screen.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/settings/computer/ComputerBotsSection.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerChatSection.tsx` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/settings/computer/ComputerNotFound.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerPluginApproval.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerPluginsScreen.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerProjectBotsPage.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerProjectSubPages.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerProjectsScreen.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/ComputerSettingsScreen.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/SettingsComputersSection.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/computer-chat-settings-operations.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/settings/computer/computer-settings-operations.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/computer/use-computer-settings.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/mobile-density-control.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/settings/mobile-settings-menu-items.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `mobile/src/settings/native-chat-settings-screen.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/settings/settings-menu-screen.tsx` | [09](09-mobile-app.md) |
| A | `mobile/src/settings/use-settings-host-read.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/source-control/MobileSourceControlPanel.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/source-control/panel/MobileSourceControlHeader.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/source-control/review/pull-request/pr-tab-screen-frame.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/storage/preferences.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/terminal/session/inventory/mobile-terminal-records.ts` | [09](09-mobile-app.md) |
| M | `mobile/src/test-support/rpc-recording/adapters/sessions/session-notes-mount-adapters.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/theme/mobile-density-scale.ts` | [08](08-desktop-chat-ux.md) |
| A | `mobile/src/theme/mobile-density.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/theme/mobile-theme.ts` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/theme/themed-styles.ts` | [08](08-desktop-chat-ux.md) |
| M | `mobile/src/transport/connection/client-context.held-retry.test.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/transport/connection/host-entry-opener.ts` | [09](09-mobile-app.md) |
| A | `mobile/src/transport/relay/mobile-relay-rpc-session.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/transport/relay/mobile-relay-rpc-session.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/transport/rpc/rpc-staged-reply-read.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/transport/rpc/rpc-staged-reply-read.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/worktree/agent-lineage/presentation/WorktreeAgentChildDisclosure.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/worktree/agent-lineage/presentation/WorktreeAgentList.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/worktree/agent-lineage/presentation/WorktreeAgentRow.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/worktree/agent-lineage/presentation/WorktreeAgentSummary.tsx` | [09](09-mobile-app.md) |
| M | `mobile/src/worktree/catalog/home-host-worktree-fetch.ts` | [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/worktree/catalog/home-worktree-info.ts` | [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| M | `mobile/src/worktree/row-presentation/WorktreeListRow.tsx` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `mobile/src/worktree/row-presentation/worktree-list-row-styles.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `mobile/src/worktree/workspace-list/workspace-list-types.ts` | [09](09-mobile-app.md) |
| M | `mobile/web-entry/index.tsx` | [08](08-desktop-chat-ux.md) |
| M | `mobile/web-entry/web-overrides.json` | [09](09-mobile-app.md) |
| M | `native/orca-terminal-host/src/session.rs` | [11](11-audit-and-security-fixes.md) |
| M | `package.json` | [01](01-foundation-fork-store.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `pnpm-lock.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `pnpm-workspace.yaml` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/app-icons/orca-blue.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/app-icons/orca-watercolor-mac.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/app-icons/orca-watercolor.png` | [15](15-build-ci-packaging-ratchets.md) |
| A | `resources/bot-avatars/willy-fas-03.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F01-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F01.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F02-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F02.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F03-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F03.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F04-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F04.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F05-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F05.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F06-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F06.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F07-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F07.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F08-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F08.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F09-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F09.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F10-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F10.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F11-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F11.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F12-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F12.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F13-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F13.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F14-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F14.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F15-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F15.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F16-rim.png` | [12](12-mascots-avatars.md) |
| A | `resources/bot-slack-icons/F16.png` | [12](12-mascots-avatars.md) |
| M | `resources/build/icon.icns` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/build/icon.ico` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/build/icon.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/icon-dev-mac.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/icon-dev.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/icon-source/icon.icon/Assets/logo.svg` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/icon-source/icon.icon/icon.json` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/icon.png` | [15](15-build-ci-packaging-ratchets.md) |
| A | `resources/logo-16.svg` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/logo.svg` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/tray/orca-menu-barTemplate.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `resources/tray/orca-menu-barTemplate@2x.png` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/cli/automations/automation-bot-create.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/cli/automations/automations.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/cli/bots/bot-create-offer-agent.test.ts` | [14](14-willy-owner-authority.md) |
| M | `src/cli/bots/bot-create.ts` | [14](14-willy-owner-authority.md) |
| M | `src/cli/bots/bot-handler-groups.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| M | `src/cli/bots/bot-reply.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/cli/discovery/command-scoped-flag-help.ts` | [14](14-willy-owner-authority.md) |
| M | `src/cli/dispatch/handler-group-manifest.ts` | [07](07-assistant-review-routines.md) |
| A | `src/cli/fork-bots/bot-file-spec.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/cli/fork-bots/bot-file.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/cli/fork-bots/bot-memory-read.ts` | [04](04-bots-agent-config-memory-fencing.md), [07](07-assistant-review-routines.md) |
| A | `src/cli/fork-bots/bot-propose.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/cli/fork-bots/project-bots.ts` | [07](07-assistant-review-routines.md) |
| M | `src/cli/output/command-result-output.ts` | [05](05-pairing-and-assistant-core.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `src/cli/runtime/client.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md) |
| M | `src/cli/runtime/connection/transport.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/cli/runtime/fork-caller-token-params.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md) |
| M | `src/cli/specs/bot-items.ts` | [13](13-needs-you-cards.md) |
| M | `src/cli/specs/bot.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [14](14-willy-owner-authority.md) |
| M | `src/cli/specs/orchestration.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/cli/specs/pair.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/cli/specs/project.ts` | [07](07-assistant-review-routines.md) |
| M | `src/cli/webhooks/webhooks.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/acp/launch/acp-structured-launch-resolution.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/acp/session/acp-structured-acquire.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/acp/session/acp-structured-relay-launch.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/acp/timeline/acp-session-event-routing.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/agent-hooks/server/server-lifecycle.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/agent-hooks/server/server-lifecycle.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/agent-hooks/server/server-transport-rules.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ai-vault-search/storage/session-search-store.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ai-vault-search/worker/session-search-worker-entry.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ai-vault-search/worker/session-search-worker-reader-open.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ai-vault-search/worker/session-search-worker-reader.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ai-vault-search/worker/session-search-worker-writer-open.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ai-vault-search/worker/session-search-worker-writer.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ai-vault/scanners/kiro/session-scanner-kiro-v3.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-process-entry.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/antigravity/agy-credential-presence.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/antigravity/native-account-launch-restore.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/antigravity/native-account-login-view.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/antigravity/native-account-service.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/antigravity/native-account-store.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/antigravity/native-account-usage-reading.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/antigravity/native-account-usage-schema.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/antigravity/native-macos-credentials.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/antigravity/native-macos-credentials.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/artifacts/chat-artifacts/chat-artifact-publish-result.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/artifacts/chat-artifacts/chat-artifact-publish-result.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/artifacts/chat-artifacts/chat-published-artifact-index.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/automations/bot-automation-launch.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| A | `src/main/azure-devops/azure-devops-api-request.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/azure-devops/azure-devops-api-request.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/azure-devops/client.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/azure-devops/client.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/azure-devops/pull-request-creation.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/azure-devops/repository-ref.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bitbucket/bitbucket-auth-config.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/bitbucket/bitbucket-base-url-security.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/bitbucket/branch-pull-request-selection.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/bitbucket/client.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bitbucket/client.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bitbucket/credential-connection.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bitbucket/pull-request-creation.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bitbucket/resolve-auth.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bitbucket/user-request.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/bots/bot-automation-sessions.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| M | `src/main/bots/bot-avatar-revision.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-background-run-records.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/bots/bot-chat-agent.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/bots/bot-chat-caller-tab.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/bots/bot-chat-lock.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/bots/bot-chat-replacement.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/bots/bot-chat-session.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [14](14-willy-owner-authority.md) |
| M | `src/main/bots/bot-chat-tree-base.ts` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/main/bots/bot-chat-tree-overlay.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/main/bots/bot-controller-avatar-revision.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-controller.ts` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/main/bots/bot-group-mention-handoffs.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/bots/bot-group-runtime.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/bots/bot-home-chat-name.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/main/bots/bot-items-needs-you-answer.test.ts` | [13](13-needs-you-cards.md) |
| M | `src/main/bots/bot-items-owner.ts` | [13](13-needs-you-cards.md) |
| M | `src/main/bots/bot-look-around-runtime.ts` | [07](07-assistant-review-routines.md) |
| M | `src/main/bots/bot-mail-chat.performance.test.ts` | [17](17-merges-and-upstream-sync.md) |
| A | `src/main/bots/bot-mascot-upload-projection.test.ts` | [12](12-mascots-avatars.md) |
| A | `src/main/bots/bot-mascot-upload-projection.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-memory-tidy-up-runtime.ts` | [07](07-assistant-review-routines.md) |
| M | `src/main/bots/bot-new-record.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/bots/bot-preamble.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md), [13](13-needs-you-cards.md), [14](14-willy-owner-authority.md) |
| M | `src/main/bots/bot-session-instructions.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/bots/bot-session-mentions.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/bots/bot-session-tab-show.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/bots/bot-skill-projects.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/bots/bot-slack-icon-draw.test.ts` | [12](12-mascots-avatars.md) |
| A | `src/main/bots/bot-slack-icon-draw.ts` | [12](12-mascots-avatars.md) |
| A | `src/main/bots/bot-slack-icon-png.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-slack-icon-shown.performance.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-slack-icon-shown.test.ts` | [12](12-mascots-avatars.md) |
| A | `src/main/bots/bot-slack-icon-store.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-slack-icon-store.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/bot-structured-session-wiring.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md), [08](08-desktop-chat-ux.md) |
| M | `src/main/bots/bot-turn-rules-update.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/bots/bot-typed-in-orca.ts` | [05](05-pairing-and-assistant-core.md), [14](14-willy-owner-authority.md) |
| M | `src/main/bots/sharing/bot-package-archive.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/sharing/bot-share-create-look.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/bots/tool-relay/bot-tool-relay.ts` | [06](06-assistant-asks-safety.md) |
| M | `src/main/browser/client-hosts/file-transfers/browser-client-download-relay.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/browser/client-hosts/file-transfers/browser-client-upload-staging.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/browser/client-hosts/lifecycle/paired-runtime-browser-client-host-runtime.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/browser/client-pages/execution/browser-client-automation-dispatch-groups.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/browser/client-pages/execution/browser-client-automation-dispatch-groups.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/browser/cookies/sources/browser-cookie-firefox-import.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/browser/cookies/sources/browser-cookie-firefox-import.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/browser/desktop-browser-bridge/desktop-browser-bridge-host-files.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/browser/desktop-browser-bridge/desktop-browser-bridge-host-files.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/browser/network/tunnels/browser-network-tunnel-destination-policy.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/browser/network/tunnels/browser-network-tunnel-destination-policy.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/claude/child-process/claude-agent-sdk-process-spawn.ts` | [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/claude/relay/claude-kept-agent-connection.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/claude/relay/claude-kept-plugins.test.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/claude/relay/claude-relay-kept-mode.ts` | [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/claude/structured/claude-structured-session-adapter.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/claude/structured/claude-structured-session-state.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/claude/structured/launch/claude-bot-session-options.ts` | [04](04-bots-agent-config-memory-fencing.md), [06](06-assistant-asks-safety.md) |
| M | `src/main/claude/structured/launch/claude-structured-launch-resolution.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/claude/structured/launch/claude-structured-message-options.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/claude/structured/startup/claude-structured-session-publication.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/codex/structured/launch/codex-structured-launch-resolution.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/computer/sidecar-transport/fork-computer-sidecar-idle-exit.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/computer/sidecar-transport/sidecar-client.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/connector-cloud/bot-avatar-sent.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/connector-cloud/bot-avatar-sync.performance.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/connector-cloud/bot-avatar-sync.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/connector-cloud/bot-avatar-sync.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/core-desktop/desktop-core-composition.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/core-desktop/desktop-core-shutdown.ts` | [01](01-foundation-fork-store.md) |
| A | `src/main/daemon/launch/rust-daemon-handover.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/daemon/launch/rust-daemon-handover.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/daemon/server/daemon-server-lifecycle.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/daemon/server/daemon-server.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/daemon/server/daemon-shutdown-requests.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/daemon/server/testing/daemon-shutdown-kill-sessions.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/daemon/terminal-host/terminal-host-session-handover.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/daemon/terminal-host/terminal-host-session-handover.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ephemeral-vm/runtime-ssh.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ephemeral-vm/workspace-resume.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ephemeral-vm/workspace-resume.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/external-conversations/external-conversation-seam.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/filesystem/atomic-file-publication.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/filesystem/atomic-file-publication.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/filesystem/guarded-file-publication-io.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/filesystem/merged-directory-link.test.ts` | [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/filesystem/merged-directory-link.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/filesystem/owned-temp-staging-root.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/foreign-sqlite-readers/chat-published-artifacts-result.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/foreign-sqlite-readers/foreign-sqlite-reader-client.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/foreign-sqlite-readers/foreign-sqlite-reader-dispatch.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/foreign-sqlite-readers/foreign-sqlite-reader-protocol.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/foreign-sqlite-readers/foreign-sqlite-reader-spawn.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/foreign-sqlite-readers/readers/chat-published-artifacts.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/fork-assistant/ask-first-commands.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [08](08-desktop-chat-ux.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-activity.test.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-activity.ts` | [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-acts-as.test.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-acts-as.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-always-allow.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-always-allow.ts` | [06](06-assistant-asks-safety.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-antigravity-owner-chat.test.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-ask-announce.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-ask-another-bot.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-google.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-hold.test.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-hold.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-ask-kinds.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-run.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-spending.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-spending.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-ask-store.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-ask-tokenless.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-chat-inbox.test.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-chat-inbox.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-chat-kind.test.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-chat-kind.ts` | [01](01-foundation-fork-store.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-create.ts` | [05](05-pairing-and-assistant-core.md), [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| A | `src/main/fork-assistant/assistant-default-picture.test.ts` | [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| A | `src/main/fork-assistant/assistant-default-picture.ts` | [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| A | `src/main/fork-assistant/assistant-event-owner.test.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-event-owner.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-explicit-approval.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-follow-ups.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-home-launch.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-learn-this.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-limits.test.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-limits.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-mark.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-memory-search.test.ts` | [04](04-bots-agent-config-memory-fencing.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-memory-search.ts` | [04](04-bots-agent-config-memory-fencing.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-not-coding.test.ts` | [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-not-coding.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-outside-form.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-outside-form.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-outside-note-reads.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-outside-note-reads.ts` | [06](06-assistant-asks-safety.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-outside-preamble.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-outside-routing.test.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-outside-routing.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-outside-turns.ts` | [01](01-foundation-fork-store.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-own-settings-gate.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-assistant/assistant-own-settings-gate.ts` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/fork-assistant/assistant-owner-calendar.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/assistant-owner-call.ts` | [05](05-pairing-and-assistant-core.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-owner-chat-continuity.test.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-owner-chat-host.test-fixture.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-owner-chat-rpc.test-fixture.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-owner-chat-rpc.test.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-owner-input.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-owner-turn.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-provider-check.ts` | [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-provider-tools.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-provider-tools.ts` | [06](06-assistant-asks-safety.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-read-catalog.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-read-guard.test.ts` | [05](05-pairing-and-assistant-core.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-read-guard.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-reads.test.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-record-pruning.test.ts` | [01](01-foundation-fork-store.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-record-pruning.ts` | [01](01-foundation-fork-store.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-changes.test.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-changes.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-excerpts.test.ts` | [07](07-assistant-review-routines.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/fork-assistant/assistant-review-excerpts.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-lines.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-night.ts` | [01](01-foundation-fork-store.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-queue.test.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review-queue.ts` | [01](01-foundation-fork-store.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review.test.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-review.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-routine-notice.ts` | [01](01-foundation-fork-store.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-routines.ts` | [01](01-foundation-fork-store.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-rules.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md), [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-search.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-settings-guard.test.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| A | `src/main/fork-assistant/assistant-settings-guard.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-skill-curator.test.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-skill-curator.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-startup.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| A | `src/main/fork-assistant/assistant-task-workspace.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/assistant-tick.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-tool-free-agent.test.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-tool-free-agent.ts` | [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-assistant/assistant-tool-hold.test.ts` | [06](06-assistant-asks-safety.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-tool-hold.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-assistant/assistant-user-profile.test.ts` | [07](07-assistant-review-routines.md) |
| A | `src/main/fork-assistant/assistant-worker-fence.ts` | [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-assistant/command-classification.test.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-assistant/command-classification.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/bot-chat-panes.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/main/fork-bots/bot-chat-projects.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/bot-home-path-containment.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/bot-request-new-chat.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/main/fork-bots/fork-agent-send.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-agent-settings-wiring.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-agent-skills.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-bot-agent-rules.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-bot-home-files.test.ts` | [04](04-bots-agent-config-memory-fencing.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-bot-home-files.ts` | [04](04-bots-agent-config-memory-fencing.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-bot-plugins.ts` | [04](04-bots-agent-config-memory-fencing.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/fork-bots/fork-bot-skill-switches.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-bot-tools.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-bots-changed.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-bots-settings.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-caller-tokens.ts` | [03](03-bots-callers-projects-handover.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/fork-caller.test.ts` | [03](03-bots-callers-projects-handover.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/fork-caller.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/fork-chat-archive.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-chat-continuation.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-chat-earlier.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-chat-running-turn.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/fork-chat-seed-turn.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-chat-seed-turn.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-chat-tab-agent.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-computers.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-continue-with-model.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-fenceable-agents.test.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-fenceable-agents.ts` | [04](04-bots-agent-config-memory-fencing.md), [06](06-assistant-asks-safety.md) |
| A | `src/main/fork-bots/fork-file-chat.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-bots/fork-filing-project.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-finish-chat.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-handoff-chat.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-handover-limits.test.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-handover-limits.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-handover.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-memory-access.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-memory-edit-source.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-memory-fence-refresh.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-memory-fence-refresh.ts` | [04](04-bots-agent-config-memory-fencing.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-memory-fence.ts` | [04](04-bots-agent-config-memory-fencing.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-memory-sharing.test.ts` | [04](04-bots-agent-config-memory-fencing.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/fork-memory-sharing.ts` | [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md), [14](14-willy-owner-authority.md) |
| A | `src/main/fork-bots/fork-owner-only.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-bots.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-briefing.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-hierarchy.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-instructions.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-join.test.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-join.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-room-guard.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-room-sync.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-rooms.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-project-settings-owner-only.test.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-project-turn-context.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-rewind-chat.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-bots/fork-room-mention-limit.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/fork-bots/fork-session-bot.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-session-bot.ts` | [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-bots/fork-session-grants.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-bots/fork-shared-memory.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-bots/fork-switch-model.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/fork-computer/orca-window-guard.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-computer/orca-window-guard.ts` | [05](05-pairing-and-assistant-core.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/fork-pairing/owner-caller.test.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/owner-caller.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/owner-rule.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/pairing-offer-approval.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/pairing-offer-window-approval.test.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/pairing-offer-window-approval.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/phone-owner-gate.test.ts` | [09](09-mobile-app.md) |
| A | `src/main/fork-pairing/phone-owner-gate.ts` | [09](09-mobile-app.md) |
| A | `src/main/fork-pairing/phone-paired-through.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/your-device-ipc.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-pairing/your-device-marks.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/main/fork-store/fork-store-project-carry.ts` | [01](01-foundation-fork-store.md) |
| A | `src/main/fork-store/fork-store.test.ts` | [01](01-foundation-fork-store.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/fork-store/fork-store.ts` | [01](01-foundation-fork-store.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/git/remotes/hosted-remote-url.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/git/remotes/hosted-remote-url.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/git/worktrees/content-paths/worktree-symlink-detection.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/git/worktrees/content-paths/worktree-symlink-detection.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/gitea/client.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/gitea/client.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/gitea/gitea-api-request.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/gitea/pull-request-creation.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/gitea/pull-request-creation.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/gitlab/merge-requests/merge-request-list.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/gitlab/projects/gitlab-project-ref-resolution.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/gitlab/projects/gitlab-project-ref-resolution.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/gitlab/work-items/work-item-queries.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/google/google-calendar-changes.ts` | [07](07-assistant-review-routines.md) |
| M | `src/main/google/google-gmail-changes.ts` | [07](07-assistant-review-routines.md) |
| M | `src/main/google/google-trigger-checker.ts` | [07](07-assistant-review-routines.md) |
| M | `src/main/google/google-trigger-match.ts` | [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| M | `src/main/host-oauth/host-oauth-refresh.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/host-oauth/host-oauth-refresh.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/i18n/main-i18n.ts` | [01](01-foundation-fork-store.md) |
| M | `src/main/ipc/browser/desktop-browser-bridge-wiring.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ipc/diagnostics-preview-directory.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ipc/diagnostics.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ipc/filesystem/mutations/filesystem-copy-containment.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ipc/filesystem/mutations/filesystem-mutations.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ipc/fork-bots/assistant-ask-handlers.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/ipc/fork-bots/bot-chat-project-channels.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/ipc/fork-bots/bot-chat-project-handlers.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md) |
| M | `src/main/ipc/mobile.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/ipc/profiles/orca-profile-action-handlers.ts` | [01](01-foundation-fork-store.md) |
| M | `src/main/ipc/register-core-handlers/lazy-rare-ipc-handlers.ts` | [02](02-bots-sidebar-chats.md), [05](05-pairing-and-assistant-core.md) |
| M | `src/main/ipc/register-core-handlers/register-core-handlers.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/ipc/register-lazy-mobile-handlers.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/ipc/repos/repos-changed-notification.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/ipc/worktrees/linked-paths/worktree-ancestor-containment.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ipc/worktrees/linked-paths/worktree-symlinks.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ipc/worktrees/linked-paths/worktree-symlinks.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/native-chat/agent-session-journal/database/journal-async-question-index.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-journal/durable-rows/journal-storage-schema.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/native-chat/agent-session-journal/journal-bot-create-offer-agent.test.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-journal/journal-sql-lifecycle-reads.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-journal/journal-sql-status-items.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-journal/journal-storage-bot-schema.ts` | [03](03-bots-callers-projects-handover.md), [13](13-needs-you-cards.md) |
| M | `src/main/native-chat/agent-session-journal/journal-writer-effects.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-journal/writing/command-receipt-schema.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/acquisition/structured-agent-session-attach-orchestration.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-wire/delivery/structured-agent-session-delivery-loop-deps.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/delivery/structured-agent-session-fresh-input-admission.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/delivery/structured-agent-session-host-delivery.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/delivery/structured-agent-session-input-handover.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/delivery/structured-agent-session-outgrown-retirement.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/host/structured-agent-session-host-mutation-wiring.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-wire/host/structured-agent-session-host-types.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-wire/host/testing/structured-agent-session-queued-message-rig.test-fixture.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/observations/structured-agent-session-host-status-feed.ts` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/native-chat/agent-session-wire/operations/structured-agent-session-host-mutations.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/operations/structured-agent-session-mutation-plans.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/native-chat/agent-session-wire/publication/history/agent-read-journal-page.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-wire/publication/subscribers/agent-session-prompt-suggestion-delivery.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-wire/publication/subscribers/agent-session-subscribe-input.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/native-chat/agent-session-wire/recovery/structured-agent-session-outgrown-child.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/native-chat/suggested-replies/structured-suggested-replies.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/native-chat/suggested-replies/structured-suggested-replies.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/native-chat/suggested-replies/suggested-reply-prompt.ts` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/orca-profiles/cloud-auth/loopback-callback.test.ts` | [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/orca-profiles/cloud-auth/loopback-callback.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/orca-profiles/project-transfer/profile-project-transfer-payload.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/orca-profiles/project-transfer/profile-project-transfer-workspace-lineage.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/persistence/applying-settings/settings-update.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/persistence/applying-settings/terminal-settings-migrations.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/persistence/applying-settings/terminal-settings-migrations.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/persistence/loading-store/profile-loading/normalize-loaded-global-settings.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/persistence/loading-store/profile-writing/primary-state-write-worker-fallback.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/persistence/loading-store/profile-writing/primary-state-write-worker.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/persistence/profile-state/profile-state-worker-authority.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/persistence/profile-state/writer/profile-state-writer-worker.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/plugins/installation/plugin-install-staging.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/plugins/installation/plugin-staged-install.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/plugins/installation/plugin-staged-install.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/plugins/storage/plugin-storage-store.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/plugins/storage/plugin-storage-store.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ports/workspace-labels/localhost-worktree-label-proxy.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ports/workspace-labels/localhost-worktree-label-proxy.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/providers/accounts/provider-account-services.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/providers/accounts/provider-usage-policy.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/providers/filesystem/local-provider-copy-containment.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/providers/filesystem/local-provider.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/rate-limits/providers/antigravity/antigravity-account-usage.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/providers/antigravity/antigravity-usage-credential-gate.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/providers/antigravity/antigravity-usage-credential-gate.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/providers/antigravity/antigravity-usage-fetcher.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/providers/antigravity/antigravity-usage-fetcher.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/providers/antigravity/antigravity-usage-host-program.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/providers/dsh/dsh-balance-response.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/providers/dsh/dsh-balance-response.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/providers/dsh/dsh-usage-credentials.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/providers/dsh/dsh-usage-fetcher.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/antigravity-reading-fetch.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/provider-usage-gate.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/rate-limit-service.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-account-refresh.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-activation-refresh.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/service/service-antigravity-accounts.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/service/service-antigravity-accounts.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-antigravity-lane.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-disabled-provider-usage.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-fetch-policy.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-fetch-queue.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-full-cycle-application.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-full-cycle-preparation.ts` | [10](10-usage-artifacts-worker-chats.md) |
| D | `src/main/rate-limits/service/service-muse-usage-fetch.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-polling.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-provider-cycles.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-result-policy.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/rate-limits/service/service-standalone-usage-fetch.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-state.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/rate-limits/service/service-types.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/agent-session/environment/structured-session-child-env.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/agent-session/installation/runtime-structured-agent-session-bootstrap.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/agent-session/installation/structured-agent-runtime-registrations.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/agent-session/installation/structured-agent-session-host-assembly.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/agent-session/installation/structured-agent-session-runtime-contract.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/agent-session/installation/structured-claude-runtime-adapter.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/agent-session/launch/structured-agent-launch-composition.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/agent-session/launch/structured-agent-setting-gates.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/agent-session/lifecycle/structured-agent-session-close.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/agent-session/naming/structured-chat-naming-runtime.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/agent-session/suggested-replies/structured-suggested-reply-runtime.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/client/runtime-subscription-registry.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/construction/runtime-service-command-surface.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/construction/runtime-store-contract.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/mobile-cloud-relay/origin-lifecycle/relay-origin-pool.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/mobile-cloud-relay/origin-lifecycle/relay-origin-pool.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/mobile-desktop-relay/relayed-phone-frames.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/mobile-desktop-relay/relayed-phone-frames.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/runtime/mobile-desktop-relay/relayed-phone-identity-rewrite.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/orchestration/db/worker-terminal/worker-terminal-resource-store.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/runtime/orchestration/federation/peer-mail/peer-mail-sender-snapshot.ts` | [12](12-mascots-avatars.md) |
| M | `src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-custody.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity-read.test.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/runtime/orchestration/terminal-authority/structured-sessions/structured-worker-identity-read.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/runtime/orchestration/turn-delivery/send-agent-turn.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/orchestration/workers/worker-chat-read-only.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/runtime/orchestration/workers/worker-chat-read-only.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/core.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/dispatcher.ts` | [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/accounts/accounts.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/methods/accounts/agy-login-change.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/accounts/antigravity-account-select.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/accounts/antigravity-accounts.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/agent-conversations/agent-conversation-methods.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/agent-launch/agent-launch-surfaces.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/agent-launch/agent-launch.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/artifacts/artifacts.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/bot-groups.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/bots-caller-gates.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/bots-chat-tree.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/bots-chats.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/rpc/methods/bots-create-offer.ts` | [14](14-willy-owner-authority.md) |
| A | `src/main/runtime/rpc/methods/bots-create.test.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/bots-create.ts` | [04](04-bots-agent-config-memory-fencing.md), [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/bots-google-setup-saved-key.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/bots-google-setup.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/bots-kickoff.ts` | [02](02-bots-sidebar-chats.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/bots-memory.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/bots-take-over.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/bots-tidy-up.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/bots-tools-host-mcp.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/bots-tools.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/rpc/methods/bots.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [10](10-usage-artifacts-worker-chats.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/browser/browser-screencast.ts` | [05](05-pairing-and-assistant-core.md), [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/methods/computer/computer.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/files/files.ts` | [04](04-bots-agent-config-memory-fencing.md), [11](11-audit-and-security-fixes.md) |
| A | `src/main/runtime/rpc/methods/fork-assistant-propose-methods.ts` | [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/main/runtime/rpc/methods/fork-assistant-settings-methods.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-continue-methods.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-file-methods.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-memory-methods.ts` | [04](04-bots-agent-config-memory-fencing.md), [07](07-assistant-review-routines.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-methods.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [06](06-assistant-asks-safety.md), [08](08-desktop-chat-ux.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-plugin-methods.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-read-access.ts` | [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md) |
| A | `src/main/runtime/rpc/methods/fork-bots-settings-methods.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/google.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/history/ai-vault.ts` | [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [07](07-assistant-review-routines.md) |
| M | `src/main/runtime/rpc/methods/native-chat/native-chat.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/notifications/notifications.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/methods/orca-account.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/methods/orchestration/access/worker-approval-access.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/main/runtime/rpc/methods/orchestration/messaging/bot-recipient.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/orchestration/messaging/bot-request-chain.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/rpc/methods/orchestration/messaging/bot-request-conversation.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/rpc/methods/orchestration/messaging/bot-request-send.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.test.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/main/runtime/rpc/methods/orchestration/structured-workers/orchestration-structured-worker-session.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/session-worker-projection.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/start/local-worker-start-dispatch.ts` | [03](03-bots-callers-projects-handover.md), [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/start/local-worker-start.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/start/placement/folder-worktree-placement.ts` | [04](04-bots-agent-config-memory-fencing.md), [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/start/readiness/deliver-worker-dispatch-preamble.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/runtime/rpc/methods/orchestration/worker/worker-chat-parent.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/runtime/rpc/methods/orchestration/worker/worker-chat-parent.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/worker-keep-open.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/rpc/methods/orchestration/worker/worker-start-method.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/plugins/plugins.ts` | [09](09-mobile-app.md) |
| M | `src/main/runtime/rpc/methods/session-tabs/session-tab-unread-projection.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/catalog/structured-agent-session-options-read.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/conversation/structured-agent-session-close-method.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/conversation/structured-agent-session-send-compatibility.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/creation/structured-agent-session-create-handler.ts` | [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/history/structured-agent-session-conversation-outline.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/history/structured-agent-session-item.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/structured-agent-session.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/main/runtime/rpc/methods/structured-sessions/subscriptions/structured-agent-session-subscribe-method.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| M | `src/main/runtime/rpc/methods/terminal/terminal-lifecycle-methods.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/main/runtime/rpc/methods/unsubscribe-ownership.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/orchestration/orchestration-dispatch-routing.ts` | [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/rpc-call-context.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [14](14-willy-owner-authority.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-lifecycle.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-mobile-bot-methods.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-mobile-method-routing.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-mobile-paired-desktop-methods.ts` | [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/runtime/rpc/server/runtime-rpc-null-frame.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-request-admission.ts` | [05](05-pairing-and-assistant-core.md), [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-staged-replies.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/server/runtime-rpc-websocket-dispatch.ts` | [09](09-mobile-app.md), [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/rpc/testing/subscription-registry-test-double.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/runtime/session-lifecycle/projection/apply-mobile-session-tab-navigation.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/main/runtime/session-lifecycle/projection/mobile-session-chat-roles.ts` | [09](09-mobile-app.md) |
| M | `src/main/runtime/session-lifecycle/projection/prune-mobile-session-tab-group-layout.ts` | [09](09-mobile-app.md) |
| M | `src/main/runtime/session-tabs/publication/session-tabs-change-publication.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/main/runtime/terminal/query/pty-terminal-summary.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/main/runtime/workspaces/catalog/runtime-workspace-change-events.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/main/runtime/workspaces/process-listing/runtime-worktree-agent-rows.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/runtime/workspaces/process-listing/runtime-worktree-worker-record.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/runtime/workspaces/process-listing/workspace-process-listing.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/source-control/forge-provider.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/source-control/hosted-review-creation-provider.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/ssh/config/ssh-g-config-resolution.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/ssh/config/ssh-g-config-resolution.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/startup/main-process-ready.ts` | [17](17-merges-and-upstream-sync.md) |
| M | `src/main/startup/runtime-startup/main-process-runtime-launch.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md) |
| M | `src/main/startup/shell-environment/login-shell-environment.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/startup/shell-environment/login-shell-environment.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/text-generation/agent-generation-request.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/text-generation/failures/source-control-agent-failure.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/text-generation/source-control-text-generation-types.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/main/tray/mac-menu-bar-image.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/tray/tray-dev-badge.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `src/main/updater/mac-install/shipit-leftover-recovery.test.ts` | [11](11-audit-and-security-fixes.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/main/updater/mac-install/shipit-leftover-recovery.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/main/wsl/orcad/wsl-orcad-connect-stop-fence.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/wsl/orcad/wsl-orcad-connect-stop-fence.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/main/wsl/orcad/wsl-orcad-host-transport.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/preload/api-types.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/preload/api/fork-bots/fork-bots-api.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/preload/api/fork-bots/fork-bots-bridge.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| M | `src/preload/api/mobile/mobile-api.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/preload/api/mobile/mobile-bridge.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/preload/index.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/app-shell/AppBackgroundServices.tsx` | [08](08-desktop-chat-ux.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/app-shell/appearance/use-document-appearance.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/app-shell/chrome/TitlebarLeftControls.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/assets/app-icons/orca-blue-preview.webp` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/assets/app-icons/orca-watercolor-preview.webp` | [15](15-build-ci-packaging-ratchets.md) |
| D | `src/renderer/src/assets/bot-mascot-cutouts/A1-cut.webp` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/assets/bot-mascot-cutouts/E1-cut.webp` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/assets/main.css` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/assets/mobile-page.css` | [15](15-build-ci-packaging-ratchets.md) |
| A | `src/renderer/src/assets/orca-web-favicon.svg` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/component-fixtures/fixture-bot-panel.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/component-fixtures/fixture-bot-picture.tsx` | [12](12-mascots-avatars.md) |
| A | `src/renderer/src/components/activity/paired-clients/agent-list-busy-parents.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/activity/paired-clients/agent-list-verdict-publisher.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/activity/paired-clients/agent-list-verdict-tracker.test.ts` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/activity/paired-clients/agent-list-verdict-tracker.ts` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/activity/paired-clients/agent-pane-child-work.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/activity/sidebar/activity-inbox-v1-data-fixture.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/activity/thread-list/activity-clear-completed.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/activity/thread-list/activity-thread-context-menu.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/activity/thread-list/activity-thread-virtual-row.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/activity/thread-list/use-activity-thread-action-bindings.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/activity/threads/activity-thread-child-agent.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/bots/BotActivityPanel.tsx` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| M | `src/renderer/src/components/bots/BotAvatar.tsx` | [12](12-mascots-avatars.md) |
| A | `src/renderer/src/components/bots/BotAvatarMascots.fixture.tsx` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/BotAvatarOutfits.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotAwakeRow.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotCardPlayground.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotChatOriginIcon.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/bots/BotChatRowControls.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotChatRowMenu.tsx` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotChatTreeGroup.tsx` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotChatTreeWorkerRow.tsx` | [04](04-bots-agent-config-memory-fencing.md), [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/bots/BotChatsPanel.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/renderer/src/components/bots/BotCollapsedPreview.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotCollapsedPreview.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/bots/BotFirstScreen.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupFaceCluster.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupMemberRow.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotGroupMembersDialog.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupMembersDialog.tsx` | [03](03-bots-callers-projects-handover.md) |
| M | `src/renderer/src/components/bots/BotGroupPanelHeader.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/bots/BotGroupRemoteAsk.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupRemoteAsk.test.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupRemoteAsk.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupReplyPicker.tsx` | [03](03-bots-callers-projects-handover.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotGroupRow.tsx` | [08](08-desktop-chat-ux.md) |
| D | `src/renderer/src/components/bots/BotGroupTurn.outfit.test.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotGroupTurn.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotHoverDetails.tsx` | [08](08-desktop-chat-ux.md) |
| D | `src/renderer/src/components/bots/BotMascotBitmapTile.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotNeedsYouSection.tsx` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/BotNewChatMenuItems.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/bots/BotPanelHeaderHost.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotPickList.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotPictureButton.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotPictureButton.tsx` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/BotPictureCarousel.test.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotPictureCarousel.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotPictureLook.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotPicturePicker.fixture.tsx` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/BotPicturePicker.retired-mascot.test.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotPicturePicker.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotRow.tsx` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotRowActivityLine.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotRowContextMenu.tsx` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/bots/BotRunsOnPicker.tsx` | [14](14-willy-owner-authority.md) |
| M | `src/renderer/src/components/bots/BotSearchResultRow.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotSidebarChats.tsx` | [02](02-bots-sidebar-chats.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotSidebarEntry.tsx` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotSidebarRow.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/bots/BotSidebarSearch.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/BotSidebarVirtualRows.fixture.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/BotSidebarVirtualRows.tsx` | [08](08-desktop-chat-ux.md) |
| D | `src/renderer/src/components/bots/BotSlackIcon.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/ImportBotDialog.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/NewBotDialog.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/NewBotDialog.tsx` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/renderer/src/components/bots/NewBotPictureButton.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/ServerBotRows.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/SidebarBotsEmptyState.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/SidebarBotsSection.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/WorkerActivityRow.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/avatar-generation-requests.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-avatar-image.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-chat-persona.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-connectors-host-fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-create-hosts.ts` | [14](14-willy-owner-authority.md) |
| D | `src/renderer/src/components/bots/bot-mascot-look.test.ts` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/bot-mascot-look.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-mascots.ts` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/bot-new-chat-search-options.test.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/bots/bot-new-chat-search-options.ts` | [02](02-bots-sidebar-chats.md) |
| D | `src/renderer/src/components/bots/bot-outfit-art.test.ts` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/bot-outfit-art.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-palette-open-focus.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/bots/bot-palette-source.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/bots/bot-picture-face-order.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-picture-ops.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-preview-indicators.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/bot-session-open.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/bots/bot-sidebar-entry-fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/bot-sidebar-virtual-scroll.ts` | [08](08-desktop-chat-ux.md) |
| D | `src/renderer/src/components/bots/bot-slack-icon-raster.ts` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/bot-slack-icon-rpc.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/hand-to-bot/HandToBotFlow.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/items/BotItemCommentBox.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/items/BotItemCommentCard.test.tsx` | [13](13-needs-you-cards.md) |
| A | `src/renderer/src/components/bots/items/BotItemNeedsYouCard.fixture.tsx` | [13](13-needs-you-cards.md) |
| A | `src/renderer/src/components/bots/items/BotItemNeedsYouCard.tsx` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/items/BotItemQuestionLines.tsx` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/items/BotItemRowFace.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/items/BotItemView.tsx` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/items/BotItemsAllClear.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/items/BotItemsFilter.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/items/BotItemsList.tsx` | [13](13-needs-you-cards.md) |
| A | `src/renderer/src/components/bots/items/bot-item-fallback-replies.ts` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/items/bot-item-open.ts` | [13](13-needs-you-cards.md) |
| A | `src/renderer/src/components/bots/items/use-bot-item-prose-line.ts` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/items/use-bot-item-question-steps.ts` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/bots/reveal-bot-sidebar-row.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/settings-view/BotSettingsRoot.tsx` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/bots/sharing/BotShareDialog.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/sharing/BotShareFlow.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/sharing/BotShareMemory.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/sharing/BotShareReviewDialog.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/sharing/new-bot-from-share.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/templates/BotTemplateMascot.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/use-bot-agent-choices.ts` | [14](14-willy-owner-authority.md) |
| M | `src/renderer/src/components/bots/use-bot-chat-identity.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/use-bot-chat-tree.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/bots/use-bot-sidebar-arrangement.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/bots/use-bot-sidebar-older-chats.ts` | [02](02-bots-sidebar-chats.md) |
| D | `src/renderer/src/components/bots/use-bot-slack-icons.performance.test.ts` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/use-bot-slack-icons.test.ts` | [12](12-mascots-avatars.md) |
| D | `src/renderer/src/components/bots/use-bot-slack-icons.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/use-new-bot-picture.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/bots/use-new-bot-picture.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/BotsTeammateTipDialog.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/BotsTipGroupVisual.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/BotsTipItemsVisual.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/BotsTipMascots.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/BotsTipSlackVisual.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/bots-tip-demo.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/bots-tip-pieces.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/bots-tip-timeline.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/feature-tips/bots-tip.css` | [12](12-mascots-avatars.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantActivitySection.tsx` | [06](06-assistant-asks-safety.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantAlwaysAllow.tsx` | [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantAsksSection.tsx` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantLearnThis.tsx` | [07](07-assistant-review-routines.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantLimits.tsx` | [07](07-assistant-review-routines.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantNameTag.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantProviderCheck.tsx` | [06](06-assistant-asks-safety.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantReachNote.tsx` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantRoutines.tsx` | [07](07-assistant-review-routines.md) |
| A | `src/renderer/src/components/fork-assistant/AssistantSettingsSection.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-assistant/BotSettingsDeleteButton.tsx` | [05](05-pairing-and-assistant-core.md) |
| A | `src/renderer/src/components/fork-assistant/assistant-sidebar-order.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/renderer/src/components/fork-assistant/use-is-assistant.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/renderer/src/components/fork-bots/BotChatProjectMenuItems.tsx` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/ChatConditionBadge.tsx` | [08](08-desktop-chat-ux.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `src/renderer/src/components/fork-bots/ChatSessionActionsMenu.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/FinalizeChatMenuItem.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/fork-bots/ForkBesideAgentPanel.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkBesideChatFrame.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkBotAgentSettings.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkBotChoiceSelect.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkBotMemorySharing.tsx` | [04](04-bots-agent-config-memory-fencing.md), [07](07-assistant-review-routines.md) |
| A | `src/renderer/src/components/fork-bots/ForkBotPlugins.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkBotProjectsGroup.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkBotSkillSwitches.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkChatComposerContext.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/ForkChatRowMenuItems.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/ForkContinueWithModel.fixture.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkContinueWithModel.tsx` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/ForkDefaultComputerSetting.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkHandoffBotDialog.tsx` | [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| A | `src/renderer/src/components/fork-bots/ForkHierarchyTree.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkModelSwitchDivider.tsx` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectAssignedBots.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectBotsSection.tsx` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectChatsVirtualRow.tsx` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectHierarchy.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectInstructions.tsx` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectJoinChatCard.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectMemoryShortcut.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectRoomLine.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkProjectRoomMembersNote.tsx` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/ForkSavedTextEditor.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkShowBesideChat.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/ForkSwitchModelDialog.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/ProjectUnreadBubble.tsx` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/UnreadCountBubble.tsx` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/UnreadThreadDot.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/WorkerChatNote.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/fork-bots/bot-chat-project-drop.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/fork-beside-chat-store.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/fork-chat-nl-dispatch.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/renderer/src/components/fork-bots/fork-chat-nl-dispatch.ts` | [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| A | `src/renderer/src/components/fork-bots/fork-chat-open-ask.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/fork-chat-status-prompt.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/fork-hand-off-policy.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/fork-project-chats-row.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/show-agent-beside-chat.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/renderer/src/components/fork-bots/start-bot-row-chat.ts` | [02](02-bots-sidebar-chats.md), [05](05-pairing-and-assistant-core.md), [15](15-build-ci-packaging-ratchets.md) |
| A | `src/renderer/src/components/fork-bots/use-bot-chat-projects.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/use-bot-fold-defaults.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/fork-bots/use-bot-unread-chat-count.ts` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/use-finish-chat-action.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/fork-bots/use-fork-bots-settings.ts` | [03](03-bots-callers-projects-handover.md), [05](05-pairing-and-assistant-core.md) |
| A | `src/renderer/src/components/fork-bots/use-fork-computers.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-bots/use-fork-project-rooms.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/renderer/src/components/fork-pairing/PhonePairedThroughNote.tsx` | [05](05-pairing-and-assistant-core.md) |
| A | `src/renderer/src/components/fork-pairing/YourDeviceSwitch.tsx` | [05](05-pairing-and-assistant-core.md) |
| D | `src/renderer/src/components/icons/HangerIcon.tsx` | [12](12-mascots-avatars.md) |
| A | `src/renderer/src/components/icons/OrcaPixelMarkIcon.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/integrations/source-control/token-source-control-integration-cards.tsx` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/mobile/MobileHeroPairedDevices.tsx` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/mobile/paired-mobile-devices.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/mobile/slides/HomeSlide.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/native-chat/NativeChatBotCardSurface.tsx` | [03](03-bots-callers-projects-handover.md) |
| M | `src/renderer/src/components/native-chat/NativeChatBotCreateOfferCard.fixture.tsx` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/renderer/src/components/native-chat/NativeChatBotCreateOfferCard.tsx` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/renderer/src/components/native-chat/NativeChatBotCreatedRow.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/renderer/src/components/native-chat/NativeChatOfferActions.tsx` | [03](03-bots-callers-projects-handover.md) |
| M | `src/renderer/src/components/native-chat/NativeChatResolvedView.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/native-chat/NativeChatStructuredSession.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/native-chat/appearance/native-chat-appearance-style.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/appearance/native-chat-appearance.css` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/bot-items/NativeChatBotItemNeedsYouCards.tsx` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/native-chat/bot-items/NativeChatBotItemNoteRow.tsx` | [13](13-needs-you-cards.md) |
| M | `src/renderer/src/components/native-chat/composer/controls/NativeChatComposerActions.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/controls/NativeChatComposerDetails.tsx` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/native-chat/composer/controls/NativeChatComposerWorkspace.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/controls/native-chat-composer-workspace.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/editor/NativeChatComposerField.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/composer/editor/NativeChatSuggestedReplyHint.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/composer/editor/use-native-chat-suggested-reply.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/submit/native-chat-composer-send-state.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/submit/native-chat-structured-user-action.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/submit/use-native-chat-structured-composer-send.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/composer/submit/use-native-chat-structured-composer-transport.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/conversation/projection/use-fork-chat-earlier.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/conversation/slots/native-chat-quiet-turn-rows.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/conversation/slots/native-chat-transcript-slots.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/conversation/turns/NativeChatWorkingStatus.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/native-chat/drafts/native-chat-composer-draft-store.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/host-access/use-native-chat-provisional-launch.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/messages/actions/NativeChatRetryAction.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/messages/actions/NativeChatRewindAction.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/messages/actions/NativeChatRowActionsProvider.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/messages/actions/use-native-chat-message-chain.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/native-chat/messages/actions/use-native-chat-message-redo.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/messages/actions/use-native-chat-rewind.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/messages/rows/NativeChatAgentMessageCard.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/messages/rows/NativeChatQuietAnswerRow.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/native-chat/messages/rows/NativeChatTranscriptRow.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/native-chat-composer-field-props.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/paired-server-asks/NativeChatPairedServerAskStack.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/native-chat/pane/actions/NativeChatContextMenuItems.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/pane/actions/use-native-chat-hand-off.tsx` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/native-chat/pane/actions/use-structured-chat-open-ask.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/pane/actions/use-structured-native-chat-submit-reveal.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/pane/dock/NativeChatStructuredDockFooter.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/native-chat/pane/routing/NativeChatSurfaceHost.tsx` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/native-chat/pane/routing/StructuredAgentSessionPaneOverlayLayer.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/renderer/src/components/native-chat/session/options/controls/NativeChatSessionOptionPickers.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/session/structured/read/structured-agent-session-read-transport-asks.test.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/session/structured/read/structured-agent-session-read-transport.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/session/structured/use-structured-agent-session.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/subagents/use-structured-native-chat-subagents.performance.test.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/subagents/use-structured-native-chat-subagents.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/tools/tasks/dock/WorkerDockFailureStrip.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitActions.tsx` | [04](04-bots-agent-config-memory-fencing.md) |
| M | `src/renderer/src/components/native-chat/usage/NativeChatUsageLimitCard.tsx` | [17](17-merges-and-upstream-sync.md) |
| M | `src/renderer/src/components/native-chat/usage/native-chat-usage-limit-actions-context.ts` | [17](17-merges-and-upstream-sync.md) |
| M | `src/renderer/src/components/native-chat/use-native-chat-structured-session-controller.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/viewport/rail/NativeChatRailMessagePanel.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/native-chat/viewport/virtualization/native-chat-row-height-estimate.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/onboarding/landing/landing-layout.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/onboarding/use-onboarding-flow.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/plugins/list/PluginsSettingsSection.tsx` | [09](09-mobile-app.md) |
| M | `src/renderer/src/components/plugins/presentation/plugin-status-presentation.ts` | [09](09-mobile-app.md) |
| M | `src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultVirtualRow.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/right-sidebar/file-explorer/content-search/SearchResultsPane.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/right-sidebar/hosted-review/provider-actions/hosted-review-sign-in-copy.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/hosted-review/provider-actions/hosted-review-sign-in-copy.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/renderer/src/components/right-sidebar/source-control/commit/bulk-execution-state.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/renderer/src/components/right-sidebar/source-control/commit/use-bulk-actions.test.tsx` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/commit/use-bulk-actions.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/commit/use-discard-confirmation.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/listing/use-file-listing.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/panel/use-panel-model.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/review/create-pr-intent-run-snapshot.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/review/use-create-pr-intent-flows.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/right-sidebar/source-control/review/use-create-pr-intent-run.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/settings/accounts/accounts-claude-search.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/settings/accounts/providers/AntigravityAccountsSection.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| D | `src/renderer/src/components/settings/accounts/providers/AntigravityUsageSetting.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/settings/accounts/running-session-switch-setting.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/settings/appearance/AppearanceInterfaceSection.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/appearance/AppearancePane.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/appearance/AppearanceStatusBarToggles.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/settings/appearance/AppearanceWindowSidebarSection.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/settings/appearance/UiDensitySetting.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/appearance/appearance-search.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/appearance/appearance-status-bar-antigravity-toggle-search.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/settings/appearance/appearance-status-bar-dsh-toggle-search.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/settings/appearance/appearance-status-bar-search.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/settings/appearance/appearance-ui-density-search.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/appearance/chat/AppearanceChatSection.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/appearance/chat/chat-appearance-search.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/bots/BotsSettingsPane.tsx` | [03](03-bots-callers-projects-handover.md) |
| M | `src/renderer/src/components/settings/bots/bot-picture-setting-choices.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/settings/bots/use-bot-picture-look.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/settings/bots/use-bot-picture-setting.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/settings/bots/use-bot-picture-setting.ts` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/settings/chat/ChatSettingsSection.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/settings/chat/ChatSuggestedRepliesSetting.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/components/settings/chat/chat-suggested-replies-search.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/mobile/pairing/MobilePairedDevicesSection.tsx` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/settings/navigation/settings-navigation-interface-sections.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/settings/page/orca-logo-settings-icon.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/settings/page/settings-project-section-renderer.tsx` | [03](03-bots-callers-projects-handover.md) |
| M | `src/renderer/src/components/settings/runtime-environments/pairing/RuntimeAccessGrantList.tsx` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/settings/runtime-environments/pairing/RuntimePairingUrlGenerator.tsx` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/components/sidebar/RevealCurrent.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/sidebar/SidebarBotsSplit.fixture.tsx` | [12](12-mascots-avatars.md) |
| M | `src/renderer/src/components/sidebar/SidebarBotsSplit.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/SidebarSectionHeader.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/chrome/HelpMenuItems.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| A | `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeAgentRowChatMenu.tsx` | [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuPopup.tsx` | [02](02-bots-sidebar-chats.md), [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuView.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-actions/context-menu/worktree-context-menu-policy.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/activity/WorktreeCardAgents.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agent-row.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agents.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/identity/WorktreeLineageToggle.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/slots/WorktreeCardSlot.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/surface/WorktreeCardStatusSlot.tsx` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-agent-row-menu.test.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-surface.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-title-status.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/workspace-card/template/default-workspace-card.json` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/drag/groups.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/drag/worktree-drag-units.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/drag/worktree-sidebar-drop-preview.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/listing/lineage-row-projection.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/listing/render-row.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/listing/use-main-list-model.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/listing/use-section-rows.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/parity/sidebar-list-golden-serialize.test-fixture.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/parity/sidebar-list-parity.test-fixture.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/renderer/src/components/sidebar/worktree-list/rows/ProjectTree.fixture.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx` | [02](02-bots-sidebar-chats.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/rows/indentation.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/rows/lineage-guides-fixture-preview.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/rows/virtual-row-dispatch.tsx` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/viewport/use-row-geometry.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/viewport/use-virtualizer.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/sidebar/worktree-list/viewport/virtual-rows.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/stats/share-card-utils.tsx` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/status-bar/StatusBarSurface.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/StatusBarUsageArea.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/accounts/AntigravityChatSwitcherMenu.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/status-bar/accounts/AntigravitySwitcherMenu.fixture.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/renderer/src/components/status-bar/accounts/AntigravitySwitcherMenu.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/composition/StatusBarVisibilityMenu.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/composition/status-bar-provider-visibility.test.ts` | [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/status-bar/composition/status-bar-provider-visibility.ts` | [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/status-bar/composition/use-status-bar-controller.ts` | [10](10-usage-artifacts-worker-chats.md) |
| D | `src/renderer/src/components/status-bar/usage/AntigravityUsageDisclaimerDialog.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| D | `src/renderer/src/components/status-bar/usage/AntigravityUsageMenu.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| D | `src/renderer/src/components/status-bar/usage/AntigravityUsageNoticeRow.fixture.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| D | `src/renderer/src/components/status-bar/usage/AntigravityUsageNoticeRow.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/StatusBarProviderSegment.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/UsageErrorAlert.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/UsageRosterPanel.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/owner-usage-rate-limits.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/provider-extra-usage-section.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/provider-usage-panel.tsx` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/status-bar/usage/usage-provider-settings-target.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/components/task-page/Frame.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-handler.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-shell.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/terminal-pane/input/file-drop/terminal-drop-shell.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/terminal-pane/input/file-drop/terminal-native-file-drop.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/components/terminal-pane/provider-notices/agent-presence/agent-terminal-presence.test.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/renderer/src/components/terminal-pane/session-continuation/terminal-agent-session-continuation.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/components/ui/button.tsx` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/hooks/theme/use-ui-density.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/i18n/en-runtime-required.json` | [06](06-assistant-asks-safety.md), [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md), [14](14-willy-owner-authority.md) |
| A | `src/renderer/src/i18n/fork-en.json` | [01](01-foundation-fork-store.md), [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [13](13-needs-you-cards.md) |
| M | `src/renderer/src/i18n/i18n.ts` | [01](01-foundation-fork-store.md) |
| M | `src/renderer/src/i18n/locales/de.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/en.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/renderer/src/i18n/locales/es.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/fr.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/ja.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/ko.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/pt.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/ru.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/tr.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/zh-Hant.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/i18n/locales/zh.json` | [08](08-desktop-chat-ux.md), [10](10-usage-artifacts-worker-chats.md), [11](11-audit-and-security-fixes.md), [12](12-mascots-avatars.md) |
| M | `src/renderer/src/lib/agent-session/hibernation/agent-hibernation-pane-eligibility.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/agent-session/launch/structured-agent-session-launch-message.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/lib/bot-host-per-bot-read.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/renderer/src/lib/bot-hosts.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/lib/provider-accounts/account-switch-copy.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/provider-accounts/account-switch-prompt.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/provider-accounts/account-switch-toasts.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/provider-accounts/antigravity-account-switch-sessions.test.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/provider-accounts/antigravity-account-switch-sessions.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/provider-accounts/claude-account-switch-sessions.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/lib/source-control/remote/bitbucket-connect-error-copy.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/renderer/src/popout.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/runtime/agent-orchestration/worker-auto-close.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/renderer/src/space.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/web/main.tsx` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/web/preload-api/host-capabilities/web-mobile-api.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/renderer/src/web/preload-api/preferences/web-preference-normalization.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/web/preload-api/preferences/web-preferences-store.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/src/web/preload-api/preferences/web-settings-api.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/renderer/src/web/preload-api/preferences/web-suggested-reply-settings.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/renderer/web-index.html` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/shared/agent-session/agent-session-wire.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/capabilities/agent-session-runtime-capabilities.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/conversation-context/agent-session-continuation.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/lifecycle/launch/agent-session-caller-env.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle.test.ts` | [14](14-willy-owner-authority.md) |
| M | `src/shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle.ts` | [14](14-willy-owner-authority.md) |
| M | `src/shared/agent-session/lifecycle/rewind/agent-session-rewind-request.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/lifecycle/rewind/agent-session-rewind.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/requests/structured-agent-session-latest-request.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/view/live-read/structured-agent-session-live-read.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/view/live-read/structured-agent-session-subscribe-asks.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-session/view/structured-agent-session-status-block.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/shared/agent-status/presentation/agent-list-status.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/agent-usage/display/usage-provider-windows.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/agent-usage/rate-limits/rate-limit-state-factory.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/agent-usage/rate-limits/rate-limit-types.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/shared/ai-vault/resume/ai-vault-resume-command.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/ai-vault/resume/ai-vault-resume-command.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/shared/app-lifecycle/appearance/ui-density.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/app-lifecycle/identity/app-icon.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/shared/bitbucket/bitbucket-credentials.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/bot-avatar.ts` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/A1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/A1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/A1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/B1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/B1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/B1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/D1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/D1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/D1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/E1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/E1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/E1.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F01-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F01.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F02-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F02.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F03-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F03.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F04-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F04.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F05-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F05.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F06-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F06.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F07-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F07.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F08-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F08.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F09-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F09.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/F1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/F1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/F1.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F10-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F10.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F11-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F11.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F12-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F12.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F13-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F13.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F14-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F14.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F15-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F15.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F16-rim.webp` | [12](12-mascots-avatars.md) |
| A | `src/shared/bot-mascots/F16.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/G1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/G1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/G1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/H1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/H1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/H1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/H2-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/H2.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/H2.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/I1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/I1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/I1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/J1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/J1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/J1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/K2-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/K2.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/K2.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/L2-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/L2.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/L2.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/M1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/M1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/M1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/N1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/N1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/N1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/O1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/O1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/O1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/P3-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/P3.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/P3.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/Q1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/Q1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/Q1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/R3-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/R3.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/R3.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/S2-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/S2.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/S2.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/T1-rim.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/T1.svg` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/T1.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/artist.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/artist.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/detective.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/detective.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/hard-hat.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/hard-hat.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/artist.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/artist.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/detective.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/detective.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/hard-hat.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/hard-hat.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/night-shift.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/night-shift.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/party.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/party.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/reviewer.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/reviewer.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/scientist.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/scientist.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/security.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/security.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/tie.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/large/tie.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/night-shift.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/night-shift.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/party.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/party.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/reviewer.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/reviewer.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/scientist.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/scientist.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/security.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/security.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/artist.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/detective.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/hard-hat.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/night-shift.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/party.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/reviewer.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/scientist.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/security.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/small/tie.webp` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/tie.json` | [12](12-mascots-avatars.md) |
| D | `src/shared/bot-mascots/outfits/tie.webp` | [12](12-mascots-avatars.md) |
| M | `src/shared/bot-runtime-capabilities.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-avatar-color.ts` | [12](12-mascots-avatars.md) |
| D | `src/shared/bots/bot-avatar-outfit-art.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-avatar-outfit.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-chat-tree-model.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/bots/bot-chat-tree.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/bots/bot-create-offer-view.ts` | [14](14-willy-owner-authority.md) |
| M | `src/shared/bots/bot-item-ask-advice.test.ts` | [13](13-needs-you-cards.md) |
| M | `src/shared/bots/bot-item-ask-advice.ts` | [13](13-needs-you-cards.md) |
| A | `src/shared/bots/bot-item-needs-you-card.test.ts` | [13](13-needs-you-cards.md) |
| A | `src/shared/bots/bot-item-needs-you-card.ts` | [13](13-needs-you-cards.md) |
| M | `src/shared/bots/bot-item-note-runs.ts` | [13](13-needs-you-cards.md) |
| M | `src/shared/bots/bot-item-note.ts` | [13](13-needs-you-cards.md) |
| M | `src/shared/bots/bot-item-pending-comments.ts` | [13](13-needs-you-cards.md) |
| M | `src/shared/bots/bot-item-question-answers.ts` | [13](13-needs-you-cards.md) |
| A | `src/shared/bots/bot-legacy-mascot-migration.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-package.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-package.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-proposal.ts` | [12](12-mascots-avatars.md), [14](14-willy-owner-authority.md) |
| M | `src/shared/bots/bot-record-schemas.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-retired-agent-migration.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-sidebar-chat-groups.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/bots/bot-sidebar-older-chats-claims.test.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/bots/bot-sidebar-older-chats.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/bots/bot-sidebar-tree.test.ts` | [17](17-merges-and-upstream-sync.md) |
| M | `src/shared/bots/bot-slack-icon.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-stored-outfit.test.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-template-catalog/coding.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-template-catalog/ops-personal.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-template-catalog/planning.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-template-catalog/releases.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/bots/bot-template-catalog/support.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/connector-bot-slack-contract.ts` | [12](12-mascots-avatars.md) |
| A | `src/shared/fork-assistant/assistant-asks.ts` | [05](05-pairing-and-assistant-core.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/shared/fork-assistant/assistant-propose-params.ts` | [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md) |
| A | `src/shared/fork-assistant/assistant-settings-params.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/bot-chat-project-types.ts` | [02](02-bots-sidebar-chats.md) |
| A | `src/shared/fork-bots/chat-child-work.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/chat-condition-status.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/chat-condition-status.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/chat-nl-commands.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/chat-nl-commands.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/chat-usage-summary.ts` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/shared/fork-bots/fork-bots-settings-params.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/shared/fork-bots/fork-bots-settings-types.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-caller-token-env.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-chat-actions.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-chat-earlier-params.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-chat-earlier.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-chat-redo.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-chat-seed.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-continue-with-model.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-file-chat-types.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-finish-chat.test.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/fork-bots/fork-gated-methods.test.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/shared/fork-bots/fork-gated-methods.ts` | [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [05](05-pairing-and-assistant-core.md), [08](08-desktop-chat-ux.md), [11](11-audit-and-security-fixes.md), [14](14-willy-owner-authority.md) |
| A | `src/shared/fork-bots/fork-hierarchy.test.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-hierarchy.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-memory-sharing-plan.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/shared/fork-bots/fork-memory-sharing-types.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/shared/fork-bots/fork-model-switch.ts` | [04](04-bots-agent-config-memory-fencing.md) |
| A | `src/shared/fork-bots/fork-project-chats-row-type.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-project-computer.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-project-join-card.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-bots/fork-project-room-types.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/fork-pairing/phone-paired-through.ts` | [05](05-pairing-and-assistant-core.md) |
| A | `src/shared/fork-pairing/your-device.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/shared/native-chat/bot-cards/native-chat-bot-card-fields.ts` | [03](03-bots-callers-projects-handover.md) |
| M | `src/shared/native-chat/bot-cards/native-chat-bot-card-kind.ts` | [03](03-bots-callers-projects-handover.md) |
| A | `src/shared/native-chat/input/composer/native-chat-suggested-reply-prefill.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/native-chat/input/queued-messages/queued-message-edit.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/native-chat/settings/native-chat-suggested-replies.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/native-chat/took-over-notice.ts` | [04](04-bots-agent-config-memory-fencing.md), [08](08-desktop-chat-ux.md) |
| A | `src/shared/native-chat/transcript/turns/native-chat-bot-intro-turn.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/native-chat/transcript/turns/native-chat-rewind-eligibility.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/orca-profiles/persisted-ui-state-types.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/orchestration/workers/worker-auto-close.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/plugins/languages/protected-copy-keys.json` | [10](10-usage-artifacts-worker-chats.md) |
| A | `src/shared/plugins/plugin-enabled-status.ts` | [09](09-mobile-app.md) |
| A | `src/shared/remote-runtime/ephemeral-vm-recipes/ephemeral-vm-recipe-process.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/remote-runtime/ephemeral-vm-recipes/ephemeral-vm-recipe-process.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/remote-runtime/host-catalog/runtime-access-grants.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/shared/remote-runtime/rpc/runtime-rpc-envelope.ts` | [05](05-pairing-and-assistant-core.md) |
| M | `src/shared/remote-runtime/session-graph/runtime-mobile-session-tab-contracts.ts` | [08](08-desktop-chat-ux.md), [09](09-mobile-app.md) |
| M | `src/shared/rpc-contract/artifacts/artifacts-params.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/rpc-contract/bot-avatar-params.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/rpc-contract/bots-lifecycle-params.ts` | [12](12-mascots-avatars.md) |
| M | `src/shared/rpc-contract/client-ui/client-settings-params.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/rpc-contract/client-ui/client-ui-params.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/rpc-contract/client-ui/client-ui-status-bar-params.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/rpc-contract/rpc-params-catalog.generated.ts` | [02](02-bots-sidebar-chats.md), [03](03-bots-callers-projects-handover.md), [04](04-bots-agent-config-memory-fencing.md), [06](06-assistant-asks-safety.md), [07](07-assistant-review-routines.md), [08](08-desktop-chat-ux.md), [09](09-mobile-app.md), [10](10-usage-artifacts-worker-chats.md), [12](12-mascots-avatars.md) |
| M | `src/shared/rpc-contract/structured-agent-session/structured-agent-session-subscribe-params.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/settings/default-global-settings.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/settings/global-settings-base.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/settings/global-settings-types.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/settings/host-owned-settings.ts` | [08](08-desktop-chat-ux.md) |
| A | `src/shared/shell/command-resolution/posix-command-path-lookup.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/shell/command-resolution/posix-command-path-lookup.ts` | [11](11-audit-and-security-fixes.md) |
| A | `src/shared/shell/launch/shell-path-quoting.test.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/shell/launch/shell-path-quoting.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/shell/launch/windows-cmd-runner-delayed-launch.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/sidebar-list/hosts/host-section-rows.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/sidebar-list/row-types.ts` | [02](02-bots-sidebar-chats.md) |
| M | `src/shared/status-bar/status-bar-defaults.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/status-bar/status-bar-usage-format.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/terminal/input/image-path-paste.ts` | [11](11-audit-and-security-fixes.md) |
| M | `src/shared/text-generation/text-task-prompt-openings.ts` | [08](08-desktop-chat-ux.md) |
| M | `src/shared/ui-chrome/ui-chrome-types.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `src/shared/worktree/catalog/runtime-worktree-contracts.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `src/shared/wsl-move/wsl-move-ui-dispositions.ts` | [10](10-usage-artifacts-worker-chats.md) |
| M | `tests/e2e/golden-journeys/golden-fresh-profile-terminal.spec.ts` | [15](15-build-ci-packaging-ratchets.md) |
| M | `tests/e2e/workspaces/sidebar/card-title-rename.spec.ts` | [15](15-build-ci-packaging-ratchets.md) |
| A | `tests/tools/benchmarks/startup-budget-check.mjs` | [15](15-build-ci-packaging-ratchets.md) |
| A | `tests/tools/benchmarks/startup-budget.json` | [15](15-build-ci-packaging-ratchets.md) |
| M | `tests/tools/benchmarks/startup-time-bench.mjs` | [15](15-build-ci-packaging-ratchets.md) |
| A | `tests/tools/benchmarks/terminal-main-parse-bench.mjs` | [15](15-build-ci-packaging-ratchets.md) |
