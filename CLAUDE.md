# CLAUDE.md

Trotter Bot is the EWB Greater Austin Slack bot. It's written in TypeScript with Bolt, runs as Vercel Functions, and stores its data in Upstash Redis. The workspace has a single bot token, so there is no OAuth.

## Commands

- `npm test` runs Vitest. `npx vitest run src/features/birthdays` runs one folder.
- `npm run typecheck` runs `tsc --noEmit`.
- `npm run lint` runs ESLint and the Prettier check. `npm run format` fixes formatting.

## Architecture

- `api/` holds the Vercel function entrypoints and nothing else. Each one calls into `src/runtime.ts`.
  - `api/slack/events.ts` is the single Slack endpoint for events, interactivity, and the `/trotter` slash command.
  - `api/jobs/hourly.ts` and `api/jobs/monthly.ts` are private `handleSchedule` functions. Their schedules are in `vercel.json` (`schedule/v1beta` trigger, America/Chicago). Never add routes to them or turn them into `path` schedules.
- `src/core/` is the feature-agnostic framework.
  - `feature.ts` defines the `Feature` contract.
  - `services.ts` builds the admin checks and home refresh.
  - `home.ts` composes the App Home tab from each feature's `homeSection`.
  - `commands.ts` routes `/trotter <sub>`.
  - `jobs.ts` runs each feature's hourly and monthly jobs.
  - `store.ts` has the `KeyValueStore` interface, `RedisStore`, `MemoryStore` for tests, and `scoped()`.
  - `auth.ts` combines `OWNER_SLACK_ID` with the stored admins.
  - `admins.ts` is the built-in admin-management feature.
- `src/features/<id>/` holds one folder per feature, registered in `src/features/index.ts`.
- `assets/trotter-bot-icon.png` is the Slack app icon. It is uploaded by hand on api.slack.com because the manifest has no icon field.

## Conventions

- ESM with `NodeNext` resolution. Relative imports must end in `.js`.
- Keep pure logic (`logic.ts`) separate from Slack I/O (`handlers.ts`, `jobs.ts`) and storage (`repo.ts`). Unit-test the logic, and test jobs with `MemoryStore` plus a fake client.
- Prefix action, view, and callback IDs with the feature id (`birthdays:add`). Every input element uses `action_id: "value"`, and `block_id` tells inputs apart.
- Check `ctx.isAdmin()` on the server in every mutating handler. Hiding buttons is not enough.
- Scheduled work must be idempotent: claim a marker with `store.claim()` before acting. Skip stale runs by comparing `scheduledAt` with now.
- Call `ack()` within 3 seconds. Validate modal input with `ack({ response_action: "errors", ... })`.
- Times are Central (`TIMEZONE` in `src/config.ts`), and `src/core/time.ts` converts them.
- If a change needs a new bot scope, update `manifest.json` and remind the user to reinstall the Slack app.
