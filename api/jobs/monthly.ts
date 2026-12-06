import { handleSchedule } from "@vercel/schedules";
import { runScheduledJobs } from "../../src/runtime.js";

/** Private: only Vercel's scheduler can call this (see "schedules" in vercel.json). */
export const POST = handleSchedule((metadata) => runScheduledJobs("monthly", metadata.scheduledAt));
