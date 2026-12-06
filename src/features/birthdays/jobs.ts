import type { JobContext } from "../../core/feature.js";
import { dateKey, localTime, pad2 } from "../../core/time.js";
import { TIMEZONE } from "../../config.js";
import { birthdaysInMonth, birthdaysOn, isSendTime, renderTemplate } from "./logic.js";
import { BirthdayRepo } from "./repo.js";
import { previewText } from "./views.js";

/** Skip runs delivered long after their slot (e.g. catch-up after an outage). */
const MAX_LATENESS_MS = 2 * 60 * 60 * 1000;

function isStale(scheduledAt: Date, now: Date): boolean {
  return now.getTime() - scheduledAt.getTime() > MAX_LATENESS_MS;
}

async function isActiveUser(ctx: JobContext, userId: string): Promise<boolean> {
  try {
    const { user } = await ctx.client.users.info({ user: userId });
    return !!user && !user.deleted;
  } catch {
    return false;
  }
}

/**
 * Hourly: once the configured hour has arrived (Central time), post a message for each
 * person whose birthday is today. A per-person marker makes sure nobody gets two posts,
 * and a failed post is retried on the next hourly run.
 */
export async function postTodaysBirthdays(ctx: JobContext, now = new Date()): Promise<void> {
  if (isStale(ctx.scheduledAt, now)) return;
  const repo = new BirthdayRepo(ctx.store);
  const settings = await repo.getSettings();
  if (!settings.enabled || !settings.channelId) return;

  const today = localTime(ctx.scheduledAt, TIMEZONE);
  if (!isSendTime(today.hour, settings.sendHour)) return;

  const userIds = birthdaysOn(await repo.getEntries(), today);
  const key = dateKey(today);
  const failures: string[] = [];
  for (const userId of userIds) {
    if (!(await repo.claimMessage(key, userId))) continue;
    try {
      if (!(await isActiveUser(ctx, userId))) continue;
      await ctx.client.chat.postMessage({
        channel: settings.channelId,
        text: renderTemplate(settings.template, userId),
      });
      ctx.logger.info(`Posted birthday message for ${userId} on ${key}`);
    } catch (error) {
      await repo.releaseMessage(key, userId);
      ctx.logger.error(`Birthday post failed for ${userId}`, error);
      failures.push(userId);
    }
  }
  if (failures.length) throw new Error(`Birthday posts failed for ${failures.join(", ")}`);
}

/** Monthly: DM every admin the list of birthdays coming up this month. */
export async function sendMonthlyPreview(ctx: JobContext, now = new Date()): Promise<void> {
  if (isStale(ctx.scheduledAt, now)) return;
  const repo = new BirthdayRepo(ctx.store);
  const today = localTime(ctx.scheduledAt, TIMEZONE);
  const list = birthdaysInMonth(await repo.getEntries(), today.year, today.month);
  const text = previewText(today.month, list, await repo.getSettings());
  const monthKey = `${today.year}-${pad2(today.month)}`;

  for (const adminId of await ctx.getAdmins()) {
    if (!(await repo.claimPreview(monthKey, adminId))) continue;
    await ctx.client.chat.postMessage({ channel: adminId, text });
  }
}
