import { describe, expect, it } from "vitest";
import { localDateTimeParts, localDateTimeToIso } from "./dateTime";
import { formatJalaliDT, formatJalaliFromDT, formatJalaliDateTime } from "./jdate";
describe("Tehran CRM dates", () => {
  it("uses Tehran independently of device timezone and round trips", () => {
    const parts = localDateTimeParts("2026-10-31T22:00:00Z");
    expect(parts).toEqual({date: "2026-11-01", time: "01:30"});
    expect(localDateTimeToIso(parts.date, parts.time)).toBe("2026-10-31T22:00:00.000Z");
  });
  it("aligns display helpers at the Tehran day boundary", () => {
    const value = "2026-10-31T22:00:00Z";
    expect(formatJalaliDT(value)).toBe(formatJalaliDateTime(value).full);
    expect(formatJalaliFromDT(value)).toBe("۱۰ آبان ۱۴۰۵");
  });
  it("does not display an invented time for date-only data", () => {
    expect(formatJalaliDateTime("2026-11-01").time).toBe("");
  });
  it("rejects impossible dates or missing and invalid times", () => {
    for (const [date,time] of [["2026-02-30","09:00"],["2026-10-22","25:00"],["2026-10-22",""]])
      expect(localDateTimeToIso(date,time)).toBe("");
  });
});
