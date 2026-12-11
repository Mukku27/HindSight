import { describe, expect, test } from "bun:test";
import { localDay, streakDays } from "../src/utils/time.js";

function atLocal(year: number, month: number, day: number, hour = 12): number {
  return new Date(year, month - 1, day, hour).getTime();
}

describe("streakDays", () => {
  const now = atLocal(2026, 4, 15, 18);

  test("counts consecutive local days and skips a gap", () => {
    const stamps = [atLocal(2026, 4, 15, 9), atLocal(2026, 4, 14, 9), atLocal(2026, 4, 12, 9)];
    expect(streakDays(stamps, now)).toBe(2);
  });

  test("still counts yesterday when today is empty", () => {
    const stamps = [atLocal(2026, 4, 14, 9), atLocal(2026, 4, 13, 21)];
    expect(streakDays(stamps, now)).toBe(2);
  });

  test("uses the local calendar day", () => {
    const late = atLocal(2026, 4, 15, 23);
    expect(localDay(late)).toBe("2026-04-15");
  });
});
