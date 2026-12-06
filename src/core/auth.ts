import { ownerSlackId } from "../config.js";
import type { KeyValueStore } from "./store.js";

const ADMINS_KEY = "admins";

/** Admins saved from Slack. The store passed in is already scoped to "core". */
export async function getStoredAdmins(store: KeyValueStore): Promise<string[]> {
  return (await store.getJson<string[]>(ADMINS_KEY)) ?? [];
}

export async function setStoredAdmins(store: KeyValueStore, userIds: string[]): Promise<void> {
  await store.setJson(ADMINS_KEY, [...new Set(userIds)]);
}

/** Everyone who may change bot settings: the owner from OWNER_SLACK_ID plus saved admins. */
export async function getAdmins(store: KeyValueStore): Promise<string[]> {
  const owner = ownerSlackId();
  const stored = await getStoredAdmins(store);
  return [...new Set(owner ? [owner, ...stored] : stored)];
}

export async function isAdmin(store: KeyValueStore, userId: string): Promise<boolean> {
  return (await getAdmins(store)).includes(userId);
}
