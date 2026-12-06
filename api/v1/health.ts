import { healthStatus } from "../../src/health.js";

/** GET /api/v1/health: confirms the deployment is up. */
export const GET = () => Response.json(healthStatus());
