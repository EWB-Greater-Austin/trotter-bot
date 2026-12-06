/** Keep in sync with package.json. */
export const VERSION = "1.0.0-SNAPSHOT";

export interface HealthStatus {
  status: "ok";
  service: string;
  version: string;
  timestamp: string;
}

export function healthStatus(now = new Date()): HealthStatus {
  return {
    status: "ok",
    service: "trotter-bot",
    version: VERSION,
    timestamp: now.toISOString(),
  };
}
