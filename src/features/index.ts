import { adminsFeature } from "../core/admins.js";
import type { Feature } from "../core/feature.js";
import { birthdaysFeature } from "./birthdays/index.js";

/**
 * Every enabled feature, in the order they appear on the Home tab.
 * To add a feature: create src/features/<name>/index.ts exporting a Feature, then add it here.
 */
export const features: Feature[] = [birthdaysFeature, adminsFeature];
