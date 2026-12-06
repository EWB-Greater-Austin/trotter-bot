import { describe, expect, it } from "vitest";
import { dateKey, hourLabel, isLeapYear, localTime } from "./time.js";

describe("localTime", () => {
  it("converts UTC to Central time, including the date change", () => {
    // 03:30 UTC on Jan 1 is 21:30 on Dec 31 in Chicago (CST, UTC-6).
    expect(localTime(new Date("2027-01-01T03:30:00Z"), "America/Chicago")).toEqual({
      year: 2026,
      month: 12,
      day: 31,
      hour: 21,
    });
  });

  it("follows daylight saving time", () => {
    // 14:00 UTC in July is 09:00 CDT (UTC-5).
    expect(localTime(new Date("2027-07-01T14:00:00Z"), "America/Chicago").hour).toBe(9);
  });

  it("reports midnight as hour 0", () => {
    expect(localTime(new Date("2027-07-01T05:00:00Z"), "America/Chicago").hour).toBe(0);
  });
});

describe("helpers", () => {
  it("isLeapYear", () => {
    expect([2024, 2027, 2100, 2000].map(isLeapYear)).toEqual([true, false, false, true]);
  });
  it("dateKey pads", () => {
    expect(dateKey({ year: 2027, month: 3, day: 4 })).toBe("2027-03-04");
  });
  it("hourLabel", () => {
    expect([0, 9, 12, 17].map(hourLabel)).toEqual(["12:00 AM", "9:00 AM", "12:00 PM", "5:00 PM"]);
  });
});
