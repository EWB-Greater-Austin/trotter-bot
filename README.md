# trotter-bot

---

Trotter Bot is the EWB Greater Austin Slack bot, built so new features can plug in over time.

## Current Functionality

Admins record members' birthdays (month and day) from the bot's Home tab in Slack. Each day, at a time admins choose, Trotter Bot posts a happy-birthday message in a channel they choose. Admins also get a DM on the 1st of each month listing that month's birthdays.

## Stack

- TypeScript (Node.js 24)
- [Slack Bolt for JavaScript](https://docs.slack.dev/tools/bolt-js/) with [`@vercel/slack-bolt`](https://www.npmjs.com/package/@vercel/slack-bolt)
- Vercel Functions and [Vercel Schedules](https://vercel.com/docs/schedules)
- Upstash Redis (through the Vercel Marketplace)
- Vitest, ESLint, Prettier

### API Spec

| HTTP Verb | Endpoint            | Purpose                                                              |
| --------- | ------------------- | -------------------------------------------------------------------- |
| `POST`    | `/api/slack/events` | Receives Slack events, button clicks, modal submits, and `/trotter`  |
| `GET`     | `/api/v1/health`    | Health check                                                         |
| (private) | `api/jobs/hourly`   | Runs every hour on a Vercel schedule and posts today's birthdays     |
| (private) | `api/jobs/monthly`  | Runs at 9 AM Central on the 1st and DMs admins the month's birthdays |

The two job functions have no public URL. Only Vercel's scheduler can call them (see `schedules` in `vercel.json`).

## Env Variables

| Variable Name          | Description                                                                   | Expected Value for Local Development |
| ---------------------- | ----------------------------------------------------------------------------- | ------------------------------------ |
| `SLACK_BOT_TOKEN`      | Bot token from **OAuth & Permissions** on api.slack.com                       | `xoxb-...`                           |
| `SLACK_SIGNING_SECRET` | Signing secret from **Basic Information** on api.slack.com                    | `your-signing-secret`                |
| `OWNER_SLACK_ID`       | Your Slack member ID. This user is always an admin                            | `U0123456789`                        |
| `KV_REST_API_URL`      | Upstash Redis REST URL (added automatically by the Marketplace integration)   | `https://your-db.upstash.io`         |
| `KV_REST_API_TOKEN`    | Upstash Redis REST token (added automatically by the Marketplace integration) | `your-token`                         |

To find your member ID in Slack, click your profile picture, choose **Profile**, open the **⋮** menu, and pick **Copy member ID**.

## How To Run

> For the full step-by-step setup see **[DEPLOYMENT.md](DEPLOYMENT.md)**. For troubleshooting see **[DEBUG.md](DEBUG.md)**.

### 1. Get the code

```bash
git clone git@github.com:EWB-Greater-Austin/trotter-bot.git
cd trotter-bot
npm install
```

### 2. Deploy to Vercel

1. In Vercel, choose **Add New → Project** and import `EWB-Greater-Austin/trotter-bot`. Keep the defaults and deploy. Note the production domain, for example `trotter-bot.vercel.app`.
2. In the project, open **Storage → Marketplace → Upstash → Redis** and connect a free database to the project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.

### 3. Create the Slack app

1. Edit `manifest.json` and replace `YOUR-VERCEL-DOMAIN` (it appears 3 times) with your Vercel domain.
2. Go to <https://api.slack.com/apps>, then **Create New App → From a manifest**, pick the workspace, and paste `manifest.json`.
3. Set the bot's picture. On **Basic Information → Display Information**, upload `assets/trotter-bot-icon.png` as the **App icon** and save. A Slack manifest can't include an icon, so this is a manual step. The file must be a square PNG/JPG/GIF between 512×512 and 2000×2000 pixels.
4. Choose **Install to Workspace** and approve.
5. Copy the **Bot User OAuth Token** (OAuth & Permissions) and the **Signing Secret** (Basic Information).

### 4. Connect them

1. In Vercel, go to **Settings → Environment Variables** and add `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, and `OWNER_SLACK_ID`. Then redeploy.
2. On api.slack.com, open **Event Subscriptions**. If the request URL shows as unverified, click **Retry**.
3. Open the Vercel project's **Schedules** tab and confirm that `hourly` and `monthly` are active.

### 5. Use it

1. In Slack, open the birthday channel and type `/invite @Trotter Bot`.
2. Find **Trotter Bot** under **Apps** in the sidebar and open its **Home** tab.
3. Click **Edit settings** to choose the channel, time, and message. Then use **Add / change birthday** for each member.
4. Click **Send test message** to check that posting works.

`/trotter help` lists the commands. `/trotter birthdays` opens the birthday settings.

### Local development

Copy `.env.example` to `.env.local`, fill it in, and run `npx vercel dev`. Slack needs a public URL, so either expose the local server with a tunnel such as `ngrok http 3000` or point a second Slack app at a Vercel Preview deployment.

To trigger a job by hand:

```bash
npx vercel schedules invoke hourly --local   # while `vercel dev` is running
npx vercel schedules invoke hourly           # production
npx vercel schedules executions list hourly --since 7d
```

### Test

```bash
npm test
npm run typecheck
```

### Lint

```bash
npm run lint     # ESLint + Prettier check
npm run format   # auto-fix formatting
```

## Adding a feature

Each feature lives in its own folder under `src/features/` and exports a `Feature` (see `src/core/feature.ts`). A feature can provide:

- `register(app, ctx)`: Slack listeners for buttons, modals, and events. Prefix action IDs with the feature id, e.g. `myfeature:do_thing`.
- `homeSection(ctx)`: the feature's panel on the Home tab. `ctx.admin` says whether the viewer is an admin.
- `commands`: subcommands under `/trotter`.
- `jobs.hourly` and `jobs.monthly`: code to run on the shared schedules.
- `ctx.store`: key-value storage that's already scoped to the feature.

To turn a feature on, add it to the list in `src/features/index.ts`. If a new feature needs extra Slack permissions, add the scopes to `manifest.json`, update the app on api.slack.com, and reinstall it.
