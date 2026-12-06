import { ConsoleLogger, LogLevel } from "@slack/logger";
import { webApi } from "@slack/bolt";
import { createApp } from "./app.js";
import { runJobs, type JobKind } from "./core/jobs.js";
import { createServices } from "./core/services.js";
import { getStore } from "./core/store.js";
import { features } from "./features/index.js";

/** Production wiring shared by the api/ entrypoints. */
export function createSlackApp() {
  return createApp(features, getStore());
}

export async function runScheduledJobs(kind: JobKind, scheduledAt: Date): Promise<void> {
  const logger = new ConsoleLogger();
  logger.setLevel(LogLevel.INFO);
  const root = getStore();
  await runJobs(kind, {
    features,
    root,
    services: createServices(features, root),
    client: new webApi.WebClient(process.env.SLACK_BOT_TOKEN),
    logger,
    scheduledAt,
  });
}
