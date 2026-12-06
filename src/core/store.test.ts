import { Redis } from "@upstash/redis";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BirthdayRepo } from "../features/birthdays/repo.js";
import { hashReplyToRecord, RedisStore, scoped } from "./store.js";

/**
 * A tiny in-memory stand-in for the Upstash REST API, so the real @upstash/redis
 * client (with the same options as production) runs against realistic raw replies.
 */
function fakeUpstash() {
  const strings = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const run = ([cmd, ...args]: string[]): unknown => {
    const [key = ""] = args;
    switch (cmd?.toLowerCase()) {
      case "get":
        return strings.get(key) ?? null;
      case "set": {
        if (args.some((a) => String(a).toLowerCase() === "nx") && strings.has(key)) return null;
        strings.set(key, String(args[1]));
        return "OK";
      }
      case "del":
        return Number(strings.delete(key) || hashes.delete(key));
      case "hset": {
        const hash = hashes.get(key) ?? new Map<string, string>();
        for (let i = 1; i + 1 < args.length; i += 2) hash.set(String(args[i]), String(args[i + 1]));
        hashes.set(key, hash);
        return 1;
      }
      case "hgetall":
        // Upstash returns a flat [field, value, ...] array.
        return [...(hashes.get(key) ?? [])].flat();
      case "hdel":
        return Number(hashes.get(key)?.delete(String(args[1])) ?? 0);
      default:
        throw new Error(`fake Upstash: unsupported command ${cmd}`);
    }
  };
  return vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as string[] | string[][];
    // The client auto-pipelines: a batch is an array of commands, answered with an array.
    const reply = Array.isArray(body[0])
      ? (body as string[][]).map((command) => ({ result: run(command) }))
      : { result: run(body as string[]) };
    return new Response(JSON.stringify(reply), {
      headers: { "content-type": "application/json" },
    });
  });
}

describe("RedisStore with the real Upstash client", () => {
  let repo: BirthdayRepo;

  beforeEach(() => {
    vi.stubGlobal("fetch", fakeUpstash());
    // Same options as getStore() in production.
    const redis = new Redis({
      url: "https://fake.upstash.io",
      token: "t",
      automaticDeserialization: false,
    });
    repo = new BirthdayRepo(scoped(new RedisStore(redis), "birthdays"));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("reads back birthdays keyed by user ID (regression: flat HGETALL reply)", async () => {
    await repo.setBirthday("U123", { month: 3, day: 14 });
    await repo.setBirthday("U456", { month: 12, day: 1 });
    expect(await repo.getEntries()).toEqual({ U123: "03-14", U456: "12-01" });
  });

  it("removes a birthday", async () => {
    await repo.setBirthday("U123", { month: 3, day: 14 });
    await repo.removeBirthday("U123");
    expect(await repo.getEntries()).toEqual({});
  });

  it("round-trips settings JSON and claims markers once", async () => {
    await repo.saveSettings({ channelId: "C1", sendHour: 8, template: "Hi {user}", enabled: true });
    expect((await repo.getSettings()).channelId).toBe("C1");
    expect(await repo.claimMessage("2027-03-14", "U123")).toBe(true);
    expect(await repo.claimMessage("2027-03-14", "U123")).toBe(false);
  });
});

describe("hashReplyToRecord", () => {
  it("handles flat arrays, objects, and empty replies", () => {
    expect(hashReplyToRecord(["a", "1", "b", "2"])).toEqual({ a: "1", b: "2" });
    expect(hashReplyToRecord({ a: "1" })).toEqual({ a: "1" });
    expect(hashReplyToRecord(null)).toEqual({});
    expect(hashReplyToRecord([])).toEqual({});
  });
});
