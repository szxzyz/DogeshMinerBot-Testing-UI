# Changelog

## UI Migration from tone-bucket

### Phase 1 — Repository setup (2026-12-16)
- Created `szxzyz/DogeshMinerBot` from `szxzyz/cloverbounty` branch `PR-GIGA` (base commit `f5a34e0`), preserving the complete Git history of that branch.
- Working branch: `feat/ui-migration`. Nothing was pushed to `main`; both source repositories were left untouched.

### Phase 2 — Loading screen copied from tone-bucket (2026-12-17)
- **Components copied:** `LoadingFallback` from `tone-bucket/client/src/App.tsx`, verbatim (including the `axn-dot-bounce`, `axn-text-shimmer` and `axn-logo-glow` keyframes), added as `client/src/components/LoadingScreen.tsx`.
- **Assets added:** `client/public/axionet-logo-new.webp` (same file as the reference repository).
- **Files modified:** `client/src/App.tsx` — the membership-loading and Telegram-authentication splash states now render `<LoadingFallback />` instead of the old `swagbux-splash` markup; `client/index.html` — removed the inline pre-React loader so the React loading screen is the only one, matching the reference.
- **Tests performed:** `pnpm check` (tsc) passes; `pnpm build` (vite + esbuild) passes.
- **Known issues:** No browser is available in this environment, so the loading screen could not be visually tested or screenshotted; verification is build/type-check only.

## Unreleased (PR-GIGA)

### Added
- **Telegram-only access protection (dynamic launch config):** the access screen resolves the official launch URL from the new public GET /api/config/telegram-launch endpoint (bot username via Bot API getMe, Mini App short name from TELEGRAM_MINIAPP_SHORT_NAME/TELEGRAM_WEBAPP_NAME). QR and button share the exact same URL, regenerate on config change, and show a clear fallback when configuration is missing or invalid. No domain, username or URL is hardcoded in the frontend. opening the app outside the Telegram Mini App environment (no signed initData) now renders a dedicated access screen (SwagBux branding, QR code + "Open in Telegram" button for the official https://t.me/<bot>/MyWAdz Mini App URL) instead of the application. The app itself and all protected APIs remain gated by server-side initData validation; development mode without a bot token keeps its documented test bypass.

### Removed
- **Leaderboard / Rank system** (complete feature removal):
  - Frontend: `pages/Leaderboard.tsx`, `components/AdWatchContestSection.tsx`, `components/ReferralContestSection.tsx`, dead `components/GiveawaysSection.tsx`; `/leaderboard` route; Rank bottom-nav tab; Home "View ranks" button.
  - Backend: `/api/leaderboard/{monthly,weekly,ad-watch-weekly,referral}` endpoints, `/api/admin/contest-settings` GET/POST, weekly and monthly Ad Watch contest settlement functions, referral-contest settlement and monthly leaderboard Telegram messages, contest snapshot job, contest settings in the public settings response.
  - Scheduled jobs: the two 5-minute contest settlement intervals in `server/index.ts`.
  - Rewards: no background process can issue contest prizes any more. Previously credited rewards remain in the earnings ledger and transaction history (nothing deleted or reversed).
  - Database: `users.weekly_stars` column removed from the schema and migration (existing data is not dropped automatically beyond the additive `DROP COLUMN IF EXISTS` statement).
  - Admin: Contest tab, contest settings UI and "Reset weekly stars" control removed.
  - `shared/constants.ts`: contest prize/threshold constants removed.

### Preserved
- Referral system (join/activation rewards, L1 commissions), GRAM earnings, ad rewards, tasks, withdrawals, TON deposits, membership verification, mini games.
- Inert translation strings for the removed leaderboard remain in `useLanguage.tsx` (data only, no code path uses them).
- History title mapping for historical `*contest*` earning rows stays so past entries still display correctly.
