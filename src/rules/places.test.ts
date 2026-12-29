import { describe, expect, it } from "vitest";
import { testConfig } from "../testing/config";
import { isOpen } from "./places";

const MONDAY = 1;
const FRIDAY = 5;
const SATURDAY = 6;
const SUNDAY = 7;

/** Whether a snack bar with these hours is open. */
function open(
  [opensAt, closesAt, openDays]: readonly [number, number, number],
  day: number,
  hour: number,
): boolean {
  const snackBar = { ...testConfig.snackBar, opensAt, closesAt, openDays };
  const time = { day, hour, elapsedMs: 0, playedMs: 0 };
  return isOpen("snackBar", time, { ...testConfig, snackBar });
}

describe("isOpen", () => {
  it.each([
    [8, false],
    [9, true],
    [16, true],
    [17, false],
    [0, false],
  ])("from 9 to 17 at %d o'clock: %s", (hour, expected) => {
    expect(open([9, 17, 5], MONDAY, hour)).toBe(expected);
  });

  it("is closed on the days after the open ones", () => {
    const days = Array.from({ length: 9 }, (_, i) =>
      open([9, 17, 5], i + 1, 9),
    );
    expect(days).toEqual([
      ...[true, true, true, true, true],
      ...[false, false, true, true],
    ]);
  });

  // The hours after midnight are part of the day that began at 7 am.
  it.each([
    [FRIDAY, 19, false],
    [FRIDAY, 20, true],
    [FRIDAY, 23, true],
    [FRIDAY, 0, true],
    [FRIDAY, 6, true],
    [SATURDAY, 7, false],
    [SATURDAY, 20, false],
    [SUNDAY, 6, false],
    [MONDAY + 7, 20, true],
  ])("from 20 to 7 on day %d at %d o'clock: %s", (day, hour, expected) => {
    expect(open([20, 7, 5], day, hour)).toBe(expected);
  });

  it.each([
    [MONDAY, 7, false],
    [MONDAY, 21, false],
    [MONDAY, 22, true],
    [MONDAY + 1, 8, true],
    [MONDAY + 1, 9, false],
    [SATURDAY, 7, true],
    [SATURDAY, 8, true],
    [SATURDAY, 22, false],
    [MONDAY + 7, 8, false],
  ])("from 22 to 9 on day %d at %d o'clock: %s", (day, hour, expected) => {
    expect(open([22, 9, 5], day, hour)).toBe(expected);
  });

  it("opens at 7 am", () => {
    expect(open([7, 22, 5], MONDAY, 6)).toBe(false);
    expect(open([7, 22, 5], MONDAY, 7)).toBe(true);
    expect(open([7, 22, 5], MONDAY, 21)).toBe(true);
    expect(open([7, 22, 5], SATURDAY, 7)).toBe(false);
  });

  it("is open on the first morning if it opened on the Sunday before", () => {
    expect(open([22, 9, 7], MONDAY, 7)).toBe(true);
    expect(open([22, 9, 6], MONDAY, 7)).toBe(false);
  });

  it.each([
    [MONDAY, 7, true],
    [MONDAY, 23, true],
    [FRIDAY, 6, true],
    [SATURDAY, 7, false],
    [SUNDAY, 6, false],
    [MONDAY + 7, 7, true],
  ])(
    "never closes on an open day: day %d, %d o'clock: %s",
    (day, hour, expected) => {
      expect(open([0, 0, 5], day, hour)).toBe(expected);
      expect(open([13, 13, 5], day, hour)).toBe(expected);
    },
  );
});
