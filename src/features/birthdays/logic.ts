import { isLeapYear, monthName, pad2, type LocalTime } from "../../core/time.js";

/** Stored birthdays: Slack user ID → "MM-DD". */
export type BirthdayEntries = Record<string, string>;

export interface MonthDay {
  month: number;
  day: number;
}

/** Days per month, allowing Feb 29 since birthdays have no year. */
const MAX_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function isValidMonthDay(month: number, day: number): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  const max = MAX_DAYS[month - 1];
  return max !== undefined && day >= 1 && day <= max;
}

export function formatMonthDay({ month, day }: MonthDay): string {
  return `${pad2(month)}-${pad2(day)}`;
}

export function parseMonthDay(value: string): MonthDay | undefined {
  const match = /^(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const month = Number(match[1]);
  const day = Number(match[2]);
  return isValidMonthDay(month, day) ? { month, day } : undefined;
}

export function displayMonthDay({ month, day }: MonthDay): string {
  return `${monthName(month)} ${day}`;
}

/**
 * The day a birthday is celebrated in a given year. Feb 29 birthdays are
 * celebrated on Feb 28 in non-leap years.
 */
export function observedDay(birthday: MonthDay, year: number): MonthDay {
  if (birthday.month === 2 && birthday.day === 29 && !isLeapYear(year)) {
    return { month: 2, day: 28 };
  }
  return birthday;
}

/** User IDs whose birthday is celebrated on the given local date. */
export function birthdaysOn(
  entries: BirthdayEntries,
  date: Pick<LocalTime, "year" | "month" | "day">,
): string[] {
  return Object.entries(entries)
    .filter(([, value]) => {
      const birthday = parseMonthDay(value);
      if (!birthday) return false;
      const observed = observedDay(birthday, date.year);
      return observed.month === date.month && observed.day === date.day;
    })
    .map(([userId]) => userId)
    .sort();
}

export interface MonthBirthday {
  userId: string;
  birthday: MonthDay;
  observed: MonthDay;
}

/** Birthdays celebrated in a month of a given year, sorted by day. */
export function birthdaysInMonth(
  entries: BirthdayEntries,
  year: number,
  month: number,
): MonthBirthday[] {
  return Object.entries(entries)
    .flatMap(([userId, value]) => {
      const birthday = parseMonthDay(value);
      if (!birthday) return [];
      const observed = observedDay(birthday, year);
      return observed.month === month ? [{ userId, birthday, observed }] : [];
    })
    .sort((a, b) => a.observed.day - b.observed.day || a.userId.localeCompare(b.userId));
}

/** Groups all birthdays by month (1-12), each month sorted by day. */
export function groupByMonth(entries: BirthdayEntries): Map<number, MonthBirthday[]> {
  const groups = new Map<number, MonthBirthday[]>();
  for (let month = 1; month <= 12; month++) {
    // Use a leap year so Feb 29 is listed as Feb 29.
    const list = birthdaysInMonth(entries, 2000, month);
    if (list.length) groups.set(month, list);
  }
  return groups;
}

export const USER_PLACEHOLDER = "{user}";

/** Fills the message template, turning {user} into a Slack @-mention. */
export function renderTemplate(template: string, userId: string): string {
  return template.split(USER_PLACEHOLDER).join(`<@${userId}>`);
}

/** Whether it's time to post today's messages. Runs after the send hour catch up missed runs. */
export function isSendTime(localHour: number, sendHour: number): boolean {
  return localHour >= sendHour;
}
