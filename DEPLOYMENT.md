# Deploying Trotter Bot

This is the full guide to setting up Trotter Bot from nothing: Vercel hosts the code, Upstash Redis stores the data, and a Slack app connects it to the workspace. Allow 30–45 minutes.

The live deployment is **https://trotter-bot.vercel.app**. Use this guide to rebuild it, to move it to a new Vercel account or Slack workspace, or to hand it to the next webmaster.

> **Order matters.** Slack checks the bot's web address when you connect it, and that check only passes once Vercel has the Slack keys. Follow the parts in order.

## Before you start

- **GitHub:** you need admin access to the `EWB-Greater-Austin` organization.
- **Slack:** you need permission to install apps in the workspace. If the workspace requires admin approval for apps, a workspace admin has to approve the install in Part 3.
- **Vercel plan:** a free (Hobby) account works. Its terms say it's for personal, non-commercial use, so check that's okay for the chapter, or upgrade the project to Pro. No code changes are needed either way.
  - The repo is **public** on purpose: the free plan can't deploy private repos owned by a GitHub organization.

---

## Part 1: Put the bot on Vercel (about 10 minutes)

1. Go to **vercel.com** and choose **Sign Up → Continue with GitHub**.
2. Click **Add New… → Project**. If `trotter-bot` isn't listed, click **Configure GitHub App** (or **Adjust GitHub App Permissions**). Install Vercel on the **EWB-Greater-Austin** organization and give it access to `trotter-bot`, or to all repositories.
3. Click **Import** next to `trotter-bot` and set:
   - **Framework Preset:** **Other**
   - **Root Directory** and build settings: leave as they are
   - **Environment variables:** skip for now
   - Click **Deploy**.
4. Note the production web address on the project's main page under **Domains**. It's currently `trotter-bot.vercel.app`.
5. **Check:** open `https://YOUR-DOMAIN/api/v1/health`. You should see `{"status":"ok",...}`.

## Part 2: Add the database (about 3 minutes)

1. In the Vercel project, open **Storage → Create Database → Upstash for Redis**. Accept the Upstash terms and choose the **Free** plan.
2. Pick the region closest to your Vercel functions (the default, Washington D.C. / `iad1`, is fine). Name the database `trotter-bot` and create it.
3. When asked which environments to connect, choose **Production** and **Preview**, then **Connect**.
4. **Check:** **Settings → Environment Variables** now lists `KV_REST_API_URL` and `KV_REST_API_TOKEN`. There may be extra Upstash variables; the code accepts either naming (`KV_REST_API_*` or `UPSTASH_REDIS_REST_*`).

## Part 3: Create the Slack app (about 10 minutes)

1. **Put the domain in the manifest.** In `manifest.json`, every Slack URL must be `https://YOUR-DOMAIN/api/slack/events`, in 3 places, with no trailing slash. If your domain changes, update all three, commit, and push.
2. Go to **https://api.slack.com/apps** and choose **Create New App → From a manifest**. Pick the EWB Greater Austin workspace, choose the **JSON** tab, and paste the full contents of `manifest.json`. Click **Next**, then **Create**.
   - A warning that the **request URL isn't verified** is expected. Part 4 fixes it.
3. **Set the picture.** On **Basic Information → Display Information**, upload `assets/trotter-bot-icon.png` as the **App icon** and click **Save Changes**.
   - The manifest has no icon field, so this always has to be done by hand.
   - Slack accepts square PNG, JPG, or GIF images from 512×512 to 2000×2000 pixels.
4. **Copy the Signing Secret.** It's on **Basic Information → App Credentials**: click **Show**, then copy it.
5. **Install the app.** Open **OAuth & Permissions** and click **Install to Workspace**, then **Allow**.
   - The screen lists the bot's permissions: post messages, read the channel list, read member profiles, send DMs, and add `/trotter`.
   - If the workspace requires approval, this sends a request to a workspace admin. Continue once they approve.
6. **Copy the Bot User OAuth Token.** It's on the **OAuth & Permissions** page after installing and starts with `xoxb-`.
7. **Find your member ID.** In Slack, click your profile picture, then **Profile**, then the **⋮** menu, then **Copy member ID**. It looks like `U0123ABCD`.

