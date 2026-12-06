import { afterEach, describe, expect, it, vi } from "vitest";
import { getAdmins, isAdmin, setStoredAdmins } from "./auth.js";
import { helpText, resolveCommand } from "./commands.js";
import type { Feature } from "./feature.js";
import { MemoryStore, scoped } from "./store.js";

afterEach(() => vi.unstubAllEnvs());

describe("scoped store", () => {
  it("prefixes keys with the namespace", async () => {
    const root = new MemoryStore();
    await scoped(root, "birthdays").setJson("settings", { a: 1 });
    expect(await root.getJson("birthdays:settings")).toEqual({ a: 1 });
    expect(await scoped(root, "other").getJson("settings")).toBeNull();
  });

  it("claim succeeds only once", async () => {
    const store = new MemoryStore();
    expect(await store.claim("k")).toBe(true);
    expect(await store.claim("k")).toBe(false);
  });
});

describe("admins", () => {
  it("always includes the owner from OWNER_SLACK_ID", async () => {
    vi.stubEnv("OWNER_SLACK_ID", "UOWNER");
    const store = new MemoryStore();
    await setStoredAdmins(store, ["UA", "UA", "UB"]);
    expect(await getAdmins(store)).toEqual(["UOWNER", "UA", "UB"]);
    expect(await isAdmin(store, "UOWNER")).toBe(true);
    expect(await isAdmin(store, "UNOBODY")).toBe(false);
  });

  it("works with no owner configured", async () => {
    vi.stubEnv("OWNER_SLACK_ID", "");
    expect(await getAdmins(new MemoryStore())).toEqual([]);
  });
});

describe("/trotter command routing", () => {
  const run = vi.fn();
  const features: Feature[] = [
    { id: "x", name: "X", commands: { birthdays: { description: "do things", run } } },
  ];

  it("finds a subcommand case-insensitively and passes the rest as args", () => {
    const resolved = resolveCommand(features, "  Birthdays  list all ");
    expect(resolved?.feature.id).toBe("x");
    expect(resolved?.args).toBe("list all");
  });

  it("returns undefined for unknown or empty commands", () => {
    expect(resolveCommand(features, "")).toBeUndefined();
    expect(resolveCommand(features, "nope")).toBeUndefined();
  });

  it("lists commands in help", () => {
    expect(helpText(features)).toContain("`/trotter birthdays`: do things");
  });
});
