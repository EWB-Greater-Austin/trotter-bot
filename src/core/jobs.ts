import type { Logger, webApi } from "@slack/bolt";
import type { CoreServices, Feature } from "./feature.js";
import type { KeyValueStore } from "./store.js";
import { scoped } from "./store.js";

export type JobKind = "hourly" | "monthly";

/**
 * Runs one kind of scheduled job for every feature. A failure in one feature does not
 * stop the others; failures are rethrown at the end so the run shows as failed in Vercel.
 */
export async function runJobs(
  kind: JobKind,
  options: {
    features: Feature[];
    root: KeyValueStore;
    services: CoreServices;
    client: webApi.WebClient;
    logger: Logger;
    scheduledAt: Date;
  },
): Promise<void> {
  const failures: string[] = [];
  for (const feature of options.features) {
    const job = feature.jobs?.[kind];
    if (!job) continue;
    try {
      await job({
        ...options.services,
        store: scoped(options.root, feature.id),
        client: options.client,
        logger: options.logger,
        scheduledAt: options.scheduledAt,
      });
    } catch (error) {
      options.logger.error(`[${kind}] ${feature.id} failed`, error);
      failures.push(feature.id);
    }
  }
  if (failures.length) throw new Error(`${kind} job failed for: ${failures.join(", ")}`);
}