## Part 4: Connect Slack and Vercel (about 5 minutes)

1. In Vercel, open **Settings → Environment Variables** and add these for **Production** and **Preview**. Tick **Sensitive** for the first two.

   | Name                   | Value                                                     |
   | ---------------------- | --------------------------------------------------------- |
   | `SLACK_BOT_TOKEN`      | the `xoxb-…` token                                        |
   | `SLACK_SIGNING_SECRET` | the signing secret                                        |
   | `OWNER_SLACK_ID`       | your member ID. This person is always a Trotter Bot admin |

2. **Redeploy.** Changed variables only apply to new deployments. Open **Deployments**, find the latest one, open its **⋯** menu, and choose **Redeploy**.
3. **Verify the address in Slack.** On api.slack.com, open **Event Subscriptions** and click **Retry** next to the Request URL (or **Change**, then re-enter it). It should show **Verified ✓**. Click **Save Changes** if it appears.
4. **Check the schedules.** In Vercel, open the project's **Schedules** tab. `hourly` and `monthly` should both be **active**.

## Part 5: Set it up in Slack (about 5 minutes)

1. **Invite the bot.** In the channel for birthday messages, type `/invite @Trotter Bot`.
2. **Open its Home tab.** In Slack's sidebar, under **Apps**, click **Trotter Bot**. If it isn't listed, find it with search or **+ Add apps**. Then open the **Home** tab. You should see the 🐴 header, the Birthdays panel, and the Admins panel.
3. Click **Edit settings**. Choose the channel and the time (9:00 AM Central by default), adjust the message (it must contain `{user}`), and save.
4. Click **Send test message**. A test post should appear in the channel, and the bot will DM you a confirmation.
5. Add each member with **Add / change birthday**. Add co-admins with **Manage admins**.

## Part 6: Test a real birthday post (optional, 5 minutes)

1. Add a birthday for yourself dated **today**.
2. In **Edit settings**, set the time to the current hour or earlier.
3. In Vercel, open **Schedules → hourly → Run Schedule**. The message should post within seconds.
   - Running it again won't post again. Each person gets at most one message per day.
4. Afterwards, remove the test birthday or fix the date, and put the time back. If you leave it alone, the hourly run would post it on its own at the next hour, up to 15 minutes late on the free plan.
5. You can also try **Schedules → monthly → Run Schedule**, which DMs each admin this month's preview. It won't stop next month's preview from going out.

---

## Day-to-day workflow

| Branch | What it does                                                                               |
| ------ | ------------------------------------------------------------------------------------------ |
| `dev`  | Each push creates a **Preview** deployment. Slack isn't connected to it.                   |
| `main` | Each push or merge updates the live bot at `trotter-bot.vercel.app`, which Slack talks to. |

- GitHub Actions runs lint, the type check, and the tests on every push and pull request (`.github/workflows/ci.yml`).
- Changing environment variables requires a **redeploy**.
- If a change adds Slack scopes, slash commands, or event types:
  1. Update `manifest.json`.
  2. On api.slack.com, open **App Manifest**, paste the new manifest, and save.
  3. **Reinstall** the app from **OAuth & Permissions** when Slack asks.

## Moving or handing off

- **New Vercel account or domain:** repeat Parts 1–2. Then update the 3 URLs in `manifest.json`, paste the manifest into the existing Slack app (**App Manifest**), and repeat Part 4.
  - **Data warning:** a new Upstash database starts empty, so birthdays and settings don't carry over unless you reconnect the old database.
- **New owner:** change `OWNER_SLACK_ID` in Vercel and redeploy. The old owner stays an admin only if they're on the saved admin list.
- **Rotating secrets:** on api.slack.com, regenerate the signing secret under **Basic Information → App Credentials**. To get a new token, use **OAuth & Permissions → Revoke All OAuth Tokens**, then reinstall. Update the Vercel variables and redeploy.

If something goes wrong, see [DEBUG.md](DEBUG.md).
