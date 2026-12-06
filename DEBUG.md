# Debugging Trotter Bot

Common problems, where to look, and how to fix them. For setup steps, see [DEPLOYMENT.md](DEPLOYMENT.md).

## Where to look first

| What you want to know                                 | Where to look                                                                                                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Is the deployment up?                                 | Open `https://trotter-bot.vercel.app/api/v1/health`. It should return `{"status":"ok",...}`.                                                              |
| What happened when someone clicked or typed in Slack? | Vercel → project → **Logs**, filtered to `/api/slack/events`. Bolt logs every error with the Slack error code.                                            |
| Did a scheduled job run, and did it fail?             | Vercel → **Schedules** → `hourly` or `monthly` → execution history. A failed run shows as `500`; its log line says which feature or person failed.        |
| What's stored?                                        | Upstash console (Vercel → **Storage** → the database → **Open in Upstash**) → **Data Browser**. Key names are listed below.                               |
| Is the Slack app wired correctly?                     | api.slack.com/apps → Trotter Bot: **Event Subscriptions** (must be Verified), **Interactivity & Shortcuts**, **Slash Commands**, **OAuth & Permissions**. |

### Stored data (Upstash keys)

| Key                                     | Contents                                                                                  |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `birthdays:settings`                    | JSON: `channelId`, `sendHour` (0–23, Central time), `template`, `enabled`                 |
| `birthdays:entries`                     | Hash: Slack user ID → `MM-DD`                                                             |
| `birthdays:sent:<YYYY-MM-DD>:<userId>`  | "Already posted" marker for one person on one day. Expires after 2 days.                  |
| `birthdays:preview:<YYYY-MM>:<adminId>` | "Monthly preview sent" marker for one admin. Expires after 40 days.                       |
| `core:admins`                           | JSON list of admin user IDs. The owner comes from `OWNER_SLACK_ID` and isn't stored here. |

You can edit these in the Data Browser in an emergency, but the Home tab is safer.

---

## Slack connection problems

| Symptom                                                                   | Cause                                                                                                                          | Fix                                                                                                                                                            |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Event Subscriptions URL won't verify                                      | `SLACK_BOT_TOKEN` or `SLACK_SIGNING_SECRET` missing or wrong, the app wasn't redeployed after adding them, or the URL is wrong | Check both variables in Vercel, **Redeploy**, then click **Retry**. The URL must be exactly `https://trotter-bot.vercel.app/api/slack/events`.                 |
| Home tab is blank or says "under construction"                            | Slack isn't delivering `app_home_opened` because Event Subscriptions isn't verified, or the event was removed                  | Verify the URL (above). Check that `app_home_opened` is listed under **Subscribe to bot events**.                                                              |
| Buttons, modals, or `/trotter` show `dispatch_failed` or "didn't respond" | The function errored or took over 3 seconds                                                                                    | Check Vercel **Logs** for the error. A one-off failure is usually a cold start; try again. If it repeats, the log names the cause.                             |
| Logs show `invalid_auth`, `token_revoked`, or `not_authed`                | The bot token is wrong, or it was revoked or rotated                                                                           | Copy the current token from **OAuth & Permissions**, update `SLACK_BOT_TOKEN`, and redeploy. If the app was uninstalled, reinstall it first.                   |
| `/api/slack/events` returns `401` with a signature error in the logs      | `SLACK_SIGNING_SECRET` doesn't match the app                                                                                   | Copy it again from **Basic Information → App Credentials**, update it, and redeploy.                                                                           |
| Logs show `missing_scope`                                                 | Code needs a permission the installed app doesn't have                                                                         | Add the scope to `manifest.json`, paste the manifest under **App Manifest**, and **reinstall** the app.                                                        |
| `/trotter` says "not a valid command"                                     | The slash command was removed, or the app isn't installed                                                                      | Check **Slash Commands** on api.slack.com and that the app is installed.                                                                                       |
| Everything broke after a Vercel domain change                             | Slack still points at the old URL                                                                                              | Update the 3 URLs in `manifest.json`, paste the manifest under **App Manifest**, then re-verify.                                                               |
| A Preview deployment rejects Slack with a Vercel login page               | Vercel Deployment Protection covers Preview URLs                                                                               | Point Slack only at production. To test a preview, use a second Slack app and turn off protection for that preview, or use `vercel dev` with a tunnel (below). |

## Permission problems

| Symptom                                              | Cause                                                                                        | Fix                                                                                                                 |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| You don't see **Edit settings** or **Manage admins** | You aren't an admin. `OWNER_SLACK_ID` is wrong, or you aren't on the saved list              | Check `OWNER_SLACK_ID` is your member ID (Profile → ⋮ → **Copy member ID**), then redeploy and reopen the Home tab. |
| Someone else got locked out of admin                 | They were removed from the admin list                                                        | The owner can add them back with **Manage admins**.                                                                 |
| A modal says "Only Trotter Bot admins can do this."  | The person isn't an admin. The server rejects the change even if they somehow had the button | Working as intended. Add them as an admin if they should have access.                                               |

## Birthday post problems

Work through these in order when a birthday wasn't posted.

