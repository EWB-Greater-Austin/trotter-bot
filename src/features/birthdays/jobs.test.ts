import { describe, expect, it, vi } from "vitest";
import type { JobContext } from "../../core/feature.js";
import { MemoryStore } from "../../core/store.js";
import { postTodaysBirthdays, sendMonthlyPreview } from "./jobs.js";
import { BirthdayRepo } from "./repo.js";

// 2027-03-14 15:00 UTC = 10:00 CDT in Chicago.
const MARCH_14_10AM = new Date("2027-03-14T15:00:00Z");

function setup(options: { postFails?: boolean; deleted?: string[] } = {}) {
  const store = new MemoryStore();
  const postMessage = vi.fn(async () => {
    if (options.postFails) throw new Error("boom");
    return { ok: true };
  });
  const usersInfo = vi.fn(async ({ user }: { user: string }) => ({
    user: { id: user, deleted: options.deleted?.includes(user) ?? false },
  }));
  const ctx = {
    store,
    client: { chat: { postMessage }, users: { info: usersInfo } },
    logger: { info: vi.fn(), error: vi.fn() },
    scheduledAt: MARCH_14_10AM,
    isAdmin: vi.fn(),
    getAdmins: vi.fn(async () => ["UADMIN1", "UADMIN2"]),
    refreshHome: vi.fn(),
  } as unknown as JobContext;
  return { ctx, store, repo: new BirthdayRepo(store), postMessage };
}

async function configure(repo: BirthdayRepo, sendHour = 9) {
  await repo.saveSettings({ channelId: "CBDAY", sendHour, template: "HBD {user}!", enabled: true });
  await repo.setBirthday("UPI", { month: 3, day: 14 });
  await repo.setBirthday("UOTHER", { month: 7, day: 1 });
}

describe("postTodaysBirthdays", () => {
  it("posts for today's birthdays once the send hour has passed", async () => {
    const { ctx, repo, postMessage } = setup();
    await configure(repo);
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith({ channel: "CBDAY", text: "HBD <@UPI>!" });
  });

  it("never posts twice for the same person and day", async () => {
    const { ctx, repo, postMessage } = setup();
    await configure(repo);
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it("waits until the send hour", async () => {
    const { ctx, repo, postMessage } = setup();
    await configure(repo, 11);
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("does nothing when paused or without a channel", async () => {
    const { ctx, repo, postMessage } = setup();
    await configure(repo);
    await repo.saveSettings({ ...(await repo.getSettings()), enabled: false });
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    await repo.saveSettings({ ...(await repo.getSettings()), enabled: true, channelId: undefined });
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("skips runs delivered hours late", async () => {
    const { ctx, repo, postMessage } = setup();
    await configure(repo);
    await postTodaysBirthdays(ctx, new Date(MARCH_14_10AM.getTime() + 3 * 3600_000));
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("skips deactivated members", async () => {
    const { ctx, repo, postMessage } = setup({ deleted: ["UPI"] });
    await configure(repo);
    await postTodaysBirthdays(ctx, MARCH_14_10AM);
    expect(postMessage).not.toHaveBeenCalled();
  });

  it("releases the marker on failure so the next hour retries", async () => {
    const { ctx, repo } = setup({ postFails: true });
    await configure(repo);
    await expect(postTodaysBirthdays(ctx, MARCH_14_10AM)).rejects.toThrow("UPI");
    expect(await repo.claimMessage("2027-03-14", "UPI")).toBe(true);
  });
});

describe("sendMonthlyPreview", () => {
  it("DMs each admin once per month", async () => {
    const { ctx, repo, postMessage } = setup();
    await configure(repo);
    await sendMonthlyPreview(ctx, MARCH_14_10AM);
    await sendMonthlyPreview(ctx, MARCH_14_10AM);
    expect(postMessage).toHaveBeenCalledTimes(2);
    expect(
      postMessage.mock.calls.map((c) => (c as unknown as [{ channel: string }])[0].channel),
    ).toEqual(["UADMIN1", "UADMIN2"]);
    const { text } = (postMessage.mock.calls[0] as unknown as [{ text: string }])[0];
    expect(text).toContain("Birthdays in March");
    expect(text).toContain("<@UPI>");
    expect(text).not.toContain("<@UOTHER>");
  });
});
