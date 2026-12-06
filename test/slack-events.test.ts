import { createHmac } from "node:crypto";
import { createHandler } from "@vercel/slack-bolt";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { MemoryStore } from "../src/core/store.js";
import { features } from "../src/features/index.js";

const SECRET = "test-signing-secret";

function signedRequest(body: string, secret = SECRET): Request {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = `v0=${createHmac("sha256", secret).update(`v0:${timestamp}:${body}`).digest("hex")}`;
  return new Request("https://example.test/api/slack/events", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-slack-request-timestamp": timestamp,
      "x-slack-signature": signature,
    },
    body,
  });
}

describe("POST /api/slack/events", () => {
  let POST: (request: Request) => Promise<Response>;

  beforeAll(() => {
    vi.stubEnv("SLACK_SIGNING_SECRET", SECRET);
    vi.stubEnv("SLACK_BOT_TOKEN", "xoxb-test");
    // Same wiring as api/slack/events.ts, but offline: no auth.test call, no Redis.
    const { app, receiver } = createApp(features, new MemoryStore(), {
      tokenVerificationEnabled: false,
    });
    POST = createHandler(app, receiver);
  });

  it("answers Slack's URL verification challenge", async () => {
    const response = await POST(
      signedRequest(JSON.stringify({ type: "url_verification", challenge: "abc" })),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("abc");
  });

  it("rejects requests with a bad signature", async () => {
    const body = JSON.stringify({ type: "url_verification", challenge: "abc" });
    const response = await POST(signedRequest(body, "wrong-secret"));
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});
