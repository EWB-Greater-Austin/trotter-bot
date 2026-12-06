import { describe, expect, it } from "vitest";
import { GET } from "../api/v1/health.js";
import { healthStatus, VERSION } from "../src/health.js";

describe("health check", () => {
  it("reports ok with the service version", () => {
    const status = healthStatus(new Date("2027-01-01T00:00:00Z"));
    expect(status).toEqual({
      status: "ok",
      service: "trotter-bot",
      version: VERSION,
      timestamp: "2027-01-01T00:00:00.000Z",
    });
  });

  it("GET /api/v1/health returns 200 JSON", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect((await response.json()).status).toBe("ok");
  });
});
