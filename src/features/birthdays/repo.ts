import type { KeyValueStore } from "../../core/store.js";
import { formatMonthDay, type BirthdayEntries, type MonthDay } from "./logic.js";

export interface BirthdaySettings {
  /** Channel to post in. Unset until an admin picks one. */
  channelId?: string;
  /** Local hour (0-23, Central time) to post at. */
  sendHour: number;
  /** Message text; {user} becomes an @-mention. */
  template: string;
  enabled: boolean;
}

export const DEFAULT_SETTINGS: BirthdaySettings = {
  sendHour: 9,
  template: "Happy birthday {user}! 🎂🎉",
  enabled: true,
};

const SETTINGS_KEY = "settings";
const ENTRIES_KEY = "entries";
const TWO_DAYS = 2 * 24 * 60 * 60;
const FORTY_DAYS = 40 * 24 * 60 * 60;

/** Keys are relative: the store passed in is scoped to "birthdays". */
export class BirthdayRepo {
  constructor(private readonly store: KeyValueStore) {}

  async getSettings(): Promise<BirthdaySettings> {
    const saved = await this.store.getJson<Partial<BirthdaySettings>>(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  async saveSettings(settings: BirthdaySettings): Promise<void> {
    await this.store.setJson(SETTINGS_KEY, settings);
  }

  async getEntries(): Promise<BirthdayEntries> {
    return this.store.hashGetAll(ENTRIES_KEY);
  }

  async setBirthday(userId: string, birthday: MonthDay): Promise<void> {
    await this.store.hashSet(ENTRIES_KEY, userId, formatMonthDay(birthday));
  }

  async removeBirthday(userId: string): Promise<void> {
    await this.store.hashDelete(ENTRIES_KEY, userId);
  }

  /** Marks one person's message for a date as sent. Returns false if it already was. */
  async claimMessage(dateKey: string, userId: string): Promise<boolean> {
    return this.store.claim(`sent:${dateKey}:${userId}`, TWO_DAYS);
  }

  /** Undoes claimMessage so the next hourly run retries. */
  async releaseMessage(dateKey: string, userId: string): Promise<void> {
    await this.store.delete(`sent:${dateKey}:${userId}`);
  }

  /** Marks the monthly preview for one admin as sent. Returns false if it already was. */
  async claimPreview(monthKey: string, adminId: string): Promise<boolean> {
    return this.store.claim(`preview:${monthKey}:${adminId}`, FORTY_DAYS);
  }
}
