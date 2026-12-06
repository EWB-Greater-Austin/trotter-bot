import { describe, expect, it } from "vitest";
import {
  birthdaysInMonth,
  birthdaysOn,
  groupByMonth,
  isSendTime,
  isValidMonthDay,
  observedDay,
  parseMonthDay,
  renderTemplate,
} from "./logic.js";

describe("isValidMonthDay", () => {
  it.each([
    [1, 31, true],
    [2, 29, true],
    [2, 30, false],
    [4, 31, false],
    [12, 31, true],
    [0, 1, false],
    [13, 1, false],
    [6, 0, false],
  ])("month %i day %i → %s", (month, day, expected) => {
    expect(isValidMonthDay(month, day)).toBe(expected);
  });
});

describe("parseMonthDay", () => {
  it("parses stored values", () => {
    expect(parseMonthDay("03-14")).toEqual({ month: 3, day: 14 });
  });
  it("rejects malformed or impossible values", () => {
    expect(parseMonthDay("3-14")).toBeUndefined();
    expect(parseMonthDay("02-30")).toBeUndefined();
  });
});

describe("leap-day birthdays", () => {
  const entries = { ULEAP: "02-29", UFEB28: "02-28", UMAR1: "03-01" };

  it("are celebrated on Feb 28 in non-leap years", () => {
    expect(observedDay({ month: 2, day: 29 }, 2027)).toEqual({ month: 2, day: 28 });
    expect(birthdaysOn(entries, { year: 2027, month: 2, day: 28 })).toEqual(["UFEB28", "ULEAP"]);
  });

  it("are celebrated on Feb 29 in leap years", () => {
    expect(birthdaysOn(entries, { year: 2028, month: 2, day: 28 })).toEqual(["UFEB28"]);
    expect(birthdaysOn(entries, { year: 2028, month: 2, day: 29 })).toEqual(["ULEAP"]);
  });

  it("follow century leap-year rules", () => {
    expect(birthdaysOn(entries, { year: 2100, month: 2, day: 28 })).toContain("ULEAP");
    expect(birthdaysOn(entries, { year: 2400, month: 2, day: 28 })).not.toContain("ULEAP");
  });
});

describe("birthdaysOn", () => {
  it("ignores corrupt entries", () => {
    expect(birthdaysOn({ A: "nope", B: "07-04" }, { year: 2027, month: 7, day: 4 })).toEqual(["B"]);
  });
});

describe("birthdaysInMonth / groupByMonth", () => {
  const entries = { A: "05-20", B: "05-02", C: "06-01", D: "02-29" };

  it("sorts a month by day", () => {
    expect(birthdaysInMonth(entries, 2027, 5).map((b) => b.userId)).toEqual(["B", "A"]);
  });

  it("shows the observed day for Feb 29 in a non-leap year", () => {
    const [leap] = birthdaysInMonth(entries, 2027, 2);
    expect(leap?.observed.day).toBe(28);
    expect(leap?.birthday.day).toBe(29);
  });

  it("groups by month and keeps Feb 29 as listed", () => {
    const groups = groupByMonth(entries);
    expect([...groups.keys()]).toEqual([2, 5, 6]);
    expect(groups.get(2)?.[0]?.birthday.day).toBe(29);
  });
});

describe("renderTemplate", () => {
  it("replaces every {user} with a mention", () => {
    expect(renderTemplate("Happy birthday {user}! Cheers {user}", "U1")).toBe(
      "Happy birthday <@U1>! Cheers <@U1>",
    );
  });
});

describe("isSendTime", () => {
  it("is true from the send hour onward, so missed runs catch up", () => {
    expect(isSendTime(8, 9)).toBe(false);
    expect(isSendTime(9, 9)).toBe(true);
    expect(isSendTime(15, 9)).toBe(true);
  });
});
