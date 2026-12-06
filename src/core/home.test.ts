import { afterEach, describe, expect, it, vi } from "vitest";
import { features } from "../features/index.js";
import { BirthdayRepo } from "../features/birthdays/repo.js";
import type { SlackClient } from "./feature.js";
import { buildHome } from "./home.js";
import { createServices } from "./services.js";
import { MemoryStore, scoped } from "./store.js";

afterEach(() => vi.unstubAllEnvs());

async function render(userId: string, birthdays = 3) {
  vi.stubEnv("OWNER_SLACK_ID", "UOWNER");
  const root = new MemoryStore();
  const repo = new BirthdayRepo(scoped(root, "birthdays"));
  for (let i = 0; i < birthdays; i++) {
    await repo.setBirthday(`U${i}`, { month: (i % 12) + 1, day: (i % 28) + 1 });
  }
  const blocks = await buildHome(
    {} as SlackClient,
    userId,
    features,
    root,
    createServices(features, root),
  );
  return { blocks, json: JSON.stringify(blocks) };
}

describe("App Home tab", () => {
  it("shows admin controls to admins", async () => {
    const { json } = await render("UOWNER");
    expect(json).toContain("birthdays:edit_settings");
    expect(json).toContain("core:manage_admins");
    expect(json).toContain("<@U1>");
  });

  it("hides admin controls from members", async () => {
    const { json } = await render("U1");
    expect(json).not.toContain("birthdays:edit_settings");
    expect(json).not.toContain("core:manage_admins");
    expect(json).toContain("Your birthday is on file as *February 2*");
  });

  it("stays under Slack's 100-block limit with many members", async () => {
    const { blocks } = await render("UOWNER", 500);
    expect(blocks.length).toBeLessThan(100);
  });
});