1. **Is it on?** The Home tab status should say **On** and show a channel.
2. **Is the bot in the channel?** Run `/invite @Trotter Bot` in the channel. **Send test message** confirms this; when it fails, the bot DMs you the Slack error code.
3. **Is the date right?** Check the person's entry on the Home tab. Dates are month/day in **Central time**.
4. **Did the job run?** Vercel → **Schedules** → `hourly` should show a run every hour. If it's missing or inactive, enable it in the Schedules tab.
5. **Did it fail?** Open the failed execution's log. The run is marked failed when any post fails, and failed posts are retried on the next hourly run.

| Symptom                                               | Cause                                                                                                                                 | Fix                                                                                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Post came 1–15 minutes after the hour                 | Vercel adds random delay (jitter) to scheduled runs: always 15 minutes on Hobby, 1 minute on Pro by default                           | Expected. Upgrade to Pro for tighter timing.                                                                              |
| Post came a few hours later than the set time         | The send-hour run failed or was skipped, and a later hourly run caught up. Each run after the send hour posts anything not yet posted | Check the earlier executions for errors. Catch-up is on purpose, so nobody is missed.                                     |
| Birthday added after the send time still posted today | Same catch-up behavior                                                                                                                | Expected.                                                                                                                 |
| Nobody was posted after an outage                     | Runs delivered more than 2 hours late are skipped, to avoid stale posts                                                               | Run **Schedules → hourly → Run Schedule** by hand. If it's still the same day, it posts anything missed.                  |
| Logs show `not_in_channel` or `channel_not_found`     | The bot was removed from the channel, or the channel was archived or deleted                                                          | Re-invite the bot or pick a new channel in **Edit settings**. Saving settings checks that the bot is a member.            |
| Logs show `is_archived`                               | The channel was archived                                                                                                              | Pick a new channel.                                                                                                       |
| A member wasn't posted and there's no error           | Their Slack account is deactivated, so they're skipped on purpose, or their entry is invalid                                          | Check the account. Re-save the birthday from the Home tab.                                                                |
| Feb 29 birthday posted on Feb 28                      | Non-leap years celebrate Feb 29 birthdays on Feb 28                                                                                   | Expected. Leap years post on Feb 29.                                                                                      |
| Time looks one hour off around March or November      | Times follow Central time, including daylight saving                                                                                  | Expected. If it's off by more, check `TIMEZONE` in `src/config.ts` and the `timezone` field in `vercel.json`.             |
| Need to re-send today's message (e.g. it was deleted) | The "already posted" marker blocks a second post                                                                                      | Delete `birthdays:sent:<today>:<userId>` in the Upstash Data Browser, then **Run Schedule** for `hourly`.                 |
| An admin didn't get the monthly preview               | They became an admin after it ran, or the run failed                                                                                  | Check `monthly` executions. To resend, delete `birthdays:preview:<YYYY-MM>:<adminId>` and **Run Schedule** for `monthly`. |

## Settings form errors

| Message                                        | Meaning                                                      |
| ---------------------------------------------- | ------------------------------------------------------------ |
| "Trotter Bot isn't in that channel yet…"       | Run `/invite @Trotter Bot` in that channel, then save again. |
| "Trotter Bot can't see that channel…"          | It's a private channel the bot isn't in. Invite it first.    |
| "Include {user} so the person gets mentioned." | The message template must contain `{user}`.                  |
| "That day doesn't exist in the chosen month."  | For example, April 31. Feb 29 is allowed.                    |

## Storage problems

| Symptom                                                         | Cause                                                                     | Fix                                                                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Logs show `[Upstash Redis] Unable to find environment variable` | The database isn't connected to this environment                          | Vercel → **Storage** → the database → **Projects**: connect it to Production (and Preview), then redeploy. |
| Logs show `ERR max daily request limit exceeded` or similar     | The free Upstash plan's limit was reached (very unlikely at chapter size) | Check usage in the Upstash console. Upgrade or wait for the reset.                                         |
| Birthdays disappeared                                           | The project was connected to a different (empty) database                 | Reconnect the original database under **Storage**. Data stays in Upstash until the database is deleted.    |

---

## Debugging tools

### Vercel CLI (optional)

```bash
npm i -g vercel
vercel login
vercel link                                   # once, inside the repo
vercel logs trotter-bot.vercel.app            # stream production logs
vercel schedules list
vercel schedules executions list hourly --since 7d
vercel schedules invoke hourly                # run it now in production
vercel env ls                                 # check which variables are set
```

### Running locally

1. `cp .env.example .env.local` and fill it in, or run `vercel env pull .env.local` once the project is linked.
2. `vercel dev` starts the app on `http://localhost:3000` with a local scheduler.
3. Slack needs a public URL. Use a tunnel such as `ngrok http 3000`, and point a **separate test Slack app** at `https://<tunnel>/api/slack/events`. Don't repoint the production app.
4. Trigger jobs with `vercel schedules invoke hourly --local` in a second terminal.

Local runs use whichever Redis the variables point to. Pulled production variables mean you're editing **production data**.

### Tests

```bash
npm test            # unit tests: dates, leap years, jobs, Home tab, Slack signature checks
npm run typecheck
npm run lint
```

When fixing a bug, add a test that reproduces it first. The jobs tests (`src/features/birthdays/jobs.test.ts`) show how to fake Slack and storage.

## Still stuck?

Collect the following, then ask a fellow admin or open an issue in the repo:

- The time it happened
- The Vercel log lines, with tokens redacted
- The schedule execution ID, if a job was involved
- What you clicked or typed

Never paste `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, or Upstash tokens into an issue or chat.
