# CLAUDE.md

Trotter Bot is the EWB Greater Austin Slack bot. It's written in TypeScript with Bolt, runs as Vercel Functions, and stores its data in Upstash Redis. The workspace has a single bot token, so there is no OAuth. Production is at https://trotter-bot.vercel.app.

- [DEPLOYMENT.md](DEPLOYMENT.md): setup from nothing, the branch workflow, and handoff
- [DEBUG.md](DEBUG.md): symptoms, Redis key layout, and fixes
- [README.md](README.md): overview and how to add a feature

Keep these docs in sync with the code. If you change a stored key, a setting, a schedule, a scope, or a setup step, update DEBUG.md and DEPLOYMENT.md in the same change.

### Keep this file up to date

Update this CLAUDE.md in the same change whenever something happens that a future session would need to know. That includes:

- a new or removed feature, module, or folder (update **Architecture**)
- a new convention, pattern, or command (update **Conventions** or **Commands**)
- a decision the user makes, and why (add it to **Decisions and context**)
- a change to hosting, deployment, scheduling, Slack app config, permissions, or the branch workflow

When an existing entry becomes wrong, rewrite or remove it. Don't add a contradicting line. Keep entries short and record the _why_. Leave out anything git history, the code, or the other docs already make obvious. Skip one-off details that don't matter beyond the current task. After updating this file, briefly tell the user what changed.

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

## Decisions and context

- **Hosting:** Vercel + Bolt was chosen over Google Apps Script, even though the chapter's other tools are GAS. Slack needs a reply within 3 seconds, which GAS cold starts can't reliably meet, and modals depend on that.
- **Repo:** `EWB-Greater-Austin/trotter-bot` is **public**, matching the org's other repos. It has to be: Vercel's Hobby plan can't deploy private repos owned by a GitHub organization. Never commit secrets; `.env*` is gitignored except `.env.example`.
- **Branches:** `main` is production (it auto-deploys and Slack points at it). `dev` gets Preview deploys. Keep `dev` in sync with `main`. CI (`.github/workflows/ci.yml`) runs lint, typecheck, and tests.
- **Permissions:** a configured admin list. `OWNER_SLACK_ID` (env) is always an admin so the owner can't be locked out; other admins live in `core:admins`. Members can view, but not edit, their own birthday.
- **Birthday rules:**
  - Month and day only (`MM-DD`), with Feb 29 celebrated on Feb 28 in non-leap years.
  - The send hour and message template (which must contain `{user}`) are set from the Home tab. Times are always Central.
  - The hourly job posts once the send hour has passed. Later hourly runs catch up anything missed, using a per-person, per-day claim marker; failed posts release the marker so the next run retries.
  - Runs delivered more than 2 hours late are skipped. Deactivated members are skipped.
  - The monthly job DMs each admin a preview at 9 AM Central on the 1st.
- **Scheduling:** Vercel Schedules (`schedules` in `vercel.json`, function targets), not legacy `crons`. Never rename the `hourly` or `monthly` schedules, because renaming resets their state and history. On Hobby, runs may arrive up to 15 minutes late (jitter).
- **Slack app:** defined by `manifest.json`. All URLs point to `/api/slack/events`. The app icon (`assets/trotter-bot-icon.png`, a recolored Slackbot avatar the owner chose to use) is uploaded by hand under Basic Information, because manifests can't set icons. Slack icons must be square, 512–2000px.
- **Setup order:** Slack verifies the request URL by calling the deployment, which only works once `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET` are set and the app is redeployed. So the order is: create and install the Slack app, set the env vars, redeploy, then verify the URL.
- **Upstash replies are raw:** `getStore()` sets `automaticDeserialization: false`, so the client returns raw REST replies. For example, `HGETALL` returns a flat `[field, value, …]` array, which `hashReplyToRecord()` turns into an object. `MemoryStore` hides this, so any change to `RedisStore` must pass `src/core/store.test.ts`, which runs the real client against a fake Upstash API. (This once caused "2 birthdays on file" for one entry and broke Remove.)
- **Testing:** tests never call Slack or Redis. Use `MemoryStore`, fake clients, and `createApp(..., { tokenVerificationEnabled: false })` for signed-request tests.
- **Pushing:** creating repos or pushing to the org may need explicit approval in Claude Code. Ask the user rather than working around a blocked command.
